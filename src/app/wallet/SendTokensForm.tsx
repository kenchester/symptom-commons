"use client";

import { useState, useTransition } from "react";
import { sendTokens } from "./actions";

export default function SendTokensForm() {
  const [code, setCode] = useState("");
  const [amount, setAmount] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<{ error: string | null; ok: boolean } | null>(
    null,
  );

  const parsedAmount = Number(amount);
  const validAmount = Number.isInteger(parsedAmount) && parsedAmount > 0;

  function handleReview(e: React.FormEvent) {
    e.preventDefault();
    setResult(null);
    if (!code.trim() || !validAmount) return;
    setConfirming(true);
  }

  function handleConfirm() {
    startTransition(async () => {
      const res = await sendTokens(code.trim(), parsedAmount);
      setResult(res);
      setConfirming(false);
      if (res.ok) {
        setCode("");
        setAmount("");
      }
    });
  }

  if (confirming) {
    return (
      <div className="flex flex-col gap-3 rounded border border-zinc-300 p-4 dark:border-zinc-700">
        <p>
          Send <span className="font-semibold">{parsedAmount} tokens</span>{" "}
          to wallet code{" "}
          <span className="font-mono font-semibold">{code.trim().toUpperCase()}</span>?
        </p>
        <div className="flex gap-3">
          <button
            type="button"
            onClick={handleConfirm}
            disabled={isPending}
            className="rounded bg-zinc-950 px-4 py-2 font-medium text-white disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-950"
          >
            {isPending ? "Sending…" : "Confirm send"}
          </button>
          <button
            type="button"
            onClick={() => setConfirming(false)}
            disabled={isPending}
            className="rounded border border-zinc-300 px-4 py-2 font-medium disabled:opacity-50 dark:border-zinc-700"
          >
            Cancel
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleReview} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <label htmlFor="recipient" className="text-sm font-medium">
          Recipient wallet code
        </label>
        <input
          id="recipient"
          type="text"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="e.g. AB12CD34"
          className="max-w-xs rounded border border-zinc-300 px-3 py-1.5 font-mono uppercase dark:border-zinc-700 dark:bg-zinc-900"
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="amount" className="text-sm font-medium">
          Amount
        </label>
        <input
          id="amount"
          type="number"
          min={1}
          step={1}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="max-w-[10rem] rounded border border-zinc-300 px-3 py-1.5 dark:border-zinc-700 dark:bg-zinc-900"
        />
      </div>

      {result?.error ? <p className="text-sm text-red-600">{result.error}</p> : null}
      {result?.ok ? (
        <p className="text-sm text-green-600">Tokens sent.</p>
      ) : null}

      <button
        type="submit"
        disabled={!code.trim() || !validAmount}
        className="self-start rounded bg-zinc-950 px-4 py-2 font-medium text-white disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-950"
      >
        Review send
      </button>
    </form>
  );
}
