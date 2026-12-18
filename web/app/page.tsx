import Link from "next/link";
import WalletButton from "./wallet-button";

// Demo data. Replace with accounts fetched from the program once it is deployed.
const DEMO = [
  { id: 1, title: "Fix mobile layout bug on landing page", reward: "150 USDC", due: "7 days" },
  { id: 2, title: "Write an Anchor test suite for an escrow program", reward: "400 USDC", due: "14 days" },
  { id: 3, title: "Design a logo and brand sheet", reward: "250 USDC", due: "10 days" },
];

export default function Home() {
  return (
    <>
      <header>
        <span className="logo">Bounty</span>
        <nav>
          <Link href="/">Board</Link>
          <Link href="/new">Post a bounty</Link>
          <WalletButton />
        </nav>
      </header>
      <main>
        <h1>Get paid when the work is accepted.</h1>
        <p className="sub">Rewards are locked in on-chain escrow the moment a bounty is posted.</p>
        <div className="note">Demo listings. Live bounties appear here once the program is deployed.</div>
        {DEMO.map((b) => (
          <div className="card" key={b.id}>
            <div>
              <h3>{b.title}</h3>
              <p>Closes in {b.due}</p>
            </div>
            <span className="reward">{b.reward}</span>
          </div>
        ))}
      </main>
    </>
  );
}
