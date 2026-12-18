# Devnet testing guide

Goal: deploy the program to devnet, point the Railway site at it, and walk through every flow with two wallets. Rewards are paid in **SOL**, so no token accounts are needed.

## 0. What you need

- Phantom (or Solflare) with **Testnet Mode** on (Settings > Developer Settings) and the network set to **Solana Devnet**
- Two wallets: **Poster** and **Hunter**
- Devnet SOL in both (faucet.solana.com). Poster needs enough for the reward plus about 0.01 SOL of fees and rent.

## 1. Build and deploy the program (sBPFv3)

Devnet only accepts programs built in the newer **sBPFv3** format. Solana Playground builds the old format and fails with `Detected sbpf_version required by the executable which are not enabled`. Instead, build the `.so` with a real toolchain and upload it to Playground (Build & Deploy > Program binary > upload), with the program keypair imported under Program ID. Do not press Build in Playground.

To build it yourself (GitHub Codespaces works well):

```bash
curl -sSfL https://release.anza.xyz/v4.3.0/install | sh
export PATH="$HOME/.local/share/solana/install/active_release/bin:$PATH"
cargo install cargo-build-sbf --force --locked

# test build with a 60 second review window
./scripts/make-playground.sh && cp playground/lib.rs programs/bounty/src/lib.rs
solana-keygen new --no-bip39-passphrase --outfile target/deploy/bounty-keypair.json
# put that public key into declare_id!("...") in programs/bounty/src/lib.rs
cargo build-sbf --arch v3 --manifest-path programs/bounty/Cargo.toml
readelf -h target/deploy/bounty.so | grep Flags     # should end in 0x3
solana config set --url devnet && solana airdrop 2
solana program deploy target/deploy/bounty.so --program-id target/deploy/bounty-keypair.json
```

Do not commit the `cp` over `programs/bounty/src/lib.rs`; run `git checkout programs/bounty/src/lib.rs` afterwards. Re-deploying to the same program id upgrades the program in place, so Railway's program id does not change.

The website uses the IDL checked in at `web/lib/idl.json`. Regenerate it if you change the program.

## 2. Configure Railway

Service settings: **Root Directory** = `web`.

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_SOLANA_RPC` | a devnet RPC, e.g. `https://devnet.helius-rpc.com/?api-key=...` |
| `NEXT_PUBLIC_PROGRAM_ID` | the program id from step 1 |
| `NEXT_PUBLIC_REVIEW_WINDOW_SECS` | `60` (must match the program build) |

These are baked in at build time, so redeploy after changing any of them. The banner should read "Connected to devnet. Program ...".

## 3. Test checklist

Use `explorer.solana.com/?cluster=devnet` to look at each transaction.

**Happy path**
- [ ] Poster posts a bounty (0.1 SOL, closes in 10 minutes). The form shows a dollar estimate. It appears on the board and the escrow total goes up.
- [ ] Hunter opens the poster and submits a link. Submission count goes to 1.
- [ ] Hunter cannot submit twice. Poster cannot submit to their own bounty.
- [ ] Poster accepts. Hunter's SOL balance rises by exactly 0.1 and the poster shows CAUGHT.
- [ ] Poster clicks "Take down poster" and gets the small rent deposit back.

**Cancel**
- [ ] Post a second bounty and call it off before any submission. The reward comes back and the poster shows CALLED OFF.
- [ ] On a bounty with a submission, the call-off button is gone.

**Refund**
- [ ] Post a third bounty closing in 5 minutes, submit as Hunter, do nothing.
- [ ] After the deadline plus 60 seconds, the Poster sees "Reclaim reward". Clicking it returns the reward.

**Guard rails** (expect an error message on the page)
- [ ] Reward below 0.01 SOL is rejected.
- [ ] Submitting after the deadline fails.
- [ ] A reward larger than the Poster's balance fails.

## 4. Before mainnet

Rebuild the program with the real 7 day window (`programs/bounty/src/lib.rs`), set `NEXT_PUBLIC_REVIEW_WINDOW_SECS` back to `604800`, get an audit, and move to a paid RPC. Use a fresh program keypair.

## Troubleshooting

- **"No program configured" or "not a valid address"**: check `NEXT_PUBLIC_PROGRAM_ID` for quotes or spaces, then redeploy.
- **Board empty but no error**: the program id may not match the deployed program, or no bounties exist yet.
- **Transactions fail with insufficient funds**: the wallet needs the reward plus a little SOL for fees and rent.
- **Rate limit errors**: the public devnet RPC throttles. Use a free Helius or Quicknode devnet URL.
