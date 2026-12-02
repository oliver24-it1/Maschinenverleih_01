import { einzeilig, grossschreibung, levenshtein, vergleichsSchluessel } from './text.ts';

export interface Anschrift {
  strasse: string;
  hausnummer: string;
  plz: string;
  ort: string;
}

export type Anschriftsteil = keyof Anschrift;

export interface GeleseneAnschrift {
  anschrift: Partial<Anschrift>;
  fehlend: Anschriftsteil[];
  korrekturen: string[];
}

export interface KorrigierterOrt {
  ort: string;
  isKorrigiert: boolean;
  isUnbekannt: boolean;
}

interface BekannterOrt {
  name: string;
  plzBereich: RegExp;
}

const BEKANNTE_ORTE: BekannterOrt[] = [
  { name: 'Remscheid', plzBereich: /^428(5[3-9]|9\d)$/ },
  { name: 'Solingen', plzBereich: /^42(6[5-9]\d|7[0-1]\d)$/ },
  { name: 'Wuppertal', plzBereich: /^42(1\d\d|2\d\d|3[0-4]\d)$/ },
  { name: 'Leverkusen', plzBereich: /^513[6-8]\d$/ },
  { name: 'Heiligenhaus', plzBereich: /^4257\d$/ },
  { name: 'Velbert', plzBereich: /^4255\d$/ },
  { name: 'Wermelskirchen', plzBereich: /^42929$/ },
  { name: 'Haan', plzBereich: /^42781$/ },
  { name: 'Hilden', plzBereich: /^4072[1-4]$/ },
  { name: 'Radevormwald', plzBereich: /^42477$/ },
  { name: 'Hückeswagen', plzBereich: /^42499$/ },
  { name: 'Mettmann', plzBereich: /^40822$/ },
];

const ORTSABKUERZUNGEN: Record<string, string> = {
  rs: 'Remscheid',
  sg: 'Solingen',
  w: 'Wuppertal',
  wtal: 'Wuppertal',
  lev: 'Leverkusen',
};

export const ANSCHRIFTSTEILE: readonly Anschriftsteil[] = ['strasse', 'hausnummer', 'plz', 'ort'];
export const ANSCHRIFTSTEIL_NAMEN: Record<Anschriftsteil, string> = {
  strasse: 'Straße',
  hausnummer: 'Hausnummer',
  plz: 'PLZ',
  ort: 'Ort',
};

const PLZ_IM_TEXT = /\b(\d{5})\b/;
const PLZ_LAENGE = 5;
const STRASSE_MIT_HAUSNUMMER = /^(.*\D)\s+(\d+\s?[a-zA-Z]?(?:\s?[-/]\s?\d+\s?[a-zA-Z]?)?)$/;
const LANGER_ORTSNAME = 6;
const MAX_TIPPFEHLER_LANG = 2;
const MAX_TIPPFEHLER_KURZ = 1;
const MAX_ABSTAND_PLZ_ZUORDNUNG = 3;

function aehnlichsterOrt(schluessel: string): { name: string; abstand: number } | null {
  const abstaende = BEKANNTE_ORTE.map((ort) => ({ name: ort.name, abstand: levenshtein(schluessel, vergleichsSchluessel(ort.name)) }));
  return abstaende.reduce<{ name: string; abstand: number } | null>(
    (bester, kandidat) => (!bester || kandidat.abstand < bester.abstand ? kandidat : bester),
    null,
  );
}

function ortNachPlz(schluessel: string, plz: string | undefined): string | null {
  const ort = plz ? BEKANNTE_ORTE.find((bekannt) => bekannt.plzBereich.test(plz)) : undefined;
  if (!ort) return null;
  return levenshtein(schluessel, vergleichsSchluessel(ort.name)) <= MAX_ABSTAND_PLZ_ZUORDNUNG ? ort.name : null;
}

export function korrigiereOrt(eingabe: string, plz?: string): KorrigierterOrt {
  const text = eingabe.replace(/\.$/, '').trim();
  const schluessel = vergleichsSchluessel(text);
  const abkuerzung = ORTSABKUERZUNGEN[schluessel];
  if (abkuerzung) return { ort: abkuerzung, isKorrigiert: true, isUnbekannt: false };

  const maxTippfehler = schluessel.length > LANGER_ORTSNAME ? MAX_TIPPFEHLER_LANG : MAX_TIPPFEHLER_KURZ;
  const aehnlichster = aehnlichsterOrt(schluessel);
  if (aehnlichster && aehnlichster.abstand <= maxTippfehler) {
    return { ort: aehnlichster.name, isKorrigiert: aehnlichster.name !== text, isUnbekannt: false };
  }

  const zugeordneterOrt = ortNachPlz(schluessel, plz);
  if (zugeordneterOrt) return { ort: zugeordneterOrt, isKorrigiert: true, isUnbekannt: false };

  const ort = text === text.toUpperCase() ? grossschreibung(text) : text;
  return { ort, isKorrigiert: ort !== text, isUnbekannt: true };
}

export function isPlzPassendZuOrt(plz: string, ort: string): boolean | null {
  const bekannterOrt = BEKANNTE_ORTE.find((eintrag) => eintrag.name === ort);
  return bekannterOrt ? bekannterOrt.plzBereich.test(plz) : null;
}

export function teileStrasse(text: string): Pick<Anschrift, 'strasse' | 'hausnummer'> {
  const bereinigt = text.trim().replace(/[,;]$/, '');
  const treffer = STRASSE_MIT_HAUSNUMMER.exec(bereinigt);
  if (!treffer) return { strasse: bereinigt, hausnummer: '' };
  return { strasse: (treffer[1] ?? '').trim().replace(/,$/, ''), hausnummer: (treffer[2] ?? '').replace(/\s/g, '') };
}

function trenneOrtUndStrasse(text: string, plzIndex: number): { ortText: string; strassenText: string } {
  const vorPlz = text.slice(0, plzIndex).replace(/[,\s]+$/, '');
  const nachPlz = text.slice(plzIndex + PLZ_LAENGE).replace(/^[,\s]+/, '');
  if (vorPlz) return { strassenText: vorPlz, ortText: nachPlz };
  const kommaIndex = nachPlz.indexOf(',');
  if (kommaIndex < 0) return { ortText: nachPlz, strassenText: '' };
  return { ortText: nachPlz.slice(0, kommaIndex), strassenText: nachPlz.slice(kommaIndex + 1) };
}

function uebernimmStrasse(anschrift: Partial<Anschrift>, strassenText: string): void {
  const { strasse, hausnummer } = teileStrasse(strassenText.trim());
  if (strasse) anschrift.strasse = strasse;
  if (hausnummer) anschrift.hausnummer = hausnummer;
}

function uebernimmOrt(anschrift: Partial<Anschrift>, ortEingabe: string, korrekturen: string[]): void {
  const ortText = ortEingabe.replace(/,.*$/, '').trim();
  if (!ortText) return;
  const korrigiert = korrigiereOrt(ortText, anschrift.plz);
  anschrift.ort = korrigiert.ort;
  if (korrigiert.isKorrigiert) korrekturen.push(`Ort „${ortText}“ → „${korrigiert.ort}“`);
}

export function zerlegeAnschrift(zelle: string): GeleseneAnschrift {
  const text = einzeilig(zelle).replace(/\s*[;,]\s*/g, ', ');
  const korrekturen: string[] = [];
  const anschrift: Partial<Anschrift> = {};
  const plzTreffer = PLZ_IM_TEXT.exec(text);

  if (plzTreffer) {
    anschrift.plz = plzTreffer[1];
    const { ortText, strassenText } = trenneOrtUndStrasse(text, plzTreffer.index);
    uebernimmOrt(anschrift, ortText, korrekturen);
    uebernimmStrasse(anschrift, strassenText);
  } else {
    uebernimmStrasse(anschrift, text);
  }

  const fehlend = ANSCHRIFTSTEILE.filter((teil) => !anschrift[teil]);
  return { anschrift, fehlend, korrekturen };
}

export function anschriftSchluessel(anschrift: Partial<Anschrift>): string {
  if (!anschrift.strasse || !anschrift.plz) return '';
  const strasse = vergleichsSchluessel(anschrift.strasse).replace(/strasse$|str$/, 'str');
  return `${strasse}|${vergleichsSchluessel(anschrift.hausnummer ?? '')}|${anschrift.plz}`;
}

export function formatiereAnschrift(anschrift: Partial<Anschrift>): string {
  const strasse = [anschrift.strasse, anschrift.hausnummer].filter(Boolean).join(' ');
  const ort = [anschrift.plz, anschrift.ort].filter(Boolean).join(' ');
  return ort ? `${strasse}, ${ort}` : strasse;
}
