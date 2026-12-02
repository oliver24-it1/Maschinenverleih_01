import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projektWurzel = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function positiveZahlAusUmgebung(name: string, standardwert: number): number {
  const wert = process.env[name];
  if (wert === undefined || wert === '') return standardwert;
  const zahl = Number(wert);
  if (!Number.isFinite(zahl) || zahl <= 0) throw new Error(`Umgebungsvariable ${name} ist keine positive Zahl.`);
  return zahl;
}

export const konfiguration = {
  host: process.env['HOST'] ?? '127.0.0.1',
  port: positiveZahlAusUmgebung('PORT', 3000),
  datenverzeichnis: path.resolve(process.env['DATENVERZEICHNIS'] ?? path.join(projektWurzel, 'daten', 'pgdata')),
  sqlVerzeichnis: path.join(projektWurzel, 'db'),
  sitzungInaktivMinuten: positiveZahlAusUmgebung('SITZUNG_INAKTIV_MINUTEN', 30),
  sitzungMaxStunden: positiveZahlAusUmgebung('SITZUNG_MAX_STUNDEN', 8),
  isCookieSecure: process.env['COOKIE_SECURE'] === 'true',
  isHinterProxy: process.env['HINTER_PROXY'] === 'true',
  anmeldungMaxFehlversuche: 5,
  anmeldungSperreMinuten: 15,
};

export type Konfiguration = typeof konfiguration;
