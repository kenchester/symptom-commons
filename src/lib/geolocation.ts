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

/**
 * Vercel populates x-vercel-ip-* headers on every request at the edge —
 * no external geolocation API call needed. These headers are absent in
 * local dev, which is fine (falls back to "unknown").
 */
async function ipLocation(): Promise<LocationSnapshot> {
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

/** Manual postal code, when provided, always wins over IP geolocation. */
export async function resolveLocation(
  manualPostalCode: string | null,
): Promise<LocationSnapshot> {
  if (manualPostalCode) {
    return {
      source: "manual",
      postal_code: manualPostalCode,
      city: null,
      region: null,
      country: null,
      latitude: null,
      longitude: null,
    };
  }

  return ipLocation();
}
