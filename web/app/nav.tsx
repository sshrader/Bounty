import Link from "next/link";
import WalletButton from "./wallet-button";

export default function Nav() {
  return (
    <header>
      <Link href="/" className="logo">Get Paid</Link>
      <nav>
        <Link href="/">The Board</Link>
        <Link href="/new">Post a Job</Link>
        <WalletButton />
      </nav>
    </header>
  );
}
