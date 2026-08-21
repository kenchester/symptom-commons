import Link from "next/link";
import { signOut } from "@/lib/auth/actions";

const LINKS = [
  { id: "log", href: "/log", label: "Today's check-in" },
  { id: "wallet", href: "/wallet", label: "Wallet" },
  { id: "trends", href: "/trends", label: "Trends" },
] as const;

export default function AuthedNav({
  current,
}: {
  current: (typeof LINKS)[number]["id"];
}) {
  return (
    <div className="flex items-center gap-4">
      {LINKS.filter((l) => l.id !== current).map((l) => (
        <Link key={l.id} href={l.href} className="text-sm font-medium underline">
          {l.label}
        </Link>
      ))}
      <form action={signOut}>
        <button
          type="submit"
          className="text-sm font-medium text-zinc-600 underline dark:text-zinc-400"
        >
          Sign out
        </button>
      </form>
    </div>
  );
}
