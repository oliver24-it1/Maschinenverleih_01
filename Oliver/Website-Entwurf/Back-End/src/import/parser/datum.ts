import { isKalenderdatum } from '../../gemeinsam/pruefer.ts';

export type Genauigkeit = 'tag' | 'monat' | 'jahr';

export interface GelesenesDatum {
  iso: string;
  genauigkeit: Genauigkeit;
  original: string;
}

const DEUTSCHES_DATUM = /^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/;
const ISO_DATUM = /^\d{4}-\d{2}-\d{2}$/;
const MONAT_JAHR = /^(\d{1,2})\/(\d{4})$/;
const NUR_JAHR = /^(19\d{2}|20\d{2})$/;
const ZUKUNFTSPUFFER_JAHRE = 10;
const JAHRHUNDERT = 100;
const ANZAHL_MONATE = 12;

export const DATUM_IM_TEXT = /\b(\d{1,2}\.\d{1,2}\.(?:\d{4}|\d{2})|\d{4}-\d{2}-\d{2}|\d{1,2}\/\d{4})\b/g;

function zweistellig(zahl: number): string {
  return String(zahl).padStart(2, '0');
}

function vierstelligesJahr(jahr: number): number {
  if (jahr >= JAHRHUNDERT) return jahr;
  const grenze = (new Date().getFullYear() % JAHRHUNDERT) + ZUKUNFTSPUFFER_JAHRE;
  return jahr <= grenze ? 2000 + jahr : 1900 + jahr;
}

function leseDeutschesDatum(text: string): GelesenesDatum | null {
  const treffer = DEUTSCHES_DATUM.exec(text);
  if (!treffer) return null;
  const [tag, monat, jahr] = treffer.slice(1, 4).map(Number) as [number, number, number];
  const iso = `${vierstelligesJahr(jahr)}-${zweistellig(monat)}-${zweistellig(tag)}`;
  return isKalenderdatum(iso) ? { iso, genauigkeit: 'tag', original: text } : null;
}

function leseIsoDatum(text: string): GelesenesDatum | null {
  if (!ISO_DATUM.test(text) || !isKalenderdatum(text)) return null;
  return { iso: text, genauigkeit: 'tag', original: text };
}

function leseMonatJahr(text: string): GelesenesDatum | null {
  const treffer = MONAT_JAHR.exec(text);
  const monat = Number(treffer?.[1]);
  if (!treffer || monat < 1 || monat > ANZAHL_MONATE) return null;
  return { iso: `${treffer[2]}-${zweistellig(monat)}-01`, genauigkeit: 'monat', original: text };
}

function leseNurJahr(text: string): GelesenesDatum | null {
  const treffer = NUR_JAHR.exec(text);
  return treffer ? { iso: `${treffer[1]}-01-01`, genauigkeit: 'jahr', original: text } : null;
}

const DATUMSLESER = [leseDeutschesDatum, leseIsoDatum, leseMonatJahr, leseNurJahr];

export function leseDatum(text: string): GelesenesDatum | null {
  const bereinigt = text.trim();
  for (const leser of DATUMSLESER) {
    const datum = leser(bereinigt);
    if (datum) return datum;
  }
  return null;
}

export function deutschesDatum(iso: string, genauigkeit: Genauigkeit = 'tag'): string {
  const [jahr, monat, tag] = iso.split('-');
  if (genauigkeit === 'jahr') return jahr ?? iso;
  if (genauigkeit === 'monat') return `${monat}/${jahr}`;
  return `${tag}.${monat}.${jahr}`;
}

export function genauigkeitText(genauigkeit: Genauigkeit): string {
  return genauigkeit === 'jahr' ? 'Jahr' : 'Monat';
}
