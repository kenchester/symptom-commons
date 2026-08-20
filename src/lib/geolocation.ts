import { headers } from "next/headers";

export type LocationSnapshot = {
  source: "manual" | "ip" | "unknown";
  postal_code: string | null;
  city: string | null;
  region: string | null;
  country: string | null;
  latitude: number | null;
  longitude: number | null;
};

/** A place resolved via Mapbox's Search Box API — real coordinates, not free text. */
export type ResolvedPlace = {
  city: string | null;
  region: string | null;
  country: string | null;
  latitude: number;
  longitude: number;
};

/**
 * Vercel populates x-vercel-ip-* headers on every request at the edge —
 * no external geolocation API call needed. These headers are absent in
 * local dev, which is fine (falls back to "unknown").
 */
export async function ipLocation(): Promise<LocationSnapshot> {
  const h = await headers();
  const city = h.get("x-vercel-ip-city");
  const country = h.get("x-vercel-ip-country");
  const region = h.get("x-vercel-ip-country-region");
  const postalCode = h.get("x-vercel-ip-postal-code");
  const lat = h.get("x-vercel-ip-latitude");
  const lon = h.get("x-vercel-ip-longitude");

  if (!country && !city && !postalCode) {
    return {
      source: "unknown",
      postal_code: null,
      city: null,
      region: null,
      country: null,
      latitude: null,
      longitude: null,
    };
  }

  return {
    source: "ip",
    postal_code: postalCode ? decodeURIComponent(postalCode) : null,
    city: city ? decodeURIComponent(city) : null,
    region: region,
    country: country,
    latitude: lat ? Number(lat) : null,
    longitude: lon ? Number(lon) : null,
  };
}

/**
 * A manual override, when provided, always wins over IP geolocation.
 * It must be a place resolved via Mapbox autocomplete (real
 * coordinates) rather than raw typed text — free text doesn't
 * disambiguate "Stamford" (there are several) or tie to a lat/lon for
 * later aggregation.
 */
export async function resolveLocation(
  manualPlace: ResolvedPlace | null,
): Promise<LocationSnapshot> {
  if (manualPlace) {
    return {
      source: "manual",
      postal_code: null,
      city: manualPlace.city,
      region: manualPlace.region,
      country: manualPlace.country,
      latitude: manualPlace.latitude,
      longitude: manualPlace.longitude,
    };
  }

  return ipLocation();
}

/** Short human-readable summary for showing the user what we detected. */
export function describeLocation(loc: LocationSnapshot): string {
  if (loc.source === "unknown") return "Couldn't detect a location";
  const parts = [loc.city, loc.region, loc.country].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : "Couldn't detect a location";
}
