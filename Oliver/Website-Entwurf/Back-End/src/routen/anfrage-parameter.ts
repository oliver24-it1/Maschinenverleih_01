import { DATENBANK_ID } from '../gemeinsam/pruefer.ts';
import type { Suchparameter } from '../gemeinsam/seiten.ts';
import type { Anfrage, AngemeldetesProfil } from '../http/router.ts';
import { HttpFehler } from '../http/http-fehler.ts';

const MAX_SEITE = 10_000;
const MAX_PRO_SEITE = 100;
const MAX_SUCHBEGRIFF = 100;
export const STANDARD_PRO_SEITE = 25;

function begrenzteZahl(wert: string | null, standardwert: number, maximum: number): number {
  const zahl = Number.parseInt(wert ?? '', 10) || standardwert;
  return Math.min(maximum, Math.max(1, zahl));
}

export function leseSuchparameter(anfrage: Anfrage, standardProSeite = STANDARD_PRO_SEITE): Suchparameter {
  const parameter = anfrage.suchParameter;
  return {
    seite: begrenzteZahl(parameter.get('seite'), 1, MAX_SEITE),
    proSeite: begrenzteZahl(parameter.get('proSeite'), standardProSeite, MAX_PRO_SEITE),
    suchbegriff: (parameter.get('suche') ?? '').trim().slice(0, MAX_SUCHBEGRIFF) || null,
  };
}

export function leseAuswahl<T extends string>(wert: string | null, erlaubteWerte: readonly T[]): T | null {
  return wert && (erlaubteWerte as readonly string[]).includes(wert) ? (wert as T) : null;
}

export function leseOptionaleId(wert: string | null): string | null {
  return wert && DATENBANK_ID.test(wert) ? wert : null;
}

export function angemeldetesProfil(anfrage: Anfrage): AngemeldetesProfil {
  if (!anfrage.profil) throw HttpFehler.nichtAngemeldet();
  return anfrage.profil;
}
