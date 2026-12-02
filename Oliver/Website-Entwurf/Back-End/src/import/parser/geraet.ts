import { einzeilig } from './text.ts';

export interface GelesenesGeraet {
  inventarnummer: string | null;
  laufendeNummer: number | null;
  typ: string;
  hersteller: string | null;
  modell: string | null;
}

interface Katalogeintrag {
  muster: RegExp;
  name: string;
}

// Längere Namen zuerst, damit „Wacker Neuson“ vor „Wacker“ greift.
const HERSTELLERKATALOG: Katalogeintrag[] = [
  { muster: /\bWacker\s+Neuson\b/i, name: 'Wacker Neuson' },
  { muster: /\bAtlas\s+Copco\b/i, name: 'Atlas Copco' },
  { muster: /\bTakeuchi\b/i, name: 'Takeuchi' },
  { muster: /\bKubota\b/i, name: 'Kubota' },
  { muster: /\bYanmar\b/i, name: 'Yanmar' },
  { muster: /\bKramer\b/i, name: 'Kramer' },
  { muster: /\bAltrad\b/i, name: 'Altrad' },
  { muster: /\bAtika\b/i, name: 'Atika' },
  { muster: /\bBomag\b/i, name: 'Bomag' },
  { muster: /\bEndress\b/i, name: 'Endress' },
  { muster: /\bK(?:ä|ae)rcher\b/i, name: 'Kärcher' },
  { muster: /\bMakita\b/i, name: 'Makita' },
  { muster: /\bHilti\b/i, name: 'Hilti' },
  { muster: /\bMaster\b/, name: 'Master' },
  { muster: /\bLayher\b/i, name: 'Layher' },
  { muster: /\bStihl\b/i, name: 'Stihl' },
  { muster: /\bHusqvarna\b/i, name: 'Husqvarna' },
  { muster: /\bPutzmeister\b/i, name: 'Putzmeister' },
  { muster: /\bB(?:ö|oe)ckmann\b/i, name: 'Böckmann' },
];

const DIENSTLEISTERKATALOG: Katalogeintrag[] = [
  {
    muster: /Baumaschinen Schmitz GmbH,\s*Hr\.\s*Schmitz|Schmitz Baumaschinen\s*\(Herr Schmitz\)|Baumaschinen Schmitz GmbH|Schmitz Baumaschinen|Fa\.\s*Schmitz/i,
    name: 'Baumaschinen Schmitz GmbH',
  },
  {
    muster: /Elektro Prüfservice Lenz,\s*Fr\.\s*Lenz|Elektro Prüfservice Lenz|E-Prüfdienst Lentz|Prüfservice Lenz/i,
    name: 'Elektro Prüfservice Lenz',
  },
  {
    muster: /Motorgeräte Hoffmann,\s*Hr\.\s*Hoffmann|Fa\.\s*Hoffmann Motorgeräte|Motorgeräte Hoffmann/i,
    name: 'Motorgeräte Hoffmann',
  },
  {
    muster: /intern,\s*Kevin B\.|Werkstatt intern\s*\(K\.\s*Brandt\)|Kevin Brandt\s*\(intern\)|K\.\s*Brandt|\bintern\b/i,
    name: 'Werkstatt intern (Kevin Brandt)',
  },
  { muster: /TÜV Rheinland|\bTÜV\b/i, name: 'TÜV Rheinland' },
  { muster: /DEKRA Remscheid|\bDEKRA\b/i, name: 'DEKRA Remscheid' },
];

export const INVENTARNUMMER_IM_TEXT = /\bM-(\d{3,6})\b/;
const INVENTARNUMMER_PRAEFIX = /,?\s*Inv\.?-?\s*Nr\.?\s*:?\s*/i;
const LAUFENDE_NUMMER = /\bNr\.?\s*(\d{1,3})\b/i;
const RANDZEICHEN = /^[\s,:;–-]+|[\s,:;–-]+$/g;
const INVENTARNUMMER_STELLEN = 3;
const MONATE_PRO_JAHR = 12;

export function formatiereInventarnummer(nummer: number | string): string {
  return `M-${String(nummer).padStart(INVENTARNUMMER_STELLEN, '0')}`;
}

function anzahl(text: string, zeichen: RegExp): number {
  return (text.match(zeichen) ?? []).length;
}

function entferneOffeneKlammern(text: string): string {
  const offeneKlammern = anzahl(text, /\(/g);
  const geschlosseneKlammern = anzahl(text, /\)/g);
  if (offeneKlammern > geschlosseneKlammern) return text.replace(/\s*\(\s*$/, '').replace(/^\(\s*/, '');
  if (geschlosseneKlammern > offeneKlammern) return text.replace(/^\s*\)/, '').replace(/\)\s*$/, '');
  return text;
}

function saeubereRand(text: string): string {
  return entferneOffeneKlammern(text.replace(RANDZEICHEN, '')).replace(RANDZEICHEN, '').trim();
}

function findeHersteller(text: string): Pick<GelesenesGeraet, 'hersteller' | 'typ' | 'modell'> {
  for (const hersteller of HERSTELLERKATALOG) {
    const treffer = hersteller.muster.exec(text);
    if (!treffer) continue;
    return {
      hersteller: hersteller.name,
      typ: saeubereRand(text.slice(0, treffer.index)),
      modell: saeubereRand(text.slice(treffer.index + treffer[0].length)) || null,
    };
  }
  return { hersteller: null, typ: saeubereRand(text), modell: null };
}

export function zerlegeGeraet(zelle: string): GelesenesGeraet {
  let text = einzeilig(zelle);
  const inventarTreffer = INVENTARNUMMER_IM_TEXT.exec(text);
  if (inventarTreffer) text = text.replace(INVENTARNUMMER_PRAEFIX, ' ').replace(INVENTARNUMMER_IM_TEXT, ' ');

  const nummernTreffer = LAUFENDE_NUMMER.exec(text);
  if (nummernTreffer) text = text.replace(nummernTreffer[0], ' ');
  text = text.replace(/\s+/g, ' ').trim();

  return {
    inventarnummer: inventarTreffer ? formatiereInventarnummer(inventarTreffer[1] ?? '') : null,
    laufendeNummer: nummernTreffer ? Number(nummernTreffer[1]) : null,
    ...findeHersteller(text),
  };
}

const INTERVALL_REGELN: { muster: RegExp; monate: number }[] = [
  { muster: /halbj(ä|ae)hr|2\s*x\s*(j(ä|ae)hrl|im jahr|pro jahr)|zweimal (j(ä|ae)hrl|im jahr)/, monate: 6 },
  { muster: /viertelj(ä|ae)hr|4\s*x\s*(j(ä|ae)hrl|im jahr)/, monate: 3 },
  { muster: /zweij(ä|ae)hr|alle zwei jahre/, monate: 24 },
  { muster: /j(ä|ae)hrl|1\s*x\s*(im|pro) jahr|einmal (im|pro) jahr/, monate: 12 },
  { muster: /monatlich/, monate: 1 },
];

export function leseWartungsintervall(zelle: string): number | null {
  const text = einzeilig(zelle).toLowerCase();
  if (!text) return null;
  const monate = /alle\s+(\d{1,3})\s+monate?/.exec(text);
  if (monate) return Number(monate[1]);
  const jahre = /alle\s+(\d{1,2})\s+jahre?/.exec(text);
  if (jahre) return Number(jahre[1]) * MONATE_PRO_JAHR;
  return INTERVALL_REGELN.find((regel) => regel.muster.test(text))?.monate ?? null;
}

const ALLE_DIENSTLEISTER = new RegExp(DIENSTLEISTERKATALOG.map((eintrag) => `(${eintrag.muster.source})`).join('|'), 'iy');
const LISTENTRENNER_AM_ANFANG = /^[\s,;/]+/;

// Kommas trennen sowohl Einträge als auch Firma und Ansprechpartner – deshalb Musterabgleich statt Split.
export function leseDienstleister(zelle: string): string[] | null {
  const dienstleister: string[] = [];
  let rest = einzeilig(zelle).replace(LISTENTRENNER_AM_ANFANG, '');
  while (rest) {
    ALLE_DIENSTLEISTER.lastIndex = 0;
    const treffer = ALLE_DIENSTLEISTER.exec(rest);
    if (!treffer) return null;
    const katalogIndex = treffer.slice(1).findIndex((gruppe) => gruppe !== undefined);
    dienstleister.push(DIENSTLEISTERKATALOG[katalogIndex]?.name ?? treffer[0]);
    rest = rest.slice(treffer[0].length).replace(LISTENTRENNER_AM_ANFANG, '');
  }
  return dienstleister;
}
