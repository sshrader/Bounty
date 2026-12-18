# Bounty

On-chain bounty board for Solana. A poster locks the reward in a program-owned escrow vault, hunters submit work, and the poster accepts one submission to pay it out instantly.

## Layout

- `programs/bounty` Anchor escrow program (`create_bounty`, `submit`, `accept`, `cancel`)
- `web` Next.js site with wallet connect (deploys to Railway)

## Program

Rewards are paid in native SOL, held by the bounty account until the poster accepts, cancels or refunds. The site shows a dollar estimate from the Pyth price feed (display only). Title and details are stored on-chain, so no database is needed. Minimum reward is 0.01 SOL. A bounty can only be cancelled while it has zero submissions, so a poster cannot pull the reward after work arrives.

**Refunds:** with no submissions the poster can cancel any time. Once there are submissions, the poster has 7 days after the deadline to accept one. After that window the poster can reclaim the reward with `refund`. This stops funds getting stuck, but a dishonest poster can still wait out the window instead of paying, which is the gap the dispute system will close.

Not built yet (planned): dispute and juror system, reputation, token staking.

## Deploy to devnet

For the step-by-step test plan (Solana Playground, Railway variables, two-wallet checklist) see [docs/DEVNET_TESTING.md](docs/DEVNET_TESTING.md). The CLI route is below.

```bash
solana config set --url devnet
solana airdrop 2
anchor build
anchor keys sync          # replaces the placeholder id in lib.rs and Anchor.toml
anchor build              # rebuild with the real id
anchor deploy --provider.cluster devnet
```

Copy the printed program id into Railway as `NEXT_PUBLIC_PROGRAM_ID` and redeploy the site. If you change the program, regenerate `web/lib/idl.json` from `target/idl/bounty.json`. Devnet needs the sBPFv3 build described in the testing guide.

## Web (Railway)

1. In Railway, create a project from this repo and set the **Root Directory** to `web`.
2. Add variables from `web/.env.example` (`NEXT_PUBLIC_SOLANA_RPC`, `NEXT_PUBLIC_PROGRAM_ID`).
3. Railway builds with `npm run build` and starts with `npm run start`.

Railway only hosts the website. The Solana program is deployed separately with the Anchor CLI.

## Before mainnet

Get the program audited, and have a lawyer review any token plan. Do not promise returns to buyers of a token.
