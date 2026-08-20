import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/lib/auth/actions";
import SendTokensForm from "./SendTokensForm";

type LedgerRow = {
  id: string;
  date: string;
  amount: number;
  reason: "daily_checkin" | "sent" | "received";
  counterparty_account_id: string | null;
  created_at: string;
};

function describeReason(row: LedgerRow, counterpartyCode: string | null): string {
  if (row.reason === "daily_checkin") return "Daily check-in";
  if (row.reason === "sent") return `Sent to ${counterpartyCode ?? "unknown"}`;
  return `Received from ${counterpartyCode ?? "unknown"}`;
}

export default async function WalletPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const [{ data: account }, { data: balance }, { data: history }] = await Promise.all([
    supabase.from("accounts").select("wallet_code").eq("id", user.id).maybeSingle(),
    supabase.rpc("get_my_wallet_balance"),
    supabase
      .from("token_ledger")
      .select("id, date, amount, reason, counterparty_account_id, created_at")
      .order("created_at", { ascending: false })
      .limit(25),
  ]);

  const rows = (history ?? []) as LedgerRow[];
  const counterpartyIds = [
    ...new Set(rows.map((r) => r.counterparty_account_id).filter((id): id is string => Boolean(id))),
  ];

  const codeByAccountId = new Map<string, string>();
  if (counterpartyIds.length > 0) {
    const { data: codes } = await supabase.rpc("get_counterparty_wallet_codes", {
      p_account_ids: counterpartyIds,
    });
    for (const row of codes ?? []) {
      codeByAccountId.set(row.account_id, row.wallet_code);
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-6 py-10">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Wallet</h1>
        <div className="flex items-center gap-4">
          <Link href="/log" className="text-sm font-medium underline">
            Today&apos;s check-in
          </Link>
          <form action={signOut}>
            <button
              type="submit"
              className="text-sm font-medium text-zinc-600 underline dark:text-zinc-400"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>

      <section className="flex flex-col gap-1">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Your wallet code (share this so others can send you tokens):
        </p>
        <p className="font-mono text-lg font-semibold">{account?.wallet_code}</p>
      </section>

      <section>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">Balance</p>
        <p className="text-3xl font-semibold">{balance ?? 0} tokens</p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Send tokens</h2>
        <SendTokensForm />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Recent activity</h2>
        {rows.length === 0 ? (
          <p className="text-sm text-zinc-500">No activity yet.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {rows.map((row) => (
              <li
                key={row.id}
                className="flex items-center justify-between rounded border border-zinc-200 px-3 py-2 text-sm dark:border-zinc-800"
              >
                <span>
                  {describeReason(row, row.counterparty_account_id ? codeByAccountId.get(row.counterparty_account_id) ?? null : null)}
                  <span className="ml-2 text-zinc-500">{row.date}</span>
                </span>
                <span
                  className={
                    row.amount < 0
                      ? "font-medium text-red-600"
                      : "font-medium text-green-600"
                  }
                >
                  {row.amount > 0 ? "+" : ""}
                  {row.amount}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
