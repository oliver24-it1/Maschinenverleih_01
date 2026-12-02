export const ANMELDE_ROUTE = '/anmelden';
export const RUECKSPRUNG_PARAMETER = 'zurueck';
export const ABGELAUFEN_PARAMETER = 'abgelaufen';
const STANDARD_ZIEL = '/stammdaten';
const INTERNER_PFAD = /^\/(?!\/)[A-Za-z0-9/_?=&%-]*$/;

// Nur interne Pfade zulassen, sonst wäre ?zurueck=https://… ein Open Redirect.
export function sicheresZiel(ziel: string | null): string {
  const isInternerPfad = !!ziel && INTERNER_PFAD.test(ziel);
  return isInternerPfad && !ziel.startsWith(ANMELDE_ROUTE) ? ziel : STANDARD_ZIEL;
}
