import assert from "node:assert";
import { Keypair, PublicKey, SystemProgram, TransactionInstruction, TransactionMessage } from "@solana/web3.js";
import BN from "bn.js";
import { AddressLookupTableAccount } from "@solana/web3.js";
import { buildInstructions, buildLaunchTx, sharedAddresses, MAX_TX_BYTES } from "../lib/pump/launch";
import { inspectPump } from "../lib/pump/guard";
import { PUMP_SDK } from "@pump-fun/pump-sdk";

const rk = () => Keypair.generate().publicKey;
const g: any = {
  initialized: true, authority: rk(), feeRecipient: rk(), initialVirtualTokenReserves: new BN("1073000000000000"),
  initialVirtualSolReserves: new BN("30000000000"), initialRealTokenReserves: new BN("793100000000000"), tokenTotalSupply: new BN("1000000000000000"),
  feeBasisPoints: new BN(95), withdrawAuthority: rk(), enableMigrate: true, poolMigrationFee: new BN(0), creatorFeeBasisPoints: new BN(30),
  feeRecipients: Array.from({ length: 7 }, rk), setCreatorAuthority: rk(), adminSetCreatorAuthority: rk(), createV2Enabled: true, whitelistPda: rk(),
  reservedFeeRecipient: rk(), mayhemModeEnabled: false, reservedFeeRecipients: Array.from({ length: 7 }, rk), isCashbackEnabled: false,
  buybackFeeRecipients: Array.from({ length: 8 }, rk), buybackBasisPoints: new BN(0), initialVirtualQuoteReserves: new BN(0),
  whitelistedQuoteMints: [], creatorFeeConfigurable: false, maxConfigurableCreatorFeeBps: new BN(0), holderRewardClaimAuthority: new PublicKey("11111111111111111111111111111111"),
  isHolderRewardEnabled: false, maxCurveDepth: 0,
};
const user = rk(), mint = rk();
const coin = { name: "Founder Coin", symbol: "FOUND", uri: "https://example.test/api/coin/abcd1234abcd1234/metadata" };
const BH = "11111111111111111111111111111111";

(async () => {
  // no first buy: fits in one transaction without a lookup table
  const plain = await buildLaunchTx({ global: g, feeConfig: null, user, mint, coin, lamports: new BN(0), blockhash: BH, priority: 300000 });
  console.log(`no first buy: ${plain.size} bytes (limit ${MAX_TX_BYTES}) ->`, plain.tx && plain.size <= MAX_TX_BYTES ? "fits" : "TOO LARGE");
  assert.ok(plain.tx && plain.size <= MAX_TX_BYTES);
  // first buy without a table: does not fit
  const noTable = await buildLaunchTx({ global: g, feeConfig: null, user, mint, coin, lamports: new BN(500_000_000), blockhash: BH, priority: 300000 });
  console.log("first buy, no table:", noTable.tx ? "fits" : "too large (as expected)");
  // first buy with a lookup table of the shared addresses
  const addresses = (await sharedAddresses({ global: g, feeConfig: null, user })).map((k) => new PublicKey(k));
  const table = new AddressLookupTableAccount({ key: rk(), state: { deactivationSlot: BigInt("18446744073709551615"), lastExtendedSlot: 0, lastExtendedSlotStartIndex: 0, authority: user, addresses } });
  console.log("lookup table holds", addresses.length, "addresses");
  const withTable = await buildLaunchTx({ global: g, feeConfig: null, user, mint, coin, lamports: new BN(500_000_000), blockhash: BH, priority: 300000, table });
  console.log(`first buy + table: ${withTable.size} bytes ->`, withTable.tx ? "fits, guard passed" : "TOO LARGE");
  assert.ok(withTable.tx && withTable.size <= MAX_TX_BYTES);
  // guard accepts the real SDK output, and refuses tampering
  const want = (over: any = {}) => ({ user, mint, ...coin, lamports: 0n, ...over });
  const run = (ixs: TransactionInstruction[], w: any) => {
    const msg = new TransactionMessage({ payerKey: user, recentBlockhash: BH, instructions: ixs }).compileToV0Message();
    inspectPump(msg, msg.getAccountKeys(), w);
  };
  const lam = new BN(500_000_000);
  const good = await buildInstructions({ global: g, feeConfig: null, user, mint, coin, lamports: lam });
  run(good, want({ lamports: 500_000_000n }));
  const noBuy = await buildInstructions({ global: g, feeConfig: null, user, mint, coin, lamports: new BN(0) });
  run(noBuy, want());
  assert.throws(() => run(good, want({ lamports: 400_000_000n })), /more SOL/);
  assert.throws(() => run(good, want({ name: "Other" })), /coin details/);
  assert.throws(() => run([...noBuy, SystemProgram.transfer({ fromPubkey: user, toPubkey: rk(), lamports: 1 })], want()), /unknown instruction/);
  const notMine = await PUMP_SDK.createV2Instruction({ global: g, mint, ...coin, creator: rk(), user, mayhemMode: false } as any);
  assert.throws(() => run([notMine], want()), /creator/);
  assert.throws(() => run(noBuy.slice(0, 0), want()), /expected steps/);
  console.log("pump guard tests passed");
})().catch((e) => { console.error(e); process.exit(1); });
