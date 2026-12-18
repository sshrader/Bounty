import { CLUSTER_LABEL, PROGRAM_ID } from "@/lib/config";

export default function SetupBanner() {
  if (PROGRAM_ID) {
    return <div className="note">Connected to {CLUSTER_LABEL}. Program {PROGRAM_ID.toBase58()}</div>;
  }
  return (
    <div className="note">
      No program configured. Deploy the program, then set NEXT_PUBLIC_PROGRAM_ID (see README).
    </div>
  );
}
