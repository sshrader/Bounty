use anchor_lang::prelude::*;
use anchor_spl::token::{self, CloseAccount, Mint, Token, TokenAccount, Transfer};

// Placeholder id. Run `anchor keys sync` after the first `anchor build`
// to replace it with your real program id.
declare_id!("BntyEscrw1111111111111111111111111111111111");

pub const MAX_URI_LEN: usize = 128;
pub const MAX_TITLE_LEN: usize = 80;
pub const MAX_DETAILS_LEN: usize = 280;
/// Poster has this long after the deadline to pick a winner before refunding.
pub const REVIEW_WINDOW_SECS: i64 = 60; // TEST BUILD ONLY

#[program]
pub mod bounty {
    use super::*;

    /// Poster locks `reward` tokens in a program-owned vault.
    pub fn create_bounty(
        ctx: Context<CreateBounty>,
        id: u64,
        reward: u64,
        deadline: i64,
        title: String,
        details: String,
    ) -> Result<()> {
        require!(reward > 0, BountyError::ZeroReward);
        require!(title.len() <= MAX_TITLE_LEN, BountyError::TextTooLong);
        require!(details.len() <= MAX_DETAILS_LEN, BountyError::TextTooLong);
        require!(
            deadline > Clock::get()?.unix_timestamp,
            BountyError::DeadlineInPast
        );

        let b = &mut ctx.accounts.bounty;
        b.creator = ctx.accounts.creator.key();
        b.id = id;
        b.mint = ctx.accounts.mint.key();
        b.reward = reward;
        b.deadline = deadline;
        b.status = Status::Open;
        b.submission_count = 0;
        b.bump = ctx.bumps.bounty;
        b.title = title;
        b.details = details;

        token::transfer(
            CpiContext::new(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.creator_ata.to_account_info(),
                    to: ctx.accounts.vault.to_account_info(),
                    authority: ctx.accounts.creator.to_account_info(),
                },
            ),
            reward,
        )?;
        Ok(())
    }

    /// A hunter submits work (link to repo, doc, etc.) before the deadline.
    pub fn submit(ctx: Context<Submit>, work_uri: String) -> Result<()> {
        require!(work_uri.len() <= MAX_URI_LEN, BountyError::UriTooLong);
        let b = &mut ctx.accounts.bounty;
        require!(b.status == Status::Open, BountyError::NotOpen);
        require!(
            Clock::get()?.unix_timestamp <= b.deadline,
            BountyError::DeadlinePassed
        );
        require_keys_neq!(
            ctx.accounts.hunter.key(),
            b.creator,
            BountyError::CreatorCannotSubmit
        );

        let s = &mut ctx.accounts.submission;
        s.bounty = b.key();
        s.hunter = ctx.accounts.hunter.key();
        s.work_uri = work_uri;
        s.submitted_at = Clock::get()?.unix_timestamp;
        s.bump = ctx.bumps.submission;

        b.submission_count = b.submission_count.checked_add(1).unwrap();
        Ok(())
    }

    /// Poster accepts a submission and the vault pays out to that hunter.
    pub fn accept(ctx: Context<Accept>) -> Result<()> {
        let b = &mut ctx.accounts.bounty;
        require!(b.status == Status::Open, BountyError::NotOpen);

        let creator = b.creator;
        let id_bytes = b.id.to_le_bytes();
        let bump = [b.bump];
        let seeds: &[&[u8]] = &[b"bounty", creator.as_ref(), &id_bytes, &bump];
        let signer = &[seeds];

        token::transfer(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.vault.to_account_info(),
                    to: ctx.accounts.hunter_ata.to_account_info(),
                    authority: b.to_account_info(),
                },
                signer,
            ),
            b.reward,
        )?;
        token::close_account(CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            CloseAccount {
                account: ctx.accounts.vault.to_account_info(),
                destination: ctx.accounts.creator.to_account_info(),
                authority: b.to_account_info(),
            },
            signer,
        ))?;

        b.status = Status::Paid;
        b.winner = Some(ctx.accounts.submission.hunter);
        Ok(())
    }

    /// Poster takes the reward back. To stop posters from rejecting finished
    /// work, this only works if nobody has submitted yet.
    pub fn cancel(ctx: Context<Cancel>) -> Result<()> {
        require!(
            ctx.accounts.bounty.submission_count == 0,
            BountyError::HasSubmissions
        );
        return_reward(ctx)
    }

    /// Poster reclaims the reward once the deadline plus the review window has
    /// passed without a winner being picked. Gives hunters time to be paid first.
    pub fn refund(ctx: Context<Cancel>) -> Result<()> {
        let b = &ctx.accounts.bounty;
        require!(
            Clock::get()?.unix_timestamp > b.deadline.saturating_add(REVIEW_WINDOW_SECS),
            BountyError::ReviewWindowOpen
        );
        return_reward(ctx)
    }
}

fn return_reward(ctx: Context<Cancel>) -> Result<()> {
    let b = &mut ctx.accounts.bounty;
    require!(b.status == Status::Open, BountyError::NotOpen);

    let creator = b.creator;
    let id_bytes = b.id.to_le_bytes();
    let bump = [b.bump];
    let seeds: &[&[u8]] = &[b"bounty", creator.as_ref(), &id_bytes, &bump];
    let signer = &[seeds];

    token::transfer(
        CpiContext::new_with_signer(
            ctx.accounts.token_program.to_account_info(),
            Transfer {
                from: ctx.accounts.vault.to_account_info(),
                to: ctx.accounts.creator_ata.to_account_info(),
                authority: b.to_account_info(),
            },
            signer,
        ),
        b.reward,
    )?;
    token::close_account(CpiContext::new_with_signer(
        ctx.accounts.token_program.to_account_info(),
        CloseAccount {
            account: ctx.accounts.vault.to_account_info(),
            destination: ctx.accounts.creator.to_account_info(),
            authority: b.to_account_info(),
        },
        signer,
    ))?;

    b.status = Status::Cancelled;
    Ok(())
}

#[derive(Accounts)]
#[instruction(id: u64)]
pub struct CreateBounty<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    pub mint: Account<'info, Mint>,
    #[account(
        init,
        payer = creator,
        space = 8 + Bounty::INIT_SPACE,
        seeds = [b"bounty", creator.key().as_ref(), &id.to_le_bytes()],
        bump
    )]
    pub bounty: Account<'info, Bounty>,
    #[account(
        init,
        payer = creator,
        seeds = [b"vault", bounty.key().as_ref()],
        bump,
        token::mint = mint,
        token::authority = bounty
    )]
    pub vault: Account<'info, TokenAccount>,
    #[account(
        mut,
        token::mint = mint,
        token::authority = creator
    )]
    pub creator_ata: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Submit<'info> {
    #[account(mut)]
    pub hunter: Signer<'info>,
    #[account(mut)]
    pub bounty: Account<'info, Bounty>,
    #[account(
        init,
        payer = hunter,
        space = 8 + Submission::INIT_SPACE,
        seeds = [b"submission", bounty.key().as_ref(), hunter.key().as_ref()],
        bump
    )]
    pub submission: Account<'info, Submission>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct Accept<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    #[account(mut, has_one = creator)]
    pub bounty: Account<'info, Bounty>,
    #[account(
        has_one = bounty,
        constraint = submission.hunter == hunter_ata.owner
    )]
    pub submission: Account<'info, Submission>,
    #[account(
        mut,
        seeds = [b"vault", bounty.key().as_ref()],
        bump
    )]
    pub vault: Account<'info, TokenAccount>,
    #[account(mut, token::mint = bounty.mint)]
    pub hunter_ata: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct Cancel<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    #[account(mut, has_one = creator)]
    pub bounty: Account<'info, Bounty>,
    #[account(
        mut,
        seeds = [b"vault", bounty.key().as_ref()],
        bump
    )]
    pub vault: Account<'info, TokenAccount>,
    #[account(
        mut,
        token::mint = bounty.mint,
        token::authority = creator
    )]
    pub creator_ata: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

#[account]
#[derive(InitSpace)]
pub struct Bounty {
    pub creator: Pubkey,
    pub id: u64,
    pub mint: Pubkey,
    pub reward: u64,
    pub deadline: i64,
    pub status: Status,
    pub submission_count: u32,
    pub winner: Option<Pubkey>,
    pub bump: u8,
    #[max_len(80)]
    pub title: String,
    #[max_len(280)]
    pub details: String,
}

#[account]
#[derive(InitSpace)]
pub struct Submission {
    pub bounty: Pubkey,
    pub hunter: Pubkey,
    pub submitted_at: i64,
    pub bump: u8,
    #[max_len(128)]
    pub work_uri: String,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum Status {
    Open,
    Paid,
    Cancelled,
}

#[error_code]
pub enum BountyError {
    #[msg("Reward must be greater than zero")]
    ZeroReward,
    #[msg("URI is too long")]
    UriTooLong,
    #[msg("Title or details too long")]
    TextTooLong,
    #[msg("Deadline must be in the future")]
    DeadlineInPast,
    #[msg("Bounty is not open")]
    NotOpen,
    #[msg("Deadline has passed")]
    DeadlinePassed,
    #[msg("Creator cannot submit to their own bounty")]
    CreatorCannotSubmit,
    #[msg("Bounty already has submissions")]
    HasSubmissions,
    #[msg("Review window has not ended yet")]
    ReviewWindowOpen,
}
