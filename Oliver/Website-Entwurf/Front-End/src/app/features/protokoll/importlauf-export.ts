import { ImportLauf } from '../../core/api/api.typen';
import { CsvWert, erzeugeCsv } from '../../shared/csv';
import { meldungenJeSchwere } from '../../shared/import-meldungen';
import { ZEILENSTATUS_TEXT } from '../../shared/ui/import-anzeige/zeilen-status';

const KOPFZEILE = [
  'Zeile',
  'Status',
  'Übernommen',
  'Schlüssel',
  'Bezeichnung',
  'Fehler',
  'Warnungen',
  'Hinweise',
];

export function importlaufDateiname(lauf: ImportLauf): string {
  return `importlauf-${lauf.id}.csv`;
}

export function erzeugeImportlaufCsv(lauf: ImportLauf): Blob {
  const laufangaben: CsvWert[] = [
    `Importlauf ${lauf.id}`,
    lauf.dateiname,
    lauf.tabellenblatt,
    lauf.zeitpunkt,
    lauf.gestartetVon,
    `SHA-256 ${lauf.inhaltSha256}`,
  ];
  const zeilen = (lauf.protokoll?.zeilen ?? []).map((zeile) => [
    zeile.zeile,
    ZEILENSTATUS_TEXT[zeile.status],
    zeile.uebernommen ? 'ja' : 'nein',
    zeile.schluessel,
    zeile.anzeige['name'] || zeile.anzeige['typ'] || '',
    ...meldungenJeSchwere(zeile.meldungen),
  ]);
  return erzeugeCsv([laufangaben, KOPFZEILE, ...zeilen]);
}
