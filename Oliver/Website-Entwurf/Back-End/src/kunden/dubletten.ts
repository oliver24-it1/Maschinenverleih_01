import { anschriftSchluessel } from '../import/parser/anschrift.ts';
import { namensSchluessel } from '../import/parser/name.ts';
import type { KundenDaten } from './kunden-typen.ts';

export interface DublettenMerkmale {
  namensSchluessel: string;
  anschriftSchluessel: string;
  emails: Iterable<string>;
  telefone: Iterable<string>;
}

function hatUeberschneidung(erste: Iterable<string>, zweite: Iterable<string>): boolean {
  const zweiteMenge = new Set(zweite);
  return [...erste].some((wert) => zweiteMenge.has(wert));
}

// Gleiche Anschrift allein reicht nicht; dazu muss Name, E-Mail oder Telefon übereinstimmen.
// Nur gleiche E-Mail reicht ebenfalls nicht: Im Altbestand teilen sich Firmen „info@elektro-klein.de“.
export function findeDublettenGrund(erster: DublettenMerkmale, zweiter: DublettenMerkmale): string | null {
  if (!erster.anschriftSchluessel || erster.anschriftSchluessel !== zweiter.anschriftSchluessel) return null;
  const gruende: string[] = [];
  if (erster.namensSchluessel && erster.namensSchluessel === zweiter.namensSchluessel) gruende.push('Name');
  if (hatUeberschneidung(erster.emails, zweiter.emails)) gruende.push('E-Mail');
  if (hatUeberschneidung(erster.telefone, zweiter.telefone)) gruende.push('Telefon');
  return gruende.length > 0 ? `gleiche Anschrift und ${gruende.join(', ')}` : null;
}

export function dublettenMerkmale(kunde: KundenDaten): DublettenMerkmale {
  return {
    namensSchluessel: namensSchluessel(kunde),
    anschriftSchluessel: anschriftSchluessel(kunde.anschrift ?? {}),
    emails: kunde.emails,
    telefone: kunde.telefone.map(({ telefon }) => telefon),
  };
}
