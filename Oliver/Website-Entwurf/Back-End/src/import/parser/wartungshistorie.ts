import { DATUM_IM_TEXT, type GelesenesDatum, leseDatum } from './datum.ts';
import { leseDienstleister } from './geraet.ts';
import { saeubere } from './text.ts';
import { findeBetraege, findeStunden } from './zahl.ts';

export type Wartungsart = 'inspektion' | 'reparatur' | 'sicherheitspruefung' | 'reinigung';

export interface HistorienEintrag {
  datum: GelesenesDatum;
  arbeiten: string | null;
  durchgefuehrtVon: string | null;
  kostenNetto: number | null;
  betriebsstunden: number | null;
}

export interface NichtZuordenbareSpalte {
  spalte: string;
  originaltext: string;
}

export interface GeleseneHistorie {
  eintraege: HistorienEintrag[];
  nichtZuordenbar: NichtZuordenbareSpalte[];
  ungueltigeDaten: string[];
}

export interface HistorienZellen {
  daten: string;
  arbeiten: string;
  durchgefuehrtVon: string;
  kosten: string;
  betriebsstunden: string;
}

interface ArbeitenMitDatum {
  texte: string[];
  termine: GelesenesDatum[];
}

export const SPALTE_ARBEITEN = 'Wartungsdaten (durchgeführte Arbeiten)';
const SPALTE_DIENSTLEISTER = 'Durchgeführt von';
const SPALTE_KOSTEN = 'Kosten netto';
const SPALTE_STUNDEN = 'Betriebsstunden';
const LAENGE_JAHR_MONAT = 7;

function bestimmeTrennzeichen(text: string): RegExp {
  if (text.includes('\n')) return /\n/;
  if (text.includes(';')) return /;/;
  if (/\s\/\s/.test(text)) return /\s\/\s/;
  return /,/;
}

function teileListe(text: string): string[] {
  return text.split(bestimmeTrennzeichen(text)).map((teil) => teil.trim()).filter(Boolean);
}

function isGleicherMonat(datum: GelesenesDatum, termin: GelesenesDatum): boolean {
  return datum.iso.slice(0, LAENGE_JAHR_MONAT) === termin.iso.slice(0, LAENGE_JAHR_MONAT);
}

// „04.03.24: Kabel erneuert; 01.12.24: …“ – das Präfix muss zum Termin passen und darf ihn verfeinern.
function leseArbeitenMitDatumspraefix(text: string, termine: readonly GelesenesDatum[]): ArbeitenMitDatum | null {
  const praefix = new RegExp(`(?:^|[\\n;/,]\\s*)(${DATUM_IM_TEXT.source})\\s*:`, 'g');
  const treffer = [...text.matchAll(praefix)];
  if (treffer.length !== termine.length) return null;
  const ergebnis: ArbeitenMitDatum = { texte: [], termine: [] };
  for (const [index, aktueller] of treffer.entries()) {
    const datum = leseDatum(aktueller[1] ?? '');
    const termin = termine[index];
    if (!datum || !termin || !isGleicherMonat(datum, termin)) return null;
    const ende = treffer[index + 1]?.index ?? text.length;
    ergebnis.termine.push(datum.genauigkeit === 'tag' ? datum : termin);
    ergebnis.texte.push(text.slice(aktueller.index + aktueller[0].length, ende).replace(/[\s;/,]+$/, '').trim());
  }
  return ergebnis;
}

class HistorienLeser {
  readonly nichtZuordenbar: NichtZuordenbareSpalte[] = [];
  readonly ungueltigeDaten: string[] = [];
  termine: GelesenesDatum[] = [];

  leseTermine(datenText: string): void {
    for (const teil of teileListe(datenText)) {
      const datum = leseDatum(teil);
      if (datum) this.termine.push(datum);
      else this.ungueltigeDaten.push(teil);
    }
  }

  leseArbeiten(zelle: string): (string | null)[] {
    const text = saeubere(zelle);
    if (!text) return this.leereListe();
    const mitPraefix = leseArbeitenMitDatumspraefix(text, this.termine);
    if (mitPraefix) {
      this.termine = mitPraefix.termine;
      return mitPraefix.texte;
    }
    return this.ordneZu(SPALTE_ARBEITEN, text, teileListe(text));
  }

  ordneSpalteZu<T>(spalte: string, zelle: string, zerlege: (text: string) => T[] | null): (T | null)[] {
    const text = saeubere(zelle);
    if (!text) return this.leereListe();
    return this.ordneZu(spalte, text, zerlege(text));
  }

  private ordneZu<T>(spalte: string, originaltext: string, werte: T[] | null): (T | null)[] {
    if (werte && werte.length === this.termine.length) return werte;
    this.nichtZuordenbar.push({ spalte, originaltext });
    return this.leereListe();
  }

  private leereListe(): null[] {
    return this.termine.map(() => null);
  }
}

// Nur eindeutig zuordenbare Angaben landen je Termin; der Rest wird gemeldet und im Original aufbewahrt.
export function zerlegeWartungshistorie(zellen: HistorienZellen): GeleseneHistorie {
  const leser = new HistorienLeser();
  const datenText = saeubere(zellen.daten);
  if (!datenText) return { eintraege: [], nichtZuordenbar: [], ungueltigeDaten: [] };

  leser.leseTermine(datenText);
  const arbeiten = leser.leseArbeiten(zellen.arbeiten);
  const dienstleister = leser.ordneSpalteZu(SPALTE_DIENSTLEISTER, zellen.durchgefuehrtVon, leseDienstleister);
  const kosten = leser.ordneSpalteZu(SPALTE_KOSTEN, zellen.kosten, findeBetraege);
  const stunden = leser.ordneSpalteZu(SPALTE_STUNDEN, zellen.betriebsstunden, findeStunden);

  const eintraege = leser.termine.map((datum, index) => ({
    datum,
    arbeiten: arbeiten[index] ?? null,
    durchgefuehrtVon: dienstleister[index] ?? null,
    kostenNetto: kosten[index] ?? null,
    betriebsstunden: stunden[index] ?? null,
  }));
  return { eintraege, nichtZuordenbar: leser.nichtZuordenbar, ungueltigeDaten: leser.ungueltigeDaten };
}

const SICHERHEITSPRUEFUNG = /uvv|dguv|hu\/tüv|\btüv\b|pr(ü|ue)fung/;
const SICHTPRUEFUNG = /sichtpr(ü|ue)fung/g;
const REPARATUR = /repar/;
const REINIGUNG = /gereinigt|entkalkt|reinigung/;
const TAETIGKEITS_TRENNER = /\s*(?:,|\+|\bu\.|\bund\b)\s*/;

export function bestimmeWartungsart(arbeiten: string | null): Wartungsart {
  const text = (arbeiten ?? '').toLowerCase();
  if (SICHERHEITSPRUEFUNG.test(text.replace(SICHTPRUEFUNG, ''))) return 'sicherheitspruefung';
  if (REPARATUR.test(text)) return 'reparatur';
  const taetigkeiten = text.split(TAETIGKEITS_TRENNER).filter(Boolean);
  const isNurReinigung = taetigkeiten.length > 0 && taetigkeiten.every((taetigkeit) => REINIGUNG.test(taetigkeit));
  return isNurReinigung ? 'reinigung' : 'inspektion';
}
