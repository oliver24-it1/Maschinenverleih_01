import { HTTP_STATUS, type HttpStatus } from './http-status.ts';

export interface Feldfehler {
  feld: string;
  meldung: string;
}

export class HttpFehler extends Error {
  readonly status: HttpStatus;
  readonly code: string;
  readonly feldfehler: Feldfehler[];
  readonly zusatzdaten: Record<string, unknown> | undefined;

  constructor(
    status: HttpStatus,
    code: string,
    meldung: string,
    feldfehler: Feldfehler[] = [],
    zusatzdaten?: Record<string, unknown>,
  ) {
    super(meldung);
    this.status = status;
    this.code = code;
    this.feldfehler = feldfehler;
    this.zusatzdaten = zusatzdaten;
  }

  static ungueltig(feldfehler: Feldfehler[], meldung = 'Bitte die markierten Felder prüfen.'): HttpFehler {
    return new HttpFehler(HTTP_STATUS.nichtVerarbeitbar, 'VALIDIERUNG', meldung, feldfehler);
  }

  static nichtGefunden(bezeichnung = 'Datensatz'): HttpFehler {
    return new HttpFehler(HTTP_STATUS.nichtGefunden, 'NICHT_GEFUNDEN', `${bezeichnung} wurde nicht gefunden.`);
  }

  static konflikt(code: string, meldung: string, zusatzdaten?: Record<string, unknown>): HttpFehler {
    return new HttpFehler(HTTP_STATUS.konflikt, code, meldung, [], zusatzdaten);
  }

  static nichtAngemeldet(): HttpFehler {
    return new HttpFehler(HTTP_STATUS.nichtAngemeldet, 'NICHT_ANGEMELDET', 'Bitte melden Sie sich an.');
  }

  static verboten(meldung = 'Für diese Aktion fehlt die Berechtigung.'): HttpFehler {
    return new HttpFehler(HTTP_STATUS.verboten, 'VERBOTEN', meldung);
  }
}
