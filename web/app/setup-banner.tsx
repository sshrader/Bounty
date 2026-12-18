import { CLUSTER_LABEL, PROGRAM_ID, PROGRAM_ID_INVALID } from "@/lib/config";

export default function SetupBanner() {
  if (PROGRAM_ID) {
    return <div className="note">Connected to {CLUSTER_LABEL}. Program {PROGRAM_ID.toBase58()}</div>;
  }
  if (PROGRAM_ID_INVALID) {
    return (
      <div className="note">
        NEXT_PUBLIC_PROGRAM_ID is not a valid address. Remove any quotes or spaces and redeploy.
      </div>
    );
  }
  return (
    <div className="note">
      No program configured. Deploy the program, then set NEXT_PUBLIC_PROGRAM_ID (see README).
    </div>
  );
}
