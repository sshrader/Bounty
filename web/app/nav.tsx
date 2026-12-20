import Link from "next/link";
import WalletButton from "./wallet-button";
import { BOARD_URL, PROGRAM_ID } from "@/lib/config";

export default function Nav() {
  return (
    <header>
      <Link href="/" className="logo">Get Paid</Link>
      <nav>
        {!PROGRAM_ID && BOARD_URL ? (
          <a href={BOARD_URL} target="_blank" rel="noopener noreferrer">Job board (devnet test)</a>
        ) : (
          <>
            <Link href="/">The Board</Link>
            <Link href="/new">Post a Job</Link>
            <WalletButton />
          </>
        )}
      </nav>
    </header>
  );
}
