import { createHash } from 'node:crypto';

import { bereinigeText } from '../gemeinsam/pruefer.ts';
import { HttpFehler } from '../http/http-fehler.ts';

export interface ImportZeile {
  zeilennummer: number;
  zellen: string[];
}

export interface ImportTabelle {
  dateiname: string;
  tabellenblatt: string;
  kopfzeile: string[];
  zeilen: ImportZeile[];
}

export const MAX_ZEILEN = 10_000;
const MAX_SPALTEN = 60;
const MAX_ZELLENLAENGE = 4_000;
const MAX_DATEINAME = 255;
const MAX_TABELLENBLATT = 100;
const MAX_UEBERSCHRIFT = 300;
const MAX_EXCEL_ZEILENNUMMER = 1_048_576;
const STEUERZEICHEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

function ungueltigeImportdaten(grund: string): HttpFehler {
  return HttpFehler.ungueltig([], `Importdaten ungültig: ${grund}`);
}

function isObjekt(wert: unknown): wert is Record<string, unknown> {
  return typeof wert === 'object' && wert !== null;
}

function leseText(wert: unknown, maxLaenge: number, name: string): string {
  if (typeof wert !== 'string') throw ungueltigeImportdaten(`${name} fehlt`);
  const text = bereinigeText(wert);
  if (text === null || text.length > maxLaenge) throw ungueltigeImportdaten(`${name} ist ungültig`);
  return text;
}

function leseKopfzeile(wert: unknown): string[] {
  const isGueltig = Array.isArray(wert) && wert.length > 0 && wert.length <= MAX_SPALTEN;
  if (!isGueltig) throw ungueltigeImportdaten('Kopfzeile fehlt oder hat zu viele Spalten');
  return wert.map((ueberschrift: unknown) => leseText(ueberschrift, MAX_UEBERSCHRIFT, 'Spaltenüberschrift'));
}

// Steuerzeichen werden entfernt statt die ganze Datei abzulehnen.
function leseZelle(zelle: unknown, zeilennummer: number): string {
  if (zelle === null || zelle === undefined) return '';
  if (typeof zelle !== 'string' || zelle.length > MAX_ZELLENLAENGE) {
    throw ungueltigeImportdaten(`Zeile ${zeilennummer}: Zelle zu lang oder kein Text`);
  }
  return zelle.replace(STEUERZEICHEN, '');
}

function leseZeile(wert: unknown, vorherigeNummer: number): ImportZeile {
  if (!isObjekt(wert)) throw ungueltigeImportdaten('Zeile ist kein Objekt');
  const { zeilennummer, zellen } = wert;
  const isNummerGueltig = typeof zeilennummer === 'number' && Number.isInteger(zeilennummer)
    && zeilennummer > vorherigeNummer && zeilennummer <= MAX_EXCEL_ZEILENNUMMER;
  if (!isNummerGueltig) throw ungueltigeImportdaten('Zeilennummern müssen aufsteigend und eindeutig sein');
  if (!Array.isArray(zellen) || zellen.length > MAX_SPALTEN) throw ungueltigeImportdaten(`Zeile ${zeilennummer}: Zellen ungültig`);
  return { zeilennummer, zellen: zellen.map((zelle: unknown) => leseZelle(zelle, zeilennummer)) };
}

function leseZeilen(wert: unknown): ImportZeile[] {
  if (!Array.isArray(wert)) throw ungueltigeImportdaten('Zeilen fehlen');
  if (wert.length === 0) throw ungueltigeImportdaten('keine Datenzeilen');
  if (wert.length > MAX_ZEILEN) throw ungueltigeImportdaten(`höchstens ${MAX_ZEILEN} Zeilen je Import`);
  const zeilen: ImportZeile[] = [];
  for (const eintrag of wert) zeilen.push(leseZeile(eintrag, zeilen.at(-1)?.zeilennummer ?? 0));
  return zeilen;
}

export function pruefeImportTabelle(eingabe: unknown): ImportTabelle {
  if (!isObjekt(eingabe)) throw ungueltigeImportdaten('kein Objekt');
  return {
    dateiname: leseText(eingabe['dateiname'], MAX_DATEINAME, 'Dateiname'),
    tabellenblatt: leseText(eingabe['tabellenblatt'], MAX_TABELLENBLATT, 'Tabellenblatt'),
    kopfzeile: leseKopfzeile(eingabe['kopfzeile']),
    zeilen: leseZeilen(eingabe['zeilen']),
  };
}

export function inhaltsHash(tabelle: ImportTabelle): string {
  return createHash('sha256').update(JSON.stringify([tabelle.kopfzeile, tabelle.zeilen])).digest('hex');
}
