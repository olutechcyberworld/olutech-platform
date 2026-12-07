import { redirect } from "next/navigation";

// /admin has nothing of its own yet; the request desk is the front page.
export default function AdminIndex() {
  redirect("/admin/requests");
}
