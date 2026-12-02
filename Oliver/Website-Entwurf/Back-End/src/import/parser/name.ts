import { einzeilig, vergleichsSchluessel } from './text.ts';

export type Anrede = 'Herr' | 'Frau';

export interface Personenname {
  vorname: string | null;
  nachname: string | null;
}

export interface Namensbestandteile extends Personenname {
  firmenname: string | null;
}

export interface GelesenerName extends Namensbestandteile {
  anrede: Anrede | null;
  korrekturen: string[];
  hinweise: string[];
}

interface Ansprechpartner extends Personenname {
  anrede: Anrede | null;
}

interface Rechtsform {
  muster: RegExp;
  schreibweise: string;
}

const RECHTSFORMEN: Rechtsform[] = [
  { muster: /\bG\.?m\.?b\.?H\.?\s*&\s*Co\.?\s*KG\b/i, schreibweise: 'GmbH & Co. KG' },
  { muster: /\bG\.?m\.?b\.?H\b\.?/i, schreibweise: 'GmbH' },
  { muster: /\bUG\b(?:\s*\(haftungsbeschränkt\))?/i, schreibweise: 'UG' },
  { muster: /\bGbR\b/i, schreibweise: 'GbR' },
  { muster: /\bOHG\b/i, schreibweise: 'OHG' },
  { muster: /\bKG\b/i, schreibweise: 'KG' },
  { muster: /\be\.\s?K\.?(?=\s|$|[,)/])|\beK\b/i, schreibweise: 'e.K.' },
  { muster: /\bAG\b/, schreibweise: 'AG' },
];

const ANREDE = /^(herr|hr\.?|frau|fr\.?)\s+/i;
const ANSPRECHPARTNER_PRAEFIX = /^(ansprechpartner(in)?\s*:\s*|z\.\s?hd\.?\s*(von\s+)?)/i;
const KLAMMERINHALT = /\(([^)]*)\)/g;
const NAMENSTEIL_TRENNER = /\s+-\s+(?=z\.\s?hd)|\s+\/\s+|,\s+(?!&)/i;
const LEERER_ANSPRECHPARTNER: Ansprechpartner = { anrede: null, vorname: null, nachname: null };

export function hasRechtsform(text: string): boolean {
  return RECHTSFORMEN.some((rechtsform) => rechtsform.muster.test(text));
}

export function vereinheitlicheRechtsform(firma: string): string {
  const rechtsform = RECHTSFORMEN.find((kandidat) => kandidat.muster.test(firma));
  if (!rechtsform) return firma;
  return firma.replace(rechtsform.muster, rechtsform.schreibweise).replace(/\s+/g, ' ').trim();
}

export function firmenKern(firma: string): string {
  const ohneRechtsform = RECHTSFORMEN.reduce((text, rechtsform) => text.replace(rechtsform.muster, ' '), firma);
  return vergleichsSchluessel(ohneRechtsform);
}

function leseAnsprechpartner(text: string): Ansprechpartner {
  let rest = text.trim().replace(ANSPRECHPARTNER_PRAEFIX, '').trim();
  const anredeTreffer = ANREDE.exec(rest);
  const anrede: Anrede | null = anredeTreffer ? (/^f/i.test(anredeTreffer[1] ?? '') ? 'Frau' : 'Herr') : null;
  if (anredeTreffer) rest = rest.slice(anredeTreffer[0].length).trim();
  const woerter = rest.split(/\s+/).filter(Boolean);
  const nachname = woerter.pop() ?? null;
  return { anrede, vorname: woerter.join(' ') || null, nachname };
}

function zerlegePrivatkunde(text: string): GelesenerName {
  const person = leseAnsprechpartner(text);
  const hinweise: string[] = [];
  if (hasRechtsform(text)) hinweise.push('Name enthält eine Rechtsform, Kundentyp ist aber „privat“.');
  if (!person.vorname) hinweise.push('Nur ein Name angegeben – als Nachname übernommen.');
  return { firmenname: null, ...person, korrekturen: [], hinweise };
}

function zerlegeInNamensteile(text: string): string[] {
  const klammerTeile: string[] = [];
  const ohneKlammern = text.replace(KLAMMERINHALT, (_, inhalt: string) => {
    klammerTeile.push(inhalt);
    return ' ';
  });
  const teile = ohneKlammern.split(NAMENSTEIL_TRENNER).map((teil) => teil.trim()).filter(Boolean);
  return [...klammerTeile, ...teile];
}

function zerlegeFirmenkunde(text: string): GelesenerName {
  const teile = zerlegeInNamensteile(text);
  const hinweise: string[] = [];
  const firmenIndex = teile.findIndex(hasRechtsform);
  if (firmenIndex < 0) hinweise.push('Keine Rechtsform erkannt – gesamter erster Teil als Firmenname übernommen.');
  const index = Math.max(firmenIndex, 0);
  const firmenname = (teile[index] ?? text).replace(/\s+/g, ' ').trim();
  const ansprechpartnerText = teile.filter((_, position) => position !== index).join(' ').trim();

  const vereinheitlicht = vereinheitlicheRechtsform(firmenname);
  const korrekturen = vereinheitlicht === firmenname ? [] : [`Rechtsform „${firmenname}“ → „${vereinheitlicht}“`];
  const ansprechpartner = ansprechpartnerText ? leseAnsprechpartner(ansprechpartnerText) : LEERER_ANSPRECHPARTNER;
  return { firmenname: vereinheitlicht, ...ansprechpartner, korrekturen, hinweise };
}

export function zerlegeKundenname(zelle: string, kundentyp: 'privat' | 'unternehmen'): GelesenerName {
  const text = einzeilig(zelle);
  return kundentyp === 'privat' ? zerlegePrivatkunde(text) : zerlegeFirmenkunde(text);
}

export function namensSchluessel(name: Namensbestandteile): string {
  if (name.firmenname) return firmenKern(name.firmenname);
  return vergleichsSchluessel(`${name.vorname ?? ''}${name.nachname ?? ''}`);
}

export function vollerName(person: Personenname): string {
  return [person.vorname, person.nachname].filter(Boolean).join(' ');
}
