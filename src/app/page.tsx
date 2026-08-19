import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect("/log");
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 px-6 py-16 text-center">
      <h1 className="text-3xl font-semibold">Symptom Commons</h1>
      <p className="max-w-md text-zinc-600 dark:text-zinc-400">
        A daily household symptom check-in. Not a diagnostic tool, and not
        for emergencies — in an emergency, call your local emergency number.
      </p>
      <div className="flex gap-4">
        <Link
          href="/login"
          className="rounded bg-zinc-950 px-4 py-2 font-medium text-white dark:bg-zinc-50 dark:text-zinc-950"
        >
          Sign in
        </Link>
        <Link
          href="/signup"
          className="rounded border border-zinc-300 px-4 py-2 font-medium dark:border-zinc-700"
        >
          Sign up
        </Link>
      </div>
    </div>
  );
}
