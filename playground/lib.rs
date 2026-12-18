use anchor_lang::prelude::*;
use anchor_lang::system_program::{self, Transfer};

// Placeholder id. Run `anchor keys sync` after the first `anchor build`
// to replace it with your real program id.
declare_id!("BntyEscrw1111111111111111111111111111111111");

pub const MAX_URI_LEN: usize = 128;
pub const MAX_TITLE_LEN: usize = 80;
pub const MAX_DETAILS_LEN: usize = 280;
/// Poster has this long after the deadline to pick a winner before refunding.
pub const REVIEW_WINDOW_SECS: i64 = 60; // TEST BUILD ONLY
/// 0.01 SOL. Keeps every payout above the rent-exempt minimum of a brand new wallet.
pub const MIN_REWARD_LAMPORTS: u64 = 10_000_000;

#[program]
pub mod bounty {
    use super::*;

    /// Poster locks `reward` lamports (SOL) inside the bounty account itself.
    pub fn create_bounty(
        ctx: Context<CreateBounty>,
        id: u64,
        reward: u64,
        deadline: i64,
        title: String,
        details: String,
    ) -> Result<()> {
        require!(reward >= MIN_REWARD_LAMPORTS, BountyError::RewardTooSmall);
        require!(title.len() <= MAX_TITLE_LEN, BountyError::TextTooLong);
        require!(details.len() <= MAX_DETAILS_LEN, BountyError::TextTooLong);
        require!(
            deadline > Clock::get()?.unix_timestamp,
            BountyError::DeadlineInPast
        );

        let b = &mut ctx.accounts.bounty;
        b.creator = ctx.accounts.creator.key();
        b.id = id;
        b.reward = reward;
        b.deadline = deadline;
        b.status = Status::Open;
        b.submission_count = 0;
        b.winner = None;
        b.bump = ctx.bumps.bounty;
        b.title = title;
        b.details = details;

        system_program::transfer(
            CpiContext::new(
                ctx.accounts.system_program.to_account_info(),
                Transfer {
                    from: ctx.accounts.creator.to_account_info(),
                    to: ctx.accounts.bounty.to_account_info(),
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

    /// Poster accepts a submission and the reward is paid to that hunter in SOL.
    pub fn accept(ctx: Context<Accept>) -> Result<()> {
        let b = &mut ctx.accounts.bounty;
        require!(b.status == Status::Open, BountyError::NotOpen);

        move_lamports(
            &b.to_account_info(),
            &ctx.accounts.hunter.to_account_info(),
            b.reward,
        )?;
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

    /// After a bounty is paid or cancelled, the poster can delete the record
    /// and get the account's rent back.
    pub fn close_bounty(_ctx: Context<CloseBounty>) -> Result<()> {
        Ok(())
    }
}

fn return_reward(ctx: Context<Cancel>) -> Result<()> {
    let b = &mut ctx.accounts.bounty;
    require!(b.status == Status::Open, BountyError::NotOpen);
    move_lamports(
        &b.to_account_info(),
        &ctx.accounts.creator.to_account_info(),
        b.reward,
    )?;
    b.status = Status::Cancelled;
    Ok(())
}

/// Moves lamports out of a program-owned account. The system program can only
/// debit accounts it owns, so a direct balance change is used instead.
fn move_lamports(from: &AccountInfo, to: &AccountInfo, amount: u64) -> Result<()> {
    let new_from = from
        .lamports()
        .checked_sub(amount)
        .ok_or(BountyError::MathOverflow)?;
    let new_to = to
        .lamports()
        .checked_add(amount)
        .ok_or(BountyError::MathOverflow)?;
    **from.try_borrow_mut_lamports()? = new_from;
    **to.try_borrow_mut_lamports()? = new_to;
    Ok(())
}

#[derive(Accounts)]
#[instruction(id: u64)]
pub struct CreateBounty<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    #[account(
        init,
        payer = creator,
        space = 8 + Bounty::INIT_SPACE,
        seeds = [b"bounty", creator.key().as_ref(), &id.to_le_bytes()],
        bump
    )]
    pub bounty: Account<'info, Bounty>,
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
        constraint = submission.hunter == hunter.key()
    )]
    pub submission: Account<'info, Submission>,
    #[account(mut)]
    pub hunter: SystemAccount<'info>,
}

#[derive(Accounts)]
pub struct Cancel<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    #[account(mut, has_one = creator)]
    pub bounty: Account<'info, Bounty>,
}

#[derive(Accounts)]
pub struct CloseBounty<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    #[account(
        mut,
        has_one = creator,
        close = creator,
        constraint = bounty.status != Status::Open @ BountyError::StillOpen
    )]
    pub bounty: Account<'info, Bounty>,
}

#[account]
#[derive(InitSpace)]
pub struct Bounty {
    pub creator: Pubkey,
    pub id: u64,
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
    #[msg("Reward is below the 0.01 SOL minimum")]
    RewardTooSmall,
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
    #[msg("Bounty is still open")]
    StillOpen,
    #[msg("Arithmetic overflow")]
    MathOverflow,
}
