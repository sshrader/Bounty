import type { Metadata } from "next";
import Nav from "../nav";
import Login from "./login";
import Panel from "./panel";
import { adminConfigured, adminProblem, isAdmin } from "@/lib/server/admin-auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin | Get Paid", robots: { index: false, follow: false } };

export default async function AdminPage() {
  let body: React.ReactNode;
  if (!adminConfigured()) {
    body = <div className="note">{adminProblem()} Set it under Variables in Railway and redeploy. The admin page stays closed until then.</div>;
  } else if (!(await isAdmin())) {
    body = <Login />;
  } else {
    body = <Panel />;
  }
  return (
    <>
      <Nav />
      <main>{body}</main>
    </>
  );
}
