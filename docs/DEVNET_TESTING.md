# Devnet testing guide

Goal: deploy the program to devnet, point the Railway site at it, and walk through every flow with two wallets.

## 0. What you need

- Phantom (or Solflare) in your browser, with **Testnet Mode** on (Settings > Developer Settings) and the network set to **Solana Devnet**
- Two wallets: **Poster** and **Hunter**
- Devnet SOL in both (faucet.solana.com)
- Devnet USDC in the Poster wallet (faucet.circle.com, choose Solana Devnet)

## 1. Deploy the program with Solana Playground (no installs)

1. Open https://beta.solpg.io and create a new **Anchor (Rust)** project.
2. Replace the contents of `src/lib.rs` with `playground/lib.rs` from this repo. It is the real program with a **60 second** review window so refunds can be tested quickly.
3. Open the wallet at the bottom left, create or import a Playground wallet, and run `solana airdrop 2` in its terminal (repeat once or twice, or use faucet.solana.com). Deploying needs about 3 SOL.
4. Open **Build & Deploy**, click **Build**. If it complains about `declare_id!`, copy the program id shown there into `declare_id!("...")` and build again.
5. Make sure the cluster is **devnet** and click **Deploy**.
6. Copy the **program id**.

If Playground rejects the build because of its Anchor version, use GitHub Codespaces instead: open this repo in a Codespace, install Rust, Solana CLI and Anchor 0.30.1, then run `anchor build`, `anchor keys sync`, `anchor build`, `anchor deploy --provider.cluster devnet`. For that path use `programs/bounty/src/lib.rs` and change `REVIEW_WINDOW_SECS` to `60` yourself.

The website uses the IDL checked in at `web/lib/idl.json`, so you do not need to export an IDL from Playground.

## 2. Configure Railway

Service settings: **Root Directory** = `web`.

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_SOLANA_RPC` | `https://api.devnet.solana.com` |
| `NEXT_PUBLIC_PROGRAM_ID` | the program id from step 1 |
| `NEXT_PUBLIC_REWARD_MINT` | `4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU` |
| `NEXT_PUBLIC_REWARD_DECIMALS` | `6` |
| `NEXT_PUBLIC_REWARD_SYMBOL` | `USDC` |
| `NEXT_PUBLIC_REVIEW_WINDOW_SECS` | `60` (must match the program build) |

These are baked in at build time, so redeploy after changing any of them. The site's banner should read "Connected to devnet. Program ...".

## 3. Test checklist

Use `explorer.solana.com/?cluster=devnet` to look at each transaction.

**Happy path**
- [ ] Poster posts a bounty (reward 5 USDC, closes in 10 minutes). It appears on the board and the escrow total goes up.
- [ ] Poster's USDC balance dropped by 5.
- [ ] Hunter opens the poster and submits a link. Submission count on the board goes to 1.
- [ ] Hunter cannot submit twice. Poster cannot submit to their own bounty.
- [ ] Poster accepts the submission. Hunter's USDC balance rises by 5 and the poster page shows CAUGHT.

**Cancel**
- [ ] Poster posts a second bounty, then calls it off before any submission. Reward is refunded and the poster shows CALLED OFF.
- [ ] On a bounty with a submission, the call-off button is gone.

**Refund**
- [ ] Post a third bounty closing in 5 minutes, submit as Hunter, do nothing.
- [ ] After the deadline plus 60 seconds, the Poster sees "Reclaim reward". Clicking it returns the reward.
- [ ] Before that time the page shows the date by which a winner must be picked.

**Guard rails** (expect an error message on the page)
- [ ] A Hunter cannot accept someone else's bounty.
- [ ] Submitting after the deadline fails.
- [ ] A reward larger than the Poster's USDC balance fails.

## 4. Before mainnet

Rebuild the program with the real 7 day window (`programs/bounty/src/lib.rs`), set `NEXT_PUBLIC_REVIEW_WINDOW_SECS` back to `604800`, get an audit, and move to a paid RPC.

## Troubleshooting

- **"No program configured" or "not a valid address"**: check `NEXT_PUBLIC_PROGRAM_ID` for quotes or spaces, then redeploy.
- **Board empty but no error**: the program id may not match the deployed program.
- **Transactions fail with a token account error**: the Poster has no devnet USDC account yet. Use the Circle faucet first.
- **Rate limit errors**: the public devnet RPC throttles. Retry, or use a free Helius or Quicknode devnet URL.
