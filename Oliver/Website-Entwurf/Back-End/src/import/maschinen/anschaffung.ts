import type { Meldungen } from '../../gemeinsam/meldung.ts';
import { heuteIso } from '../../gemeinsam/pruefer.ts';
import { DATUM_IM_TEXT, deutschesDatum, type GelesenesDatum, genauigkeitText, leseDatum } from '../parser/datum.ts';
import { einzeilig } from '../parser/text.ts';
import { leseBetrag } from '../parser/zahl.ts';

export interface GeleseneAnschaffung {
  datum: GelesenesDatum | null;
  preisNetto: number | null;
  notiz: string | null;
}

const JAHR_AM_ANFANG = /^(19|20)\d{2}\b/;
const BETRAG_MIT_WAEHRUNG = /(\d[\d.,]*)\s*(?:€|EUR)/i;
const BETRAG_OHNE_WAEHRUNG = /(\d[\d.,]*\d|\d)/;
const KEINE_ANSCHAFFUNG: GeleseneAnschaffung = { datum: null, preisNetto: null, notiz: null };

function findeDatumstext(text: string): string | null {
  return new RegExp(DATUM_IM_TEXT.source).exec(text)?.[0] ?? JAHR_AM_ANFANG.exec(text)?.[0] ?? null;
}

function findePreis(text: string): number | null {
  const betrag = BETRAG_MIT_WAEHRUNG.exec(text)?.[1] ?? BETRAG_OHNE_WAEHRUNG.exec(text)?.[1];
  return betrag ? leseBetrag(betrag) : null;
}

function pruefeDatum(datum: GelesenesDatum | null, eingabe: string, meldungen: Meldungen): GelesenesDatum | null {
  if (!datum) {
    meldungen.warnung('anschaffung', `Anschaffungsdatum in „${eingabe}“ nicht erkannt.`);
    return null;
  }
  if (datum.iso > heuteIso()) {
    meldungen.warnung('anschaffung', 'Anschaffungsdatum liegt in der Zukunft – nicht übernommen.');
    return null;
  }
  if (datum.genauigkeit !== 'tag') {
    const genauigkeit = genauigkeitText(datum.genauigkeit);
    meldungen.warnung('anschaffung', `Anschaffung nur als ${genauigkeit} bekannt – als ${deutschesDatum(datum.iso)} gespeichert.`);
  }
  return datum;
}

// Formate: „19.12.2016 (23300 EUR)“ · „2017“ · „07/2021, 3250 €“
export function leseAnschaffung(zelle: string, meldungen: Meldungen): GeleseneAnschaffung {
  const eingabe = einzeilig(zelle);
  if (!eingabe) {
    meldungen.hinweis('anschaffung', 'Keine Anschaffungsdaten angegeben.');
    return KEINE_ANSCHAFFUNG;
  }
  const datumstext = findeDatumstext(eingabe);
  const datum = pruefeDatum(datumstext ? leseDatum(datumstext) : null, eingabe, meldungen);
  const preisNetto = findePreis(datumstext ? eingabe.replace(datumstext, ' ') : eingabe);
  if (!preisNetto) meldungen.hinweis('anschaffung', 'Kein Anschaffungspreis angegeben.');
  const isUngenau = datum !== null && datum.genauigkeit !== 'tag';
  return { datum, preisNetto, notiz: isUngenau ? `Anschaffung lt. Altsystem: ${eingabe}` : null };
}
