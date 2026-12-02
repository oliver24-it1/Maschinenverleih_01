const WAEHRUNG = /€|eur(o)?/gi;
const NUR_ZIFFERN_UND_TRENNER = /^\d[\d.,]*$/;
const TAUSENDER_MIT_KOMMA = /^\d{1,3}(,\d{3})+$/;
const TAUSENDER_MIT_PUNKT = /^\d{1,3}(\.\d{3})+$/;
const DEZIMALZAHL = /^\d+(\.\d+)?$/;
const BETRAG_IM_TEXT = /\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2}(?!\d))?/g;
const STUNDEN_IM_TEXT = /\d+(?:[.,]\d)?/g;
const CENT_FAKTOR = 100;

function entferneTausendertrenner(text: string, tausendertrenner: string, dezimaltrenner: string): string {
  return text.split(tausendertrenner).join('').replace(dezimaltrenner, '.');
}

function vereinheitlicheZahl(text: string): string {
  const punktIndex = text.lastIndexOf('.');
  const kommaIndex = text.lastIndexOf(',');
  const hasPunkt = punktIndex >= 0;
  const hasKomma = kommaIndex >= 0;
  if (hasPunkt && hasKomma) {
    return punktIndex > kommaIndex ? entferneTausendertrenner(text, ',', '.') : entferneTausendertrenner(text, '.', ',');
  }
  if (hasKomma) return TAUSENDER_MIT_KOMMA.test(text) ? text.replace(/,/g, '') : text.replace(',', '.');
  if (hasPunkt) return TAUSENDER_MIT_PUNKT.test(text) ? text.replace(/\./g, '') : text;
  return text;
}

export function leseBetrag(text: string): number | null {
  const ohneWaehrung = text.replace(WAEHRUNG, '').replace(/\s/g, '');
  if (!NUR_ZIFFERN_UND_TRENNER.test(ohneWaehrung)) return null;
  const zahlText = vereinheitlicheZahl(ohneWaehrung);
  if (!DEZIMALZAHL.test(zahlText)) return null;
  const wert = Number(zahlText);
  return Number.isFinite(wert) ? Math.round(wert * CENT_FAKTOR) / CENT_FAKTOR : null;
}

export function findeBetraege(text: string): number[] {
  const treffer = text.match(BETRAG_IM_TEXT) ?? [];
  return treffer.map(leseBetrag).filter((betrag): betrag is number => betrag !== null);
}

export function findeStunden(text: string): number[] {
  return (text.match(STUNDEN_IM_TEXT) ?? []).map((stunden) => Number(stunden.replace(',', '.')));
}

export function rundeAufCent(betrag: number): number {
  return Math.round(betrag * CENT_FAKTOR) / CENT_FAKTOR;
}

export function formatiereEuro(betrag: number): string {
  return `${betrag.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}
