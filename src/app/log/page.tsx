import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/lib/auth/actions";
import { ipLocation, describeLocation, type LocationSnapshot } from "@/lib/geolocation";
import BoxManager from "./BoxManager";
import DailyEntryForm from "./DailyEntryForm";
import type { CityAutocompleteValue } from "./CityAutocomplete";

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export default async function LogPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const date = todayIso();

  const [{ data: boxes }, { data: account }] = await Promise.all([
    supabase
      .from("household_boxes")
      .select("id, label")
      .order("label", { ascending: true }),
    supabase
      .from("accounts")
      .select("home_location")
      .eq("id", user.id)
      .maybeSingle(),
  ]);

  const boxIds = (boxes ?? []).map((b) => b.id);
  const { data: entries } =
    boxIds.length > 0
      ? await supabase
          .from("daily_entries")
          .select("box_id, entry_type, text_content, parsed_tags, needs_review")
          .eq("date", date)
          .in("box_id", boxIds)
      : { data: [] };

  const homeLocation = account?.home_location as LocationSnapshot | null | undefined;
  const initialCity: CityAutocompleteValue | null =
    homeLocation?.source === "manual" &&
    homeLocation.latitude != null &&
    homeLocation.longitude != null
      ? {
          label: describeLocation(homeLocation),
          place: {
            city: homeLocation.city,
            region: homeLocation.region,
            country: homeLocation.country,
            latitude: homeLocation.latitude,
            longitude: homeLocation.longitude,
          },
        }
      : null;

  const detectedLocation = describeLocation(await ipLocation());

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-8 px-6 py-10">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Today&apos;s check-in</h1>
        <div className="flex items-center gap-4">
          <Link href="/wallet" className="text-sm font-medium underline">
            Wallet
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

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Household</h2>
        <BoxManager boxes={boxes ?? []} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Log for {date}</h2>
        <DailyEntryForm
          boxes={boxes ?? []}
          existingEntries={entries ?? []}
          initialCity={initialCity}
          detectedLocation={detectedLocation}
        />
      </section>
    </div>
  );
}
