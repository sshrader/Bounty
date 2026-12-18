# Devnet testing guide

Goal: deploy the program to devnet, point the Railway site at it, and walk through every flow with two wallets.

## 0. What you need

- Phantom (or Solflare) in your browser, with **Testnet Mode** on (Settings > Developer Settings) and the network set to **Solana Devnet**
- Two wallets: **Poster** and **Hunter**
- Devnet SOL in both (faucet.solana.com)
- Devnet USDC in the Poster wallet (faucet.circle.com, choose Solana Devnet)

## 1. Build and deploy the program (sBPFv3)

Devnet only accepts programs built in the newer **sBPFv3** format. Solana Playground still builds the old format and fails with `Detected sbpf_version required by the executable which are not enabled`, so use a real toolchain. The easiest way without installing anything locally is **GitHub Codespaces** (open this repo, then Code > Codespaces > Create).

In the Codespace terminal:

```bash
# one-time tool setup (takes a few minutes)
curl -sSfL https://release.anza.xyz/v4.3.0/install | sh
export PATH="$HOME/.local/share/solana/install/active_release/bin:$PATH"
cargo install cargo-build-sbf --force --locked
cargo install --git https://github.com/coral-xyz/anchor --tag v0.30.1 anchor-cli --locked   # or: avm install 0.30.1

# test build with the 60 second review window
./scripts/make-playground.sh && cp playground/lib.rs programs/bounty/src/lib.rs

solana-keygen new --outfile ~/.config/solana/id.json   # deploy wallet
solana config set --url devnet
solana airdrop 2   # repeat, or use faucet.solana.com. Deploying needs about 3 SOL.

anchor keys sync
cargo build-sbf --arch v3 --manifest-path programs/bounty/Cargo.toml
readelf -h target/deploy/bounty.so | grep Flags     # should end in 0x3
solana program deploy target/deploy/bounty.so --program-id target/deploy/bounty-keypair.json
```

Copy the program id it prints. Do **not** commit the `cp` over `programs/bounty/src/lib.rs`; run `git checkout programs/bounty/src/lib.rs` afterwards.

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
