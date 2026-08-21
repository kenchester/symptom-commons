"use client";

import { useState, useTransition } from "react";
import { saveDailyEntries } from "./actions";
import CityAutocomplete, { type CityAutocompleteValue } from "./CityAutocomplete";

type Box = { id: string; label: string };
type ExistingEntry = {
  box_id: string;
  entry_type: "no_symptoms" | "text";
  text_content: string | null;
  parsed_tags: { categories: string[] } | null;
  needs_review: boolean;
};

type RowState = { checked: boolean; text: string };

function initialRows(boxes: Box[], existing: ExistingEntry[]) {
  const byBox = new Map(existing.map((e) => [e.box_id, e]));
  const rows: Record<string, RowState> = {};
  for (const box of boxes) {
    const entry = byBox.get(box.id);
    rows[box.id] = {
      checked: entry?.entry_type === "no_symptoms",
      text: entry?.entry_type === "text" ? entry.text_content ?? "" : "",
    };
  }
  return rows;
}

export default function DailyEntryForm({
  boxes,
  existingEntries,
  initialCity,
  detectedLocation,
}: {
  boxes: Box[];
  existingEntries: ExistingEntry[];
  initialCity: CityAutocompleteValue | null;
  detectedLocation: string;
}) {
  const [rows, setRows] = useState<Record<string, RowState>>(() =>
    initialRows(boxes, existingEntries),
  );
  const tagsByBox = new Map(existingEntries.map((e) => [e.box_id, e.parsed_tags]));
  const [city, setCity] = useState<CityAutocompleteValue | null>(initialCity);
  const [isPending, startTransition] = useTransition();
  const [result, setResult] = useState<{ error: string | null; ok: boolean } | null>(
    null,
  );

  function setChecked(boxId: string, checked: boolean) {
    setRows((prev) => ({
      ...prev,
      [boxId]: { checked, text: checked ? "" : prev[boxId]?.text ?? "" },
    }));
  }

  function setText(boxId: string, text: string) {
    setRows((prev) => ({
      ...prev,
      [boxId]: { checked: text ? false : prev[boxId]?.checked ?? false, text },
    }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setResult(null);
    startTransition(async () => {
      const entries = boxes.map((box) => ({
        boxId: box.id,
        checked: rows[box.id]?.checked ?? false,
        text: rows[box.id]?.text ?? "",
      }));
      const res = await saveDailyEntries(entries, city?.place ?? null);
      setResult(res);
    });
  }

  if (boxes.length === 0) {
    return (
      <p className="text-sm text-zinc-500">
        Add a household member above before logging today&apos;s check-in.
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <ul className="flex flex-col gap-3">
        {boxes.map((box) => {
          const row = rows[box.id] ?? { checked: false, text: "" };
          const existing = existingEntries.find((e) => e.box_id === box.id);
          const tags = tagsByBox.get(box.id);
          return (
            <li
              key={box.id}
              className="flex flex-col gap-2 rounded border border-zinc-200 p-3 dark:border-zinc-800"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <span className="w-28 shrink-0 font-medium">{box.label}</span>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={row.checked}
                    onChange={(e) => setChecked(box.id, e.target.checked)}
                  />
                  No symptoms / feeling good
                </label>
                <input
                  type="text"
                  placeholder="Describe any symptoms…"
                  value={row.text}
                  disabled={row.checked}
                  onChange={(e) => setText(box.id, e.target.value)}
                  className="flex-1 rounded border border-zinc-300 px-3 py-1.5 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900"
                />
              </div>
              {existing?.entry_type === "text" ? (
                <div className="flex flex-col gap-1 pl-0 sm:pl-32">
                  <p className="text-xs text-zinc-500">
                    Tags:{" "}
                    {tags === null || tags === undefined
                      ? "(not available)"
                      : tags.categories.length === 0
                        ? "(none matched)"
                        : tags.categories.join(", ")}
                  </p>
                  {existing.needs_review ? (
                    <p className="text-xs font-medium text-amber-600">
                      Flagged for review
                    </p>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      <div className="flex flex-col gap-1">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Detected location (from your IP):{" "}
          <span className="font-medium text-zinc-950 dark:text-zinc-50">
            {detectedLocation}
          </span>
        </p>
        <label htmlFor="city" className="text-sm font-medium">
          City (optional override)
        </label>
        <CityAutocomplete id="city" initialValue={initialCity} onChange={setCity} />
      </div>

      {result?.error ? <p className="text-sm text-red-600">{result.error}</p> : null}
      {result?.ok ? (
        <p className="text-sm text-green-600">Saved today&apos;s check-in.</p>
      ) : null}

      <button
        type="submit"
        disabled={isPending}
        className="self-start rounded bg-zinc-950 px-4 py-2 font-medium text-white disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-950"
      >
        {isPending ? "Saving…" : "Save check-in"}
      </button>
    </form>
  );
}
