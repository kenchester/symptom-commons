import Link from "next/link";

export default function CheckEmailPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
      <h1 className="text-2xl font-semibold">Check your email</h1>
      <p className="max-w-sm text-zinc-600 dark:text-zinc-400">
        We sent a confirmation link to the email you signed up with. Click it
        to activate your account, then come back and{" "}
        <Link href="/login" className="font-medium underline">
          sign in
        </Link>
        .
      </p>
    </div>
  );
}
