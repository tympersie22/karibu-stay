import type { Locale } from "./domain";

const sw: Record<string, string> = {
  "Garden double": "Chumba cha watu wawili, bustanini",
  "Courtyard king": "Chumba cha kitanda kikubwa, uani",
  "Ocean suite": "Chumba cha kifahari, baharini",
  "Terrace double": "Chumba cha watu wawili, chenye baraza",
  "Garden cottage": "Nyumba ndogo ya bustanini",
  Direct: "Moja kwa moja",
  "Walk-in": "Bila nafasi ya awali",
  Mainland: "Tanzania Bara",
};

/** Hotel-defined names and partner brands keep their original spelling. */
export function hotelLabel(value: string, locale: Locale) {
  return locale === "sw" ? (sw[value] ?? value) : value;
}

export function dateLabel(value: string, locale: Locale, short = false) {
  return new Intl.DateTimeFormat(locale === "sw" ? "sw-TZ" : "en-TZ", {
    day: "numeric",
    month: "short",
    ...(short ? {} : { year: "numeric" }),
    timeZone: "Africa/Dar_es_Salaam",
  }).format(new Date(`${value}T12:00:00Z`));
}
