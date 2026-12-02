import type { IncomingMessage, ServerResponse } from 'node:http';

import { HttpFehler } from './http-fehler.ts';
import { HTTP_STATUS, type HttpStatus } from './http-status.ts';

export type Methode = 'GET' | 'POST' | 'PUT';

export type Rolle = 'mitarbeiter' | 'admin';

export interface AngemeldetesProfil {
  id: string;
  anzeigename: string;
  rolle: Rolle;
  benutzername: string;
}

export interface Anfrage {
  req: IncomingMessage;
  res: ServerResponse;
  pfad: string;
  pfadParameter: Record<string, string>;
  suchParameter: URLSearchParams;
  cookies: Record<string, string>;
  koerper: unknown;
  profil?: AngemeldetesProfil;
  sitzungTokenHash?: string;
  ip: string;
}

export interface Antwort {
  status?: HttpStatus;
  daten?: unknown;
  header?: Record<string, string | string[]>;
}

export type Handler = (anfrage: Anfrage) => Promise<Antwort>;

export interface RoutenOptionen {
  isOeffentlich?: boolean;
  maxBytes?: number;
}

export interface Route {
  methode: Methode;
  muster: RegExp;
  parameterNamen: string[];
  handler: Handler;
  optionen: RoutenOptionen;
}

interface Treffer {
  route: Route;
  pfadParameter: Record<string, string>;
}

const PFAD_PARAMETER = /:([a-zA-Z]+)/g;
const ERLAUBTER_PARAMETERWERT = '([A-Za-z0-9_-]{1,64})';

export class Router {
  private readonly routen: Route[] = [];

  get(pfad: string, handler: Handler, optionen: RoutenOptionen = {}): void {
    this.registriere('GET', pfad, handler, optionen);
  }

  post(pfad: string, handler: Handler, optionen: RoutenOptionen = {}): void {
    this.registriere('POST', pfad, handler, optionen);
  }

  put(pfad: string, handler: Handler, optionen: RoutenOptionen = {}): void {
    this.registriere('PUT', pfad, handler, optionen);
  }

  finde(methode: string, pfad: string): Treffer {
    const passendeRouten = this.routen.filter((route) => route.muster.test(pfad));
    const route = passendeRouten.find((kandidat) => kandidat.methode === methode);
    if (route) return { route, pfadParameter: leseParameter(route, pfad) };
    if (passendeRouten.length > 0) {
      throw new HttpFehler(HTTP_STATUS.methodeNichtErlaubt, 'METHODE', 'Methode nicht erlaubt.');
    }
    throw new HttpFehler(HTTP_STATUS.nichtGefunden, 'NICHT_GEFUNDEN', 'Unbekannte Adresse.');
  }

  private registriere(methode: Methode, pfad: string, handler: Handler, optionen: RoutenOptionen): void {
    const parameterNamen = [...pfad.matchAll(PFAD_PARAMETER)].map((treffer) => treffer[1] ?? '');
    const muster = new RegExp(`^${pfad.replace(PFAD_PARAMETER, ERLAUBTER_PARAMETERWERT)}$`);
    this.routen.push({ methode, muster, parameterNamen, handler, optionen });
  }
}

function leseParameter(route: Route, pfad: string): Record<string, string> {
  const werte = route.muster.exec(pfad)?.slice(1) ?? [];
  return Object.fromEntries(route.parameterNamen.map((name, index) => [name, decodeURIComponent(werte[index] ?? '')]));
}
