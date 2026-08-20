"use client";

import { useEffect, useRef, useState } from "react";
import type { ResolvedPlace } from "@/lib/geolocation";

type Suggestion = {
  mapboxId: string;
  name: string;
  placeFormatted: string;
};

type RetrieveResponse = {
  features: {
    properties: {
      context?: {
        place?: { name?: string };
        region?: { name?: string };
        country?: { name?: string };
      };
      coordinates: { latitude: number; longitude: number };
    };
  }[];
};

type SuggestResponse = {
  suggestions: {
    mapbox_id: string;
    name: string;
    place_formatted?: string;
  }[];
};

export type CityAutocompleteValue = {
  label: string;
  place: ResolvedPlace;
};

export default function CityAutocomplete({
  id,
  initialValue,
  onChange,
}: {
  id?: string;
  initialValue: CityAutocompleteValue | null;
  onChange: (value: CityAutocompleteValue | null) => void;
}) {
  const [query, setQuery] = useState(initialValue?.label ?? "");
  const [selectedLabel, setSelectedLabel] = useState(initialValue?.label ?? "");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errored, setErrored] = useState(false);
  const sessionTokenRef = useRef(crypto.randomUUID());

  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

  useEffect(() => {
    if (!token) return;

    const timeout = setTimeout(async () => {
      if (query.length < 2 || query === selectedLabel) {
        setSuggestions([]);
        setOpen(false);
        return;
      }

      setLoading(true);
      setErrored(false);
      try {
        const url = new URL("https://api.mapbox.com/search/searchbox/v1/suggest");
        url.searchParams.set("q", query);
        url.searchParams.set("session_token", sessionTokenRef.current);
        url.searchParams.set("access_token", token);
        url.searchParams.set("types", "place");
        url.searchParams.set("limit", "6");

        const res = await fetch(url.toString());
        if (!res.ok) throw new Error(`Mapbox suggest failed: ${res.status}`);
        const data: SuggestResponse = await res.json();
        setSuggestions(
          data.suggestions.map((s) => ({
            mapboxId: s.mapbox_id,
            name: s.name,
            placeFormatted: s.place_formatted ?? "",
          })),
        );
        setOpen(true);
      } catch {
        setErrored(true);
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, token]);

  async function selectSuggestion(s: Suggestion) {
    if (!token) return;
    const label = s.placeFormatted ? `${s.name}, ${s.placeFormatted}` : s.name;
    try {
      const url = new URL(
        `https://api.mapbox.com/search/searchbox/v1/retrieve/${s.mapboxId}`,
      );
      url.searchParams.set("session_token", sessionTokenRef.current);
      url.searchParams.set("access_token", token);

      const res = await fetch(url.toString());
      if (!res.ok) throw new Error(`Mapbox retrieve failed: ${res.status}`);
      const data: RetrieveResponse = await res.json();
      const feature = data.features[0];
      if (!feature) throw new Error("No feature returned");

      const place: ResolvedPlace = {
        city: feature.properties.context?.place?.name ?? s.name,
        region: feature.properties.context?.region?.name ?? null,
        country: feature.properties.context?.country?.name ?? null,
        latitude: feature.properties.coordinates.latitude,
        longitude: feature.properties.coordinates.longitude,
      };

      setQuery(label);
      setSelectedLabel(label);
      setOpen(false);
      setSuggestions([]);
      sessionTokenRef.current = crypto.randomUUID();
      onChange({ label, place });
    } catch {
      setErrored(true);
    }
  }

  function handleQueryChange(value: string) {
    setQuery(value);
    if (value !== selectedLabel) {
      onChange(null);
    }
  }

  if (!token) {
    return (
      <p className="text-sm text-amber-600">
        City search isn&apos;t configured yet (missing Mapbox token).
      </p>
    );
  }

  return (
    <div className="relative max-w-xs">
      <input
        id={id}
        type="text"
        value={query}
        onChange={(e) => handleQueryChange(e.target.value)}
        onFocus={() => suggestions.length > 0 && setOpen(true)}
        placeholder="Search for your city…"
        className="w-full rounded border border-zinc-300 px-3 py-1.5 dark:border-zinc-700 dark:bg-zinc-900"
      />
      {loading ? (
        <p className="mt-1 text-xs text-zinc-500">Searching…</p>
      ) : null}
      {errored ? (
        <p className="mt-1 text-xs text-red-600">
          City search failed — try again.
        </p>
      ) : null}
      {open && suggestions.length > 0 ? (
        <ul className="absolute z-10 mt-1 w-full rounded border border-zinc-300 bg-white shadow-md dark:border-zinc-700 dark:bg-zinc-900">
          {suggestions.map((s) => (
            <li key={s.mapboxId}>
              <button
                type="button"
                onClick={() => selectSuggestion(s)}
                className="block w-full px-3 py-1.5 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <span className="font-medium">{s.name}</span>
                {s.placeFormatted ? (
                  <span className="text-zinc-500"> — {s.placeFormatted}</span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
