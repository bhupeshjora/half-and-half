import { countryFromAcceptLanguage, normalizeCountry } from "../shared/countries.js";

const HEADER_KEYS = [
  "cf-ipcountry",
  "x-vercel-ip-country",
  "cloudfront-viewer-country",
  "x-country-code",
  "x-appengine-country",
  "fly-client-country",
];

export type HeaderMap = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value;
}

export function detectCountry(headers: HeaderMap): string {
  for (const key of HEADER_KEYS) {
    const code = normalizeCountry(first(headers[key]));
    if (code) return code;
  }
  return countryFromAcceptLanguage(first(headers["accept-language"])) ?? "US";
}
