import type { IncomingMessage, ServerResponse } from 'node:http';

import { HttpFehler } from './http-fehler.ts';
import { HTTP_STATUS, type HttpStatus } from './http-status.ts';

const KILOBYTE = 1024;
const MEGABYTE = KILOBYTE * KILOBYTE;
export const STANDARD_MAX_BYTES = 64 * KILOBYTE;

const JSON_CONTENT_TYPE = /^application\/json\b/i;
const COOKIE_NAME = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_COOKIE_LAENGE = 512;

export async function liesJson(req: IncomingMessage, maxBytes: number): Promise<unknown> {
  pruefeContentType(req);
  if (Number(req.headers['content-length'] ?? 0) > maxBytes) throw zuGrossFehler(maxBytes);
  const inhalt = await liesInhalt(req, maxBytes);
  if (inhalt.length === 0) return {};
  return parseJson(inhalt);
}

function pruefeContentType(req: IncomingMessage): void {
  if (JSON_CONTENT_TYPE.test(req.headers['content-type'] ?? '')) return;
  throw new HttpFehler(HTTP_STATUS.falschesFormat, 'FORMAT', 'Erwartet wird JSON (Content-Type: application/json).');
}

async function liesInhalt(req: IncomingMessage, maxBytes: number): Promise<Buffer> {
  const teile: Buffer[] = [];
  let gelesenBytes = 0;
  for await (const teil of req) {
    const puffer = teil as Buffer;
    gelesenBytes += puffer.length;
    if (gelesenBytes > maxBytes) {
      req.destroy();
      throw zuGrossFehler(maxBytes);
    }
    teile.push(puffer);
  }
  return Buffer.concat(teile);
}

function parseJson(inhalt: Buffer): unknown {
  try {
    return JSON.parse(inhalt.toString('utf8'));
  } catch {
    throw new HttpFehler(HTTP_STATUS.ungueltigeAnfrage, 'FORMAT', 'Die Anfrage enthält kein gültiges JSON.');
  }
}

function zuGrossFehler(maxBytes: number): HttpFehler {
  const megabyte = (maxBytes / MEGABYTE).toFixed(1).replace('.', ',');
  return new HttpFehler(HTTP_STATUS.zuGross, 'ZU_GROSS', `Die Anfrage ist zu groß (max. ${megabyte} MB).`);
}

export function liesCookies(req: IncomingMessage): Record<string, string> {
  const paare = (req.headers.cookie ?? '').split(';').map(zerlegeCookie);
  return Object.fromEntries(paare.filter((paar): paar is [string, string] => paar !== null));
}

function zerlegeCookie(eintrag: string): [string, string] | null {
  const trennIndex = eintrag.indexOf('=');
  if (trennIndex < 1) return null;
  const name = eintrag.slice(0, trennIndex).trim();
  const wert = eintrag.slice(trennIndex + 1).trim();
  const isGueltig = COOKIE_NAME.test(name) && wert.length <= MAX_COOKIE_LAENGE;
  return isGueltig ? [name, wert] : null;
}

export interface CookieOptionen {
  isHttpOnly: boolean;
  isSecure: boolean;
  maxAgeSekunden?: number;
}

export function baueCookie(name: string, wert: string, optionen: CookieOptionen): string {
  const teile = [`${name}=${wert}`, 'Path=/', 'SameSite=Strict'];
  if (optionen.isHttpOnly) teile.push('HttpOnly');
  if (optionen.isSecure) teile.push('Secure');
  if (optionen.maxAgeSekunden !== undefined) teile.push(`Max-Age=${optionen.maxAgeSekunden}`);
  return teile.join('; ');
}

const SICHERHEITS_HEADER: Record<string, string> = {
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cache-Control': 'no-store',
};

export function setzeSicherheitsHeader(res: ServerResponse): void {
  Object.entries(SICHERHEITS_HEADER).forEach(([name, wert]) => res.setHeader(name, wert));
  res.removeHeader('X-Powered-By');
}

export function sendeJson(res: ServerResponse, status: HttpStatus, daten: unknown): void {
  const text = daten === undefined ? '' : JSON.stringify(daten);
  res.statusCode = status;
  if (text) res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(text);
}

export function headerWert(req: IncomingMessage, name: string): string | undefined {
  const wert = req.headers[name];
  return Array.isArray(wert) ? wert[0] : wert;
}

export function clientIp(req: IncomingMessage, isHinterProxy: boolean): string {
  const weitergeleiteteIp = isHinterProxy ? headerWert(req, 'x-forwarded-for')?.split(',')[0]?.trim() : undefined;
  return weitergeleiteteIp || req.socket.remoteAddress || 'unbekannt';
}

export function isGleicherUrsprung(req: IncomingMessage): boolean {
  const origin = headerWert(req, 'origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}
