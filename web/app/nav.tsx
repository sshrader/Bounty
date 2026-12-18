import Link from "next/link";
import WalletButton from "./wallet-button";

export default function Nav() {
  return (
    <header>
      <Link href="/" className="logo">★ Bounty</Link>
      <nav>
        <Link href="/">The Board</Link>
        <Link href="/new">Post a Poster</Link>
        <WalletButton />
      </nav>
    </header>
  );
}
