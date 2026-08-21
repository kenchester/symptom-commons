"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { resolveLocation, type ResolvedPlace } from "@/lib/geolocation";
import { classifySymptomText } from "@/lib/symptomClassifier";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function addBox() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in.");

  const { data: existing, error: fetchError } = await supabase
    .from("household_boxes")
    .select("label")
    .eq("account_id", user.id);
  if (fetchError) throw new Error(fetchError.message);

  const usedNumbers = new Set(
    (existing ?? [])
      .map((b) => /^Member (\d+)$/.exec(b.label)?.[1])
      .filter((n): n is string => Boolean(n))
      .map(Number),
  );
  let next = 1;
  while (usedNumbers.has(next)) next += 1;

  const { error } = await supabase
    .from("household_boxes")
    .insert({ account_id: user.id, label: `Member ${next}` });
  if (error) throw new Error(error.message);

  revalidatePath("/log");
}

export async function removeBox(boxId: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("household_boxes")
    .delete()
    .eq("id", boxId);
  if (error) throw new Error(error.message);

  revalidatePath("/log");
}

export type DailyEntryInput = {
  boxId: string;
  checked: boolean;
  text: string;
};

export type SaveDailyEntriesState = { error: string | null; ok: boolean };

export async function saveDailyEntries(
  entries: DailyEntryInput[],
  manualPlace: ResolvedPlace | null,
): Promise<SaveDailyEntriesState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not signed in.", ok: false };

  const location = await resolveLocation(manualPlace);
  const date = todayIso();

  const rows = (
    await Promise.all(
      entries.map(async (e) => {
        const text = e.text.trim();
        if (e.checked) {
          return {
            box_id: e.boxId,
            date,
            entry_type: "no_symptoms" as const,
            text_content: null,
            parsed_tags: null,
            needs_review: false,
            location_snapshot: location,
          };
        }
        if (text) {
          const { categories, needsReview } = await classifySymptomText(text);
          return {
            box_id: e.boxId,
            date,
            entry_type: "text" as const,
            text_content: text,
            parsed_tags: { categories },
            needs_review: needsReview,
            location_snapshot: location,
          };
        }
        return null;
      }),
    )
  ).filter((r): r is NonNullable<typeof r> => r !== null);

  if (rows.length === 0) {
    return { error: "Nothing to save yet — check a box or add a note.", ok: false };
  }

  const { error: upsertError } = await supabase
    .from("daily_entries")
    .upsert(rows, { onConflict: "box_id,date" });
  if (upsertError) return { error: upsertError.message, ok: false };

  const { error: accountError } = await supabase
    .from("accounts")
    .update({ home_location: location })
    .eq("id", user.id);
  if (accountError) return { error: accountError.message, ok: false };

  revalidatePath("/log");
  return { error: null, ok: true };
}
