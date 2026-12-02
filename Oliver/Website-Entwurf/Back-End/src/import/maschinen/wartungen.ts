import type { Meldungen } from '../../gemeinsam/meldung.ts';
import { heuteIso } from '../../gemeinsam/pruefer.ts';
import type { NeueWartung } from '../../maschinen/maschinen-typen.ts';
import { deutschesDatum, type GelesenesDatum, leseDatum } from '../parser/datum.ts';
import { einzeilig } from '../parser/text.ts';
import {
  bestimmeWartungsart,
  type GeleseneHistorie,
  type HistorienEintrag,
  type HistorienZellen,
  SPALTE_ARBEITEN,
  zerlegeWartungshistorie,
} from '../parser/wartungshistorie.ts';
import { formatiereEuro, rundeAufCent } from '../parser/zahl.ts';

export interface GeleseneWartungen {
  wartungen: NeueWartung[];
  betriebsstunden: number[];
  notizen: string[];
}

const MWST_REGELSATZ = 0.19;

function nettoZuBrutto(netto: number): number {
  return rundeAufCent(netto * (1 + MWST_REGELSATZ));
}

function meldeHistorienProbleme(historie: GeleseneHistorie, meldungen: Meldungen): string[] {
  historie.ungueltigeDaten.forEach((angabe) => meldungen.warnung('wartungsdatum', `Wartungstermin „${angabe}“ ist kein Datum – nicht übernommen.`));
  return historie.nichtZuordenbar.map(({ spalte, originaltext }) => {
    meldungen.warnung(spalte, `${spalte}: Einträge lassen sich den Terminen nicht eindeutig zuordnen – Originaltext in der Notiz der Maschine gespeichert.`);
    return `${spalte} lt. Altsystem (nicht eindeutig zuordenbar): ${originaltext.replace(/\n/g, ' | ')}`;
  });
}

function leseNaechsteWartung(zelle: string, meldungen: Meldungen): GelesenesDatum | null {
  const eingabe = einzeilig(zelle);
  if (!eingabe) return null;
  const datum = leseDatum(eingabe);
  if (!datum) meldungen.warnung('naechsteWartung', `„Nächste Wartung“ „${eingabe}“ ist kein Datum.`);
  return datum;
}

function pruefeBetriebsstundenVerlauf(eintraege: readonly HistorienEintrag[], meldungen: Meldungen): void {
  let hoechsteStunden = -1;
  for (const { betriebsstunden, datum } of eintraege) {
    if (betriebsstunden === null) continue;
    if (betriebsstunden < hoechsteStunden) {
      meldungen.warnung(
        'betriebsstunden',
        `Betriebsstunden sinken bei der Wartung am ${deutschesDatum(datum.iso)} (${betriebsstunden} h nach ${hoechsteStunden} h) – bitte prüfen.`,
      );
    }
    hoechsteStunden = Math.max(hoechsteStunden, betriebsstunden);
  }
}

function meldeUngenaueTermine(eintraege: readonly HistorienEintrag[], meldungen: Meldungen): void {
  for (const { datum } of eintraege) {
    if (datum.genauigkeit === 'tag') continue;
    meldungen.warnung('wartungsdatum', `Wartung ${datum.original}: Tag unbekannt – als ${deutschesDatum(datum.iso)} gespeichert.`);
  }
}

function beschreibeWartung(eintrag: HistorienEintrag, isArbeitenInNotiz: boolean): string | null {
  const arbeiten = eintrag.arbeiten ? `Arbeiten: ${eintrag.arbeiten}` : isArbeitenInNotiz ? 'Arbeiten: siehe Notiz der Maschine' : null;
  const teile = [
    arbeiten,
    eintrag.durchgefuehrtVon ? `Durchgeführt von: ${eintrag.durchgefuehrtVon}` : null,
    eintrag.kostenNetto !== null ? `Kosten netto lt. Altsystem: ${formatiereEuro(eintrag.kostenNetto)}` : null,
  ];
  return teile.filter(Boolean).join(' · ') || null;
}

function zuWartung(eintrag: HistorienEintrag, beschreibung: string | null, naechsteFaelligAm: string | null): NeueWartung {
  const isGeplant = eintrag.datum.iso > heuteIso();
  return {
    art: bestimmeWartungsart(eintrag.arbeiten),
    status: isGeplant ? 'geplant' : 'abgeschlossen',
    durchgefuehrtAm: isGeplant ? null : eintrag.datum.iso,
    geplantFuer: isGeplant ? eintrag.datum.iso : null,
    betriebsstunden: eintrag.betriebsstunden,
    beschreibung,
    kostenBrutto: eintrag.kostenNetto !== null ? nettoZuBrutto(eintrag.kostenNetto) : null,
    naechsteFaelligAm,
  };
}

function isChronologisch(eintraege: readonly HistorienEintrag[]): boolean {
  return eintraege.every((eintrag, index) => index === 0 || eintrag.datum.iso >= (eintraege[index - 1]?.datum.iso ?? ''));
}

export function leseWartungen(zellen: HistorienZellen, naechsteWartungZelle: string, meldungen: Meldungen): GeleseneWartungen {
  const historie = zerlegeWartungshistorie(zellen);
  const notizen = meldeHistorienProbleme(historie, meldungen);
  const naechsteWartung = leseNaechsteWartung(naechsteWartungZelle, meldungen);
  const { eintraege } = historie;
  meldeUngenaueTermine(eintraege, meldungen);
  pruefeBetriebsstundenVerlauf(eintraege, meldungen);
  if (!isChronologisch(eintraege)) meldungen.hinweis('wartungsdatum', 'Wartungstermine sind im Altsystem nicht chronologisch sortiert.');

  const isArbeitenInNotiz = historie.nichtZuordenbar.some(({ spalte }) => spalte === SPALTE_ARBEITEN);
  const letzterIndex = eintraege.length - 1;
  const wartungen = eintraege.map((eintrag, index) => {
    const naechsteFaelligAm = index === letzterIndex && naechsteWartung ? naechsteWartung.iso : null;
    return zuWartung(eintrag, beschreibeWartung(eintrag, isArbeitenInNotiz), naechsteFaelligAm);
  });
  const betriebsstunden = eintraege.map((eintrag) => eintrag.betriebsstunden).filter((stunden): stunden is number => stunden !== null);
  return { wartungen, betriebsstunden, notizen };
}
