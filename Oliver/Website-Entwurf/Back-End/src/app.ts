import type { IncomingMessage, ServerResponse } from 'node:http';

import { AnmeldeDienst } from './auth/anmelde-dienst.ts';
import type { Konfiguration } from './config.ts';
import type { Datenbank } from './db/datenbank.ts';
import {
  clientIp,
  headerWert,
  isGleicherUrsprung,
  liesCookies,
  liesJson,
  sendeJson,
  setzeSicherheitsHeader,
  STANDARD_MAX_BYTES,
} from './http/anfrage-werkzeuge.ts';
import { HttpFehler } from './http/http-fehler.ts';
import { HTTP_STATUS } from './http/http-status.ts';
import type { Anfrage, Route, Router } from './http/router.ts';
import { erzeugeRouter, SITZUNG_COOKIE } from './routen/index.ts';

export type AppEinstellungen = Omit<Konfiguration, 'host' | 'port' | 'datenverzeichnis' | 'sqlVerzeichnis'> & {
  isFehlerProtokollAktiv?: boolean;
};

const POSTGRES_FEHLER = {
  eindeutigkeitVerletzt: '23505',
  pruefungVerletzt: '23514',
  pflichtfeldFehlt: '23502',
  textZuLang: '22001',
} as const;
const REGELVERLETZUNGEN: readonly string[] = [
  POSTGRES_FEHLER.pruefungVerletzt, POSTGRES_FEHLER.pflichtfeldFehlt, POSTGRES_FEHLER.textZuLang,
];
const CSRF_HEADER = 'x-xsrf-token';
const METHODEN_MIT_KOERPER = ['POST', 'PUT'];

function hatKoerper(methode: string): boolean {
  return METHODEN_MIT_KOERPER.includes(methode);
}

function datenbankFehlercode(fehler: unknown): string | undefined {
  if (typeof fehler !== 'object' || fehler === null || !('code' in fehler)) return undefined;
  return typeof fehler.code === 'string' ? fehler.code : undefined;
}

export class App {
  readonly anmeldeDienst: AnmeldeDienst;
  private readonly router: Router;
  private readonly einstellungen: AppEinstellungen;

  constructor(datenbank: Datenbank, einstellungen: AppEinstellungen) {
    this.einstellungen = einstellungen;
    this.anmeldeDienst = new AnmeldeDienst(datenbank, {
      sitzungInaktivMinuten: einstellungen.sitzungInaktivMinuten,
      sitzungMaxStunden: einstellungen.sitzungMaxStunden,
      maxFehlversuche: einstellungen.anmeldungMaxFehlversuche,
      sperreMinuten: einstellungen.anmeldungSperreMinuten,
    });
    this.router = erzeugeRouter(datenbank, this.anmeldeDienst, einstellungen.isCookieSecure);
  }

  readonly verarbeite = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    setzeSicherheitsHeader(res);
    try {
      const { route, anfrage } = this.erstelleAnfrage(req, res);
      await this.pruefeZugriff(route, anfrage);
      if (hatKoerper(req.method ?? '')) anfrage.koerper = await liesJson(req, route.optionen.maxBytes ?? STANDARD_MAX_BYTES);
      const antwort = await route.handler(anfrage);
      Object.entries(antwort.header ?? {}).forEach(([name, wert]) => res.setHeader(name, wert));
      sendeJson(res, antwort.status ?? HTTP_STATUS.ok, antwort.daten);
    } catch (fehler) {
      this.sendeFehler(res, fehler);
    }
  };

  private erstelleAnfrage(req: IncomingMessage, res: ServerResponse): { route: Route; anfrage: Anfrage } {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const { route, pfadParameter } = this.router.finde(req.method ?? 'GET', url.pathname);
    const anfrage: Anfrage = {
      req,
      res,
      pfad: url.pathname,
      pfadParameter,
      suchParameter: url.searchParams,
      cookies: liesCookies(req),
      koerper: undefined,
      ip: clientIp(req, this.einstellungen.isHinterProxy),
    };
    return { route, anfrage };
  }

  private async pruefeZugriff(route: Route, anfrage: Anfrage): Promise<void> {
    const isLesend = anfrage.req.method === 'GET';
    if (route.optionen.isOeffentlich) {
      if (!isLesend && !isGleicherUrsprung(anfrage.req)) throw HttpFehler.verboten('Anfrage von fremder Herkunft abgelehnt.');
      return;
    }
    const sitzung = await this.anmeldeDienst.pruefeSitzung(anfrage.cookies[SITZUNG_COOKIE]);
    if (!sitzung) throw HttpFehler.nichtAngemeldet();
    const isCsrfGueltig = AnmeldeDienst.isCsrfTokenGueltig(sitzung.csrfToken, headerWert(anfrage.req, CSRF_HEADER));
    if (!isLesend && !isCsrfGueltig) throw HttpFehler.verboten('Sicherheitsprüfung fehlgeschlagen (CSRF). Bitte Seite neu laden.');
    anfrage.profil = sitzung.profil;
    anfrage.sitzungTokenHash = sitzung.tokenHash;
  }

  // Datenbankfehler werden verständlich gemeldet, aber nie mit internen Details.
  private sendeFehler(res: ServerResponse, fehler: unknown): void {
    if (res.headersSent) {
      res.end();
      return;
    }
    if (fehler instanceof HttpFehler) {
      const { status, code, message, feldfehler, zusatzdaten } = fehler;
      sendeJson(res, status, { code, meldung: message, feldfehler, ...zusatzdaten });
      return;
    }
    const fehlercode = datenbankFehlercode(fehler);
    if (fehlercode === POSTGRES_FEHLER.eindeutigkeitVerletzt) {
      sendeJson(res, HTTP_STATUS.konflikt, { code: 'DOPPELT', meldung: 'Ein Eintrag mit diesen Daten existiert bereits.', feldfehler: [] });
      return;
    }
    if (fehlercode && REGELVERLETZUNGEN.includes(fehlercode)) {
      sendeJson(res, HTTP_STATUS.nichtVerarbeitbar, { code: 'VALIDIERUNG', meldung: 'Die Daten verletzen eine Regel des Datenmodells.', feldfehler: [] });
      return;
    }
    if (this.einstellungen.isFehlerProtokollAktiv !== false) console.error(new Date().toISOString(), 'Unerwarteter Fehler:', fehler);
    sendeJson(res, HTTP_STATUS.internerFehler, { code: 'INTERN', meldung: 'Interner Fehler. Bitte erneut versuchen.', feldfehler: [] });
  }
}
