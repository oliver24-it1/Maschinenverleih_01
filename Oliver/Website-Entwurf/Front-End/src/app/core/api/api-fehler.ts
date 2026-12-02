import { HttpErrorResponse } from '@angular/common/http';

import { DublettenTreffer } from './api.typen';

export const FEHLERCODE = {
  netzwerk: 'NETZ',
  unbekannt: 'UNBEKANNT',
  moeglicheDublette: 'MOEGLICHE_DUBLETTE',
} as const;

const SERVER_NICHT_ERREICHBAR = 0;
const KEIN_HTTP_STATUS = -1;

export interface Feldfehler {
  feld: string;
  meldung: string;
}

export interface ApiFehler {
  status: number;
  code: string;
  meldung: string;
  feldfehler: Feldfehler[];
  zusatzdaten: Record<string, unknown>;
}

function isObjekt(wert: unknown): wert is Record<string, unknown> {
  return typeof wert === 'object' && wert !== null && !Array.isArray(wert);
}

function isFeldfehler(wert: unknown): wert is Feldfehler {
  return isObjekt(wert) && typeof wert['feld'] === 'string' && typeof wert['meldung'] === 'string';
}

function isDublettenTreffer(wert: unknown): wert is DublettenTreffer {
  return (
    isObjekt(wert) &&
    ['id', 'kundennummer', 'name', 'grund'].every((feld) => typeof wert[feld] === 'string')
  );
}

function textOder(wert: unknown, ersatz: string): string {
  return typeof wert === 'string' ? wert : ersatz;
}

function fehlerOhneAntwort(status: number, code: string, meldung: string): ApiFehler {
  return { status, code, meldung, feldfehler: [], zusatzdaten: {} };
}

export function leseApiFehler(fehler: unknown): ApiFehler {
  if (!(fehler instanceof HttpErrorResponse)) {
    return fehlerOhneAntwort(KEIN_HTTP_STATUS, FEHLERCODE.unbekannt, 'Unerwarteter Fehler.');
  }
  if (fehler.status === SERVER_NICHT_ERREICHBAR) {
    return fehlerOhneAntwort(
      SERVER_NICHT_ERREICHBAR,
      FEHLERCODE.netzwerk,
      'Der Server ist nicht erreichbar. Läuft das Back-End?',
    );
  }
  const antwort = isObjekt(fehler.error) ? fehler.error : {};
  const feldfehler = antwort['feldfehler'];
  return {
    status: fehler.status,
    code: textOder(antwort['code'], FEHLERCODE.unbekannt),
    meldung: textOder(antwort['meldung'], `Fehler ${fehler.status}`),
    feldfehler: Array.isArray(feldfehler) ? feldfehler.filter(isFeldfehler) : [],
    zusatzdaten: antwort,
  };
}

export function leseDublettenTreffer(fehler: ApiFehler): DublettenTreffer[] {
  const treffer = fehler.zusatzdaten['treffer'];
  return Array.isArray(treffer) ? treffer.filter(isDublettenTreffer) : [];
}
