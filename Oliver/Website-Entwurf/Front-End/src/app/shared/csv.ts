export type CsvWert = string | number | null | undefined;

const TRENNZEICHEN = ';';
const ZEILENUMBRUCH = '\r\n';
const BYTE_ORDER_MARK = '﻿';
const FORMELANFANG = /^[=+\-@\t\r]/;
const MASKIERUNG_NOETIG = /[";\r\n]/;

// Excel würde Zellen mit = + - @ als Formel ausführen (CSV-Injection), daher mit ' entschärfen.
function alsCsvZelle(wert: CsvWert): string {
  const text = wert === null || wert === undefined ? '' : String(wert);
  const entschaerft = FORMELANFANG.test(text) ? `'${text}` : text;
  return MASKIERUNG_NOETIG.test(entschaerft) ? `"${entschaerft.replace(/"/g, '""')}"` : entschaerft;
}

export function erzeugeCsv(zeilen: readonly (readonly CsvWert[])[]): Blob {
  const inhalt = zeilen
    .map((zeile) => zeile.map(alsCsvZelle).join(TRENNZEICHEN))
    .join(ZEILENUMBRUCH);
  return new Blob([BYTE_ORDER_MARK + inhalt], { type: 'text/csv;charset=utf-8' });
}

export function ladeHerunter(datei: Blob, dateiname: string): void {
  const url = URL.createObjectURL(datei);
  const link = document.createElement('a');
  link.href = url;
  link.download = dateiname;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url));
}
