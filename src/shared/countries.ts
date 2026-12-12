export type Country = { code: string; name: string };

/** Popular countries first, then the rest of the picker list. */
export const COUNTRIES: Country[] = [
  { code: "US", name: "United States" },
  { code: "GB", name: "United Kingdom" },
  { code: "JP", name: "Japan" },
  { code: "BR", name: "Brazil" },
  { code: "IN", name: "India" },
  { code: "KR", name: "South Korea" },
  { code: "ZA", name: "South Africa" },
  { code: "NG", name: "Nigeria" },
  { code: "MX", name: "Mexico" },
  { code: "FR", name: "France" },
  { code: "DE", name: "Germany" },
  { code: "CA", name: "Canada" },
  { code: "AU", name: "Australia" },
  { code: "ID", name: "Indonesia" },
  { code: "PH", name: "Philippines" },
  { code: "ES", name: "Spain" },
  { code: "IT", name: "Italy" },
  { code: "TR", name: "Turkey" },
  { code: "AR", name: "Argentina" },
  { code: "EG", name: "Egypt" },
  { code: "NL", name: "Netherlands" },
  { code: "SE", name: "Sweden" },
  { code: "NO", name: "Norway" },
  { code: "DK", name: "Denmark" },
  { code: "FI", name: "Finland" },
  { code: "PL", name: "Poland" },
  { code: "PT", name: "Portugal" },
  { code: "IE", name: "Ireland" },
  { code: "CH", name: "Switzerland" },
  { code: "AT", name: "Austria" },
  { code: "BE", name: "Belgium" },
  { code: "GR", name: "Greece" },
  { code: "CZ", name: "Czechia" },
  { code: "HU", name: "Hungary" },
  { code: "RO", name: "Romania" },
  { code: "UA", name: "Ukraine" },
  { code: "RU", name: "Russia" },
  { code: "CN", name: "China" },
  { code: "TW", name: "Taiwan" },
  { code: "HK", name: "Hong Kong" },
  { code: "TH", name: "Thailand" },
  { code: "VN", name: "Vietnam" },
  { code: "MY", name: "Malaysia" },
  { code: "SG", name: "Singapore" },
  { code: "PK", name: "Pakistan" },
  { code: "BD", name: "Bangladesh" },
  { code: "NZ", name: "New Zealand" },
  { code: "CL", name: "Chile" },
  { code: "CO", name: "Colombia" },
  { code: "PE", name: "Peru" },
  { code: "KE", name: "Kenya" },
  { code: "GH", name: "Ghana" },
  { code: "MA", name: "Morocco" },
  { code: "SA", name: "Saudi Arabia" },
  { code: "AE", name: "United Arab Emirates" },
  { code: "IL", name: "Israel" },
  { code: "IS", name: "Iceland" },
  { code: "HR", name: "Croatia" },
  { code: "RS", name: "Serbia" },
  { code: "BG", name: "Bulgaria" },
  { code: "SK", name: "Slovakia" },
  { code: "SI", name: "Slovenia" },
  { code: "LT", name: "Lithuania" },
  { code: "LV", name: "Latvia" },
  { code: "EE", name: "Estonia" },
  { code: "GE", name: "Georgia" },
  { code: "KZ", name: "Kazakhstan" },
  { code: "UZ", name: "Uzbekistan" },
  { code: "QA", name: "Qatar" },
  { code: "KW", name: "Kuwait" },
  { code: "JO", name: "Jordan" },
  { code: "LB", name: "Lebanon" },
  { code: "IR", name: "Iran" },
  { code: "IQ", name: "Iraq" },
  { code: "NP", name: "Nepal" },
  { code: "LK", name: "Sri Lanka" },
  { code: "MM", name: "Myanmar" },
  { code: "KH", name: "Cambodia" },
  { code: "LA", name: "Laos" },
  { code: "MN", name: "Mongolia" },
  { code: "ET", name: "Ethiopia" },
  { code: "TZ", name: "Tanzania" },
  { code: "UG", name: "Uganda" },
  { code: "SN", name: "Senegal" },
  { code: "TN", name: "Tunisia" },
  { code: "DZ", name: "Algeria" },
  { code: "CU", name: "Cuba" },
  { code: "DO", name: "Dominican Republic" },
  { code: "CR", name: "Costa Rica" },
  { code: "PA", name: "Panama" },
  { code: "GT", name: "Guatemala" },
  { code: "UY", name: "Uruguay" },
  { code: "EC", name: "Ecuador" },
  { code: "VE", name: "Venezuela" },
  { code: "JM", name: "Jamaica" },
  { code: "PR", name: "Puerto Rico" },
];

const NAMES = new Map(COUNTRIES.map((c) => [c.code, c.name]));

const LANGUAGE_FALLBACK: Record<string, string> = {
  en: "US",
  ja: "JP",
  pt: "BR",
  ko: "KR",
  zh: "CN",
  de: "DE",
  fr: "FR",
  es: "MX",
  it: "IT",
  nl: "NL",
  pl: "PL",
  tr: "TR",
  vi: "VN",
  th: "TH",
  id: "ID",
  hi: "IN",
  ar: "EG",
  sv: "SE",
  ru: "RU",
  uk: "UA",
  el: "GR",
  he: "IL",
  fa: "IR",
  bn: "BD",
  ta: "IN",
  ms: "MY",
  fil: "PH",
  tl: "PH",
};

export function flagEmoji(code: string): string {
  const c = code.toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) return "🏳️";
  return String.fromCodePoint(...[...c].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}

export function countryName(code: string): string {
  return NAMES.get(code.toUpperCase()) ?? code.toUpperCase();
}

export function isKnownCountry(code: string): boolean {
  return NAMES.has(code.toUpperCase());
}

/** Accept any flag-capable alpha-2, mapping UK to GB and rejecting CDN sentinels. */
export function normalizeCountry(value: string | undefined | null): string | null {
  if (!value) return null;
  let code = value.split(",")[0]?.trim().toUpperCase() ?? "";
  if (code === "UK") code = "GB";
  if (!/^[A-Z]{2}$/.test(code)) return null;
  if (code === "XX" || code === "T1" || code === "A1" || code === "A2") return null;
  return code;
}

export function countryFromAcceptLanguage(header: string | undefined | null): string | null {
  if (!header) return null;
  const tags = header
    .split(",")
    .map((part) => part.split(";")[0]?.trim())
    .filter(Boolean) as string[];
  for (const tag of tags) {
    const [lang, region] = tag.split("-");
    const fromRegion = normalizeCountry(region);
    if (fromRegion) return fromRegion;
    const fallback = lang ? LANGUAGE_FALLBACK[lang.toLowerCase()] : undefined;
    if (fallback) return fallback;
  }
  return null;
}

const COUNTRY_CODES = COUNTRIES.map((country) => country.code);

export function randomCountry(rand: () => number, avoid?: string): string {
  const skip = avoid?.toUpperCase();
  const pool = skip ? COUNTRY_CODES.filter((code) => code !== skip) : COUNTRY_CODES;
  return pool[Math.floor(rand() * pool.length)] ?? "US";
}
