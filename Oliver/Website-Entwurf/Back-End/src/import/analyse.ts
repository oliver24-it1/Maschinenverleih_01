import type { Meldung } from '../gemeinsam/meldung.ts';
import { type ImportTabelle, inhaltsHash } from './import-tabelle.ts';
import { isZuordnungsZeile, type SpaltenUebersicht, type SpaltenZuordnung } from './spalten-zuordnung.ts';

export type ImportArt = 'kunden' | 'maschinen';

// neu: wird übernommen · vorhanden: Schlüssel existiert bereits, wird nicht überschrieben
// dublette: nur auf Wunsch übernehmen · fehler: wird nicht übernommen · ignoriert: keine Daten
export type ZeilenStatus = 'neu' | 'vorhanden' | 'dublette' | 'fehler' | 'ignoriert';

export interface AnalyseZeile<D> {
  zeilennummer: number;
  status: ZeilenStatus;
  schluessel: string | null;
  anzeige: Record<string, string>;
  meldungen: Meldung[];
  daten: D | null;
  dubletteVon?: string;
}

export interface Zusammenfassung {
  gesamt: number;
  neu: number;
  vorhanden: number;
  dublette: number;
  fehler: number;
  ignoriert: number;
  warnungen: number;
}

export interface Analyse<D> {
  art: ImportArt;
  dateiname: string;
  tabellenblatt: string;
  inhaltSha256: string;
  spalten: SpaltenUebersicht;
  hinweise: string[];
  zeilen: AnalyseZeile<D>[];
  zusammenfassung: Zusammenfassung;
}

export interface UebernahmeErgebnis {
  laufId: string;
  uebernommen: number;
  zusammenfassung: Zusammenfassung;
}

export const MAX_EINZEILIG = 500;
const ZEILEN_STATUS: readonly ZeilenStatus[] = ['neu', 'vorhanden', 'dublette', 'fehler', 'ignoriert'];

export function ignorierteZeile<D>(zeilennummer: number, text: string): AnalyseZeile<D> {
  return { zeilennummer, status: 'ignoriert', schluessel: null, anzeige: {}, daten: null, meldungen: [{ schwere: 'hinweis', text }] };
}

export function fehlerhafteZeile<D>(zeilennummer: number, text: string): AnalyseZeile<D> {
  return { zeilennummer, status: 'fehler', schluessel: null, anzeige: {}, daten: null, meldungen: [{ schwere: 'fehler', text }] };
}

export function zuLangeFelder<F extends string>(felder: readonly F[], wert: (feld: F) => string): F[] {
  return felder.filter((feld) => wert(feld).length > MAX_EINZEILIG);
}

export function zuLangeZellenZeile<D>(zeilennummer: number, felder: readonly string[]): AnalyseZeile<D> {
  return fehlerhafteZeile(zeilennummer, `Zelle zu lang (max. ${MAX_EINZEILIG} Zeichen): ${felder.join(', ')}.`);
}

export function leseAlleZeilen<F extends string, D>(
  tabelle: ImportTabelle,
  zuordnung: SpaltenZuordnung<F>,
  ignorierHinweis: string,
  leseZeile: (zeilennummer: number, wert: (feld: F) => string) => AnalyseZeile<D>,
): AnalyseZeile<D>[] {
  return tabelle.zeilen.map(({ zeilennummer, zellen }) => {
    if (isZuordnungsZeile(zellen)) return ignorierteZeile<D>(zeilennummer, ignorierHinweis);
    if (zuordnung.hasFehlendePflichtspalten) return fehlerhafteZeile<D>(zeilennummer, 'Pflichtspalte fehlt in der Datei.');
    return leseZeile(zeilennummer, (feld) => zuordnung.zelle(zellen, feld));
  });
}

export function pflichtspaltenHinweis(zuordnung: SpaltenZuordnung<string>): string[] {
  if (!zuordnung.hasFehlendePflichtspalten) return [];
  const fehlend = zuordnung.uebersicht.fehlendePflicht.join(', ');
  return [`Pflichtspalten fehlen: ${fehlend}. Ist das richtige Tabellenblatt gewählt?`];
}

export function markiereDoppelteSchluessel(zeilen: readonly AnalyseZeile<unknown>[], feld: string, bezeichnung: string): void {
  const ersteZeile = new Map<string, number>();
  for (const zeile of zeilen) {
    if (!zeile.schluessel || zeile.status === 'ignoriert') continue;
    const erste = ersteZeile.get(zeile.schluessel);
    if (erste === undefined) {
      ersteZeile.set(zeile.schluessel, zeile.zeilennummer);
      continue;
    }
    zeile.status = 'fehler';
    zeile.meldungen.unshift({ schwere: 'fehler', feld, text: `${bezeichnung} ${zeile.schluessel} steht schon in Zeile ${erste}.` });
  }
}

export function markiereVorhandene(zeilen: readonly AnalyseZeile<unknown>[], vorhandeneSchluessel: ReadonlySet<string>): void {
  for (const zeile of zeilen) {
    if (zeile.status === 'fehler' || !zeile.schluessel || !vorhandeneSchluessel.has(zeile.schluessel)) continue;
    zeile.status = 'vorhanden';
    zeile.meldungen.unshift({ schwere: 'hinweis', text: `${zeile.schluessel} ist bereits im System – wird nicht überschrieben.` });
  }
}

export function schluesselAller(zeilen: readonly AnalyseZeile<unknown>[]): string[] {
  return zeilen.map((zeile) => zeile.schluessel).filter((schluessel): schluessel is string => schluessel !== null);
}

export function fasseZusammen(zeilen: readonly AnalyseZeile<unknown>[]): Zusammenfassung {
  const anzahlJeStatus = Object.fromEntries(
    ZEILEN_STATUS.map((status) => [status, zeilen.filter((zeile) => zeile.status === status).length]),
  ) as Record<ZeilenStatus, number>;
  const warnungen = zeilen.filter((zeile) => zeile.meldungen.some((meldung) => meldung.schwere === 'warnung')).length;
  return { gesamt: zeilen.length, ...anzahlJeStatus, warnungen };
}

export function baueAnalyse<D>(
  art: ImportArt,
  tabelle: ImportTabelle,
  zuordnung: SpaltenZuordnung<string>,
  hinweise: string[],
  zeilen: AnalyseZeile<D>[],
): Analyse<D> {
  return {
    art,
    dateiname: tabelle.dateiname,
    tabellenblatt: tabelle.tabellenblatt,
    inhaltSha256: inhaltsHash(tabelle),
    spalten: zuordnung.uebersicht,
    hinweise,
    zeilen,
    zusammenfassung: fasseZusammen(zeilen),
  };
}

export function ohneInterneDaten<D>(analyse: Analyse<D>): Analyse<never> {
  return { ...analyse, zeilen: analyse.zeilen.map(({ daten: _daten, ...zeile }) => ({ ...zeile, daten: null })) };
}
