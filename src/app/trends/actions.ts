"use server";

import { createClient } from "@/lib/supabase/server";

export type LocationOption = {
  city: string | null;
  region: string | null;
  country: string | null;
  label: string;
};

export async function searchLocations(query: string): Promise<LocationOption[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_locations", {
    p_query: trimmed,
  });
  if (error) {
    console.error("Location search failed:", error.message);
    return [];
  }
  return data ?? [];
}

export type TagTrend = {
  category: string;
  currentCount: number;
  priorCount: number;
};

export type LocationTrendsResult =
  | { metFloor: false; periodDays: number }
  | {
      metFloor: true;
      periodDays: number;
      distinctAccounts: number;
      tags: TagTrend[];
    };

type RawTag = { category: string; current_count: number; prior_count: number };
type RawResult =
  | { metFloor: false; periodDays: number }
  | {
      metFloor: true;
      periodDays: number;
      distinctAccounts: number;
      tags: RawTag[];
    };

export async function getLocationTrends(
  location: { city: string | null; region: string | null; country: string | null },
  periodDays: 7 | 14 | 30,
): Promise<LocationTrendsResult> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_location_trends", {
    p_city: location.city,
    p_region: location.region,
    p_country: location.country,
    p_period_days: periodDays,
  });
  if (error) {
    console.error("Location trends failed:", error.message);
    return { metFloor: false, periodDays };
  }

  const result = data as RawResult;
  if (!result.metFloor) {
    return { metFloor: false, periodDays: result.periodDays };
  }
  return {
    metFloor: true,
    periodDays: result.periodDays,
    distinctAccounts: result.distinctAccounts,
    tags: result.tags.map((t) => ({
      category: t.category,
      currentCount: t.current_count,
      priorCount: t.prior_count,
    })),
  };
}
