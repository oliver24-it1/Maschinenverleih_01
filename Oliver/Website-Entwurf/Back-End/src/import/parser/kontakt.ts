import { saeubere } from './text.ts';

export const TELEFONARTEN = ['festnetz', 'mobil', 'fax', 'privat'] as const;
export type TelefonArt = (typeof TELEFONARTEN)[number];

export interface Telefonnummer {
  telefon: string;
  art: TelefonArt;
  original: string;
}

export interface GeleseneTelefonnummern {
  nummern: Telefonnummer[];
  unklar: string[];
}

export interface GeleseneEmails {
  gueltig: string[];
  ungueltig: string[];
}

interface TelefonTeil {
  text: string;
  bezeichnung: string;
}

export const EMAIL_MUSTER = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"\d]{2,}$/u;
export const EMAIL_MAX_LAENGE = 254;
const DEUTSCHE_LAENDERVORWAHL = '+49';
const MIN_ZIFFERN_TELEFON = 8;
const MAX_ZIFFERN_TELEFON = 15;
const MOBILFUNK_VORWAHL = /^\+491[5-7]/;
const TELEFON_TRENNER = /\s*(?:\n|;|,|\bund\b|\s\/\s)\s*/i;
const TELEFON_BEZEICHNUNG = /^(tel\.?|telefon|mobil|handy|fax|privat)\s*:?\s*/i;
const EMAIL_TRENNER = /[\s,;/]+/;

const ART_NACH_BEZEICHNUNG: Record<string, TelefonArt> = {
  fax: 'fax',
  privat: 'privat',
  mobil: 'mobil',
  handy: 'mobil',
};

function internationaleSchreibweise(ziffern: string): string | null {
  if (ziffern.startsWith('+')) return `+${ziffern.slice(1).replace(/\+/g, '')}`;
  if (ziffern.startsWith('00')) return `+${ziffern.slice(2)}`;
  if (ziffern.startsWith('0')) return `${DEUTSCHE_LAENDERVORWAHL}${ziffern.slice(1)}`;
  return null;
}

export function normalisiereTelefon(text: string): string | null {
  const nummer = internationaleSchreibweise(text.trim().replace(/[^\d+]/g, ''));
  if (!nummer) return null;
  const anzahlZiffern = nummer.length - 1;
  return anzahlZiffern >= MIN_ZIFFERN_TELEFON && anzahlZiffern <= MAX_ZIFFERN_TELEFON ? nummer : null;
}

function bestimmeTelefonArt(bezeichnung: string, nummer: string): TelefonArt {
  return ART_NACH_BEZEICHNUNG[bezeichnung] ?? (MOBILFUNK_VORWAHL.test(nummer) ? 'mobil' : 'festnetz');
}

function isFortsetzung(teil: TelefonTeil, vorherigerTeil: TelefonTeil | undefined): boolean {
  return !teil.bezeichnung && vorherigerTeil !== undefined && /^[1-9]/.test(teil.text);
}

function zerlegeInTeile(text: string): TelefonTeil[] {
  const teile: TelefonTeil[] = [];
  for (const stueck of text.split(TELEFON_TRENNER).filter(Boolean)) {
    const bezeichnungTreffer = TELEFON_BEZEICHNUNG.exec(stueck);
    const teil = {
      bezeichnung: bezeichnungTreffer?.[1]?.toLowerCase().replace('.', '') ?? '',
      text: stueck.slice(bezeichnungTreffer?.[0].length ?? 0).trim(),
    };
    const vorherigerTeil = teile.at(-1);
    // „02574 / 35 93 99“: Ein Teil ohne führende 0 setzt die vorherige Nummer fort.
    if (vorherigerTeil && isFortsetzung(teil, vorherigerTeil)) vorherigerTeil.text += `/${teil.text}`;
    else teile.push(teil);
  }
  return teile;
}

export function zerlegeTelefonnummern(zelle: string): GeleseneTelefonnummern {
  const ergebnis: GeleseneTelefonnummern = { nummern: [], unklar: [] };
  for (const teil of zerlegeInTeile(saeubere(zelle))) {
    const nummer = normalisiereTelefon(teil.text);
    if (!nummer) {
      if (teil.text) ergebnis.unklar.push(teil.text);
      continue;
    }
    if (ergebnis.nummern.some((vorhandene) => vorhandene.telefon === nummer)) continue;
    ergebnis.nummern.push({ telefon: nummer, art: bestimmeTelefonArt(teil.bezeichnung, nummer), original: teil.text });
  }
  return ergebnis;
}

export function isGueltigeEmail(email: string): boolean {
  return email.length <= EMAIL_MAX_LAENGE && EMAIL_MUSTER.test(email);
}

export function zerlegeEmails(zelle: string): GeleseneEmails {
  const ergebnis: GeleseneEmails = { gueltig: [], ungueltig: [] };
  for (const teil of saeubere(zelle).split(EMAIL_TRENNER).filter(Boolean)) {
    const email = teil.toLowerCase().replace(/^mailto:/, '');
    if (!isGueltigeEmail(email)) ergebnis.ungueltig.push(teil);
    else if (!ergebnis.gueltig.includes(email)) ergebnis.gueltig.push(email);
  }
  return ergebnis;
}

export function enthaeltUmlaut(text: string): boolean {
  return /[äöüß]/i.test(text);
}
