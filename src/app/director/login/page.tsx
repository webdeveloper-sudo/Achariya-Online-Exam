import { redirect } from "next/navigation";

/** Old address: all staff now sign in at /admin. */
export default function OldLoginPage() {
  redirect("/admin");
}
