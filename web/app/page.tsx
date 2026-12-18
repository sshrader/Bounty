import Link from "next/link";
import WalletButton from "./wallet-button";

// Demo data. Replace with accounts fetched from the program once it is deployed.
const DEMO = [
  { id: 1, title: "Fix mobile layout bug on landing page", reward: "150", due: "7 days", tag: "Frontend" },
  { id: 2, title: "Write an Anchor test suite for an escrow program", reward: "400", due: "14 days", tag: "Rust" },
  { id: 3, title: "Design a logo and brand sheet", reward: "250", due: "10 days", tag: "Design" },
  { id: 4, title: "Translate our docs into Spanish", reward: "120", due: "5 days", tag: "Writing" },
  { id: 5, title: "Find the memory leak in our indexer", reward: "600", due: "21 days", tag: "Backend" },
  { id: 6, title: "Shoot a 60 second product video", reward: "300", due: "12 days", tag: "Video" },
];

export default function Home() {
  return (
    <>
      <header>
        <Link href="/" className="logo">★ Bounty</Link>
        <nav>
          <Link href="/">The Board</Link>
          <Link href="/new">Post a Poster</Link>
          <WalletButton />
        </nav>
      </header>
      <main>
        <section className="hero">
          <div className="eyebrow">★ ★ ★ OPEN FOR HUNTERS ★ ★ ★</div>
          <h1>Wanted: <span>Skilled Hunters</span></h1>
          <p>Every reward is locked in on-chain escrow before the poster goes up. Deliver the goods, collect the gold. No ghosting, no chasing payment.</p>
          <Link href="/new" className="btn gold">Post a bounty</Link>
        </section>

        <div className="stats">
          <div><b>$1,820</b><small>IN ESCROW</small></div>
          <div><b>6</b><small>OPEN POSTERS</small></div>
          <div><b>100%</b><small>ESCROW-BACKED</small></div>
        </div>
        <div className="rule" />
        <div className="note">Demo posters. Live bounties appear here once the program is deployed.</div>

        <div className="grid">
          {DEMO.map((b) => (
            <article className="poster" key={b.id}>
              <div className="wanted">WANTED</div>
              <div className="tag">★ {b.tag.toUpperCase()} ★</div>
              <div className="frame">
                <h3>{b.title}</h3>
              </div>
              <div className="reward-label">REWARD</div>
              <div className="reward">${b.reward} USDC</div>
              <div className="meta">Closes in {b.due}</div>
              <button className="btn">Hunt this bounty</button>
            </article>
          ))}
        </div>

        <h2 className="sec">How the hunt works</h2>
        <div className="how">
          <div><b>1. Post</b><p>Name the job and the reward. The gold goes into escrow right away.</p></div>
          <div><b>2. Hunt</b><p>Hunters submit their work before the deadline.</p></div>
          <div><b>3. Collect</b><p>The poster picks a winner and the vault pays out instantly.</p></div>
        </div>
      </main>
    </>
  );
}
