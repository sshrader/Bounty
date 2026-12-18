# Bounty

On-chain bounty board for Solana. A poster locks the reward in a program-owned escrow vault, hunters submit work, and the poster accepts one submission to pay it out instantly.

## Layout

- `programs/bounty` Anchor escrow program (`create_bounty`, `submit`, `accept`, `cancel`)
- `web` Next.js site with wallet connect (deploys to Railway)

## Program

Rewards are any SPL token (start with USDC). A bounty can only be cancelled while it has zero submissions, so a poster cannot pull the reward after work arrives.

Not built yet (planned): dispute and juror system, reputation, token staking, deadline-based refund when nobody is accepted.

```bash
anchor build
anchor keys sync          # replaces the placeholder program id
anchor deploy --provider.cluster devnet
```

## Web (Railway)

1. In Railway, create a project from this repo and set the **Root Directory** to `web`.
2. Add variables from `web/.env.example` (`NEXT_PUBLIC_SOLANA_RPC`, `NEXT_PUBLIC_PROGRAM_ID`).
3. Railway builds with `npm run build` and starts with `npm run start`.

Railway only hosts the website. The Solana program is deployed separately with the Anchor CLI.

## Before mainnet

Get the program audited, and have a lawyer review any token plan. Do not promise returns to buyers of a token.
