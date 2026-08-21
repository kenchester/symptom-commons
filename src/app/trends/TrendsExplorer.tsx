"use client";

import { useEffect, useState } from "react";
import {
  searchLocations,
  getLocationTrends,
  type LocationOption,
  type LocationTrendsResult,
} from "./actions";

const PERIOD_OPTIONS = [7, 14, 30] as const;
type PeriodDays = (typeof PERIOD_OPTIONS)[number];

export default function TrendsExplorer() {
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<LocationOption[]>([]);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<LocationOption | null>(null);
  const [periodDays, setPeriodDays] = useState<PeriodDays>(7);
  const [result, setResult] = useState<LocationTrendsResult | null>(null);
  const [loadingResult, setLoadingResult] = useState(false);

  useEffect(() => {
    const timeout = setTimeout(async () => {
      if (query.length < 2 || query === selected?.label) {
        setOptions([]);
        setOpen(false);
        return;
      }
      const results = await searchLocations(query);
      setOptions(results);
      setOpen(true);
    }, 300);
    return () => clearTimeout(timeout);
  }, [query, selected]);

  useEffect(() => {
    if (!selected) return;
    let cancelled = false;
    const timeout = setTimeout(() => {
      setLoadingResult(true);
      getLocationTrends(selected, periodDays).then((r) => {
        if (!cancelled) {
          setResult(r);
          setLoadingResult(false);
        }
      });
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [selected, periodDays]);

  function selectOption(opt: LocationOption) {
    setSelected(opt);
    setQuery(opt.label);
    setOpen(false);
    setOptions([]);
  }

  function handleQueryChange(value: string) {
    setQuery(value);
    if (selected) setSelected(null);
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="relative max-w-sm">
        <input
          type="text"
          value={query}
          onChange={(e) => handleQueryChange(e.target.value)}
          onFocus={() => options.length > 0 && setOpen(true)}
          placeholder="Search a city, region, or country…"
          className="w-full rounded border border-zinc-300 px-3 py-1.5 dark:border-zinc-700 dark:bg-zinc-900"
        />
        {open && options.length > 0 ? (
          <ul className="absolute z-10 mt-1 w-full rounded border border-zinc-300 bg-white shadow-md dark:border-zinc-700 dark:bg-zinc-900">
            {options.map((opt, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => selectOption(opt)}
                  className="block w-full px-3 py-1.5 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  {opt.label}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {open && options.length === 0 && query.length >= 2 && !selected ? (
          <p className="mt-1 text-xs text-zinc-500">No matching locations with data yet.</p>
        ) : null}
      </div>

      {selected ? (
        <div className="flex flex-col gap-4">
          <div className="flex gap-2">
            {PERIOD_OPTIONS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setPeriodDays(d)}
                className={
                  d === periodDays
                    ? "rounded bg-zinc-950 px-3 py-1 text-sm font-medium text-white dark:bg-zinc-50 dark:text-zinc-950"
                    : "rounded border border-zinc-300 px-3 py-1 text-sm font-medium dark:border-zinc-700"
                }
              >
                {d} days
              </button>
            ))}
          </div>

          {loadingResult ? (
            <p className="text-sm text-zinc-500">Loading…</p>
          ) : result?.metFloor === false ? (
            <p className="text-sm text-zinc-500">
              Not enough reports yet in this area.
            </p>
          ) : result?.metFloor === true ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                {result.distinctAccounts} distinct reporting households in the
                last {result.periodDays} days.
              </p>
              {result.tags.length === 0 ? (
                <p className="text-sm text-zinc-500">
                  No symptom reports in this period.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-zinc-200 text-left dark:border-zinc-800">
                        <th className="py-1 pr-4 font-medium">Symptom</th>
                        <th className="py-1 pr-4 font-medium">
                          Count (last {result.periodDays}d)
                        </th>
                        <th className="py-1 font-medium">
                          vs. prior {result.periodDays}d
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.tags.map((t) => {
                        const trend =
                          t.currentCount > t.priorCount
                            ? "▲ up"
                            : t.currentCount < t.priorCount
                              ? "▼ down"
                              : "— flat";
                        const trendColor =
                          t.currentCount > t.priorCount
                            ? "text-red-600"
                            : t.currentCount < t.priorCount
                              ? "text-green-600"
                              : "text-zinc-500";
                        return (
                          <tr
                            key={t.category}
                            className="border-b border-zinc-100 dark:border-zinc-900"
                          >
                            <td className="py-1 pr-4">{t.category}</td>
                            <td className="py-1 pr-4">{t.currentCount}</td>
                            <td className={`py-1 font-medium ${trendColor}`}>
                              {trend}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
