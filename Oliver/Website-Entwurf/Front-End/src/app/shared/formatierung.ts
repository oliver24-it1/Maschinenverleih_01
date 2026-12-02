export const LEERER_WERT = '–';
const LOCALE = 'de-DE';
const ISO_DATUM_LAENGE = 10;

export function heuteIso(): string {
  return new Date().toISOString().slice(0, ISO_DATUM_LAENGE);
}

export function formatiereDatum(iso: string | null | undefined): string {
  if (!iso) return LEERER_WERT;
  const [jahr, monat, tag] = iso.slice(0, ISO_DATUM_LAENGE).split('-');
  return `${tag}.${monat}.${jahr}`;
}

export function formatiereZeitpunkt(postgresZeitpunkt: string): string {
  // PostgreSQL liefert „2026-11-27 11:08:09.504+00“, JavaScript erwartet „…T…+00:00“
  const isoZeitpunkt = postgresZeitpunkt.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00');
  const zeitpunkt = new Date(isoZeitpunkt);
  if (Number.isNaN(zeitpunkt.getTime())) return postgresZeitpunkt;
  return zeitpunkt.toLocaleString(LOCALE, { dateStyle: 'medium', timeStyle: 'short' });
}

export function formatiereZahl(zahl: number): string {
  return zahl.toLocaleString(LOCALE);
}

export function formatiereEuro(betrag: number): string {
  return betrag.toLocaleString(LOCALE, { style: 'currency', currency: 'EUR' });
}

export function isVergangen(iso: string | null): boolean {
  return !!iso && iso < heuteIso();
}
