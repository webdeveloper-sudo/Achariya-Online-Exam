import { redirect } from "next/navigation";

/** Unknown addresses go to the staff sign-in, which sends signed-in people to their start page. */
export default function CatchAll() {
  redirect("/admin");
}
