import {
  ImportArt,
  ImportAnalyse,
  ImportZeile,
  ImportZusammenfassung,
  ZeilenStatus,
} from '../../../core/api/api.typen';
import { erzeugeCsv } from '../../../shared/csv';
import { TabellenSpalte } from '../../../shared/ui/data-table/data-table';
import { ZEILENSTATUS_TEXT } from '../../../shared/ui/import-anzeige/zeilen-status';
import { meldungenJeSchwere } from '../../../shared/import-meldungen';

export type StatusFilter = 'alle' | ZeilenStatus | 'warnung';

export interface StatusOption {
  wert: StatusFilter;
  text: string;
  anzahl: number;
}

interface AnzeigeSpalte {
  schluessel: string;
  titel: string;
  klasse?: string;
}

export const IMPORTART_OPTIONEN: readonly { wert: ImportArt; text: string }[] = [
  { wert: 'kunden', text: 'Kunden' },
  { wert: 'maschinen', text: 'Maschinen' },
];

const ANZEIGE_SPALTEN: Record<ImportArt, readonly AnzeigeSpalte[]> = {
  kunden: [
    { schluessel: 'kundennummer', titel: 'Kundennr.' },
    { schluessel: 'name', titel: 'Name / Firma', klasse: 'min-w-56' },
    { schluessel: 'anschrift', titel: 'Anschrift', klasse: 'min-w-56' },
    { schluessel: 'kontakt', titel: 'Kontakt', klasse: 'min-w-60' },
  ],
  maschinen: [
    { schluessel: 'inventarnummer', titel: 'Inventarnr.' },
    { schluessel: 'typ', titel: 'Typ', klasse: 'min-w-44' },
    { schluessel: 'hersteller', titel: 'Hersteller / Modell', klasse: 'min-w-44' },
    { schluessel: 'intervall', titel: 'Wartungsintervall' },
    { schluessel: 'betriebsstunden', titel: 'Betriebsstd.' },
    { schluessel: 'anschaffung', titel: 'Anschaffung', klasse: 'min-w-40' },
    { schluessel: 'wartungen', titel: 'Wartungen' },
  ],
};

const STATUS_REIHENFOLGE: Record<ZeilenStatus, number> = {
  fehler: 0,
  dublette: 1,
  neu: 2,
  vorhanden: 3,
  ignoriert: 4,
};

const ZUSAMMENGESETZTE_ANZEIGE: Record<string, (anzeige: Record<string, string>) => string> = {
  kontakt: (anzeige) => [anzeige['email'], anzeige['telefon']].filter(Boolean).join(' · '),
  name: (anzeige) => [anzeige['name'], anzeige['ansprechpartner']].filter(Boolean).join(' – '),
};

export function anzeigeWert(zeile: ImportZeile, schluessel: string): string {
  const zusammensetzen = ZUSAMMENGESETZTE_ANZEIGE[schluessel];
  return zusammensetzen ? zusammensetzen(zeile.anzeige) : (zeile.anzeige[schluessel] ?? '');
}

export function vorschauSpalten(art: ImportArt): TabellenSpalte<ImportZeile>[] {
  const datenspalten = ANZEIGE_SPALTEN[art].map((spalte) => ({
    ...spalte,
    sortierwert: (zeile: ImportZeile) => zeile.anzeige[spalte.schluessel] ?? '',
  }));
  return [
    {
      schluessel: 'zeile',
      titel: 'Zeile',
      sortierwert: (zeile) => zeile.zeilennummer,
      klasse: 'w-20',
    },
    {
      schluessel: 'status',
      titel: 'Status',
      sortierwert: (zeile) => STATUS_REIHENFOLGE[zeile.status],
      klasse: 'min-w-44',
    },
    ...datenspalten,
    { schluessel: 'hinweise', titel: 'Hinweise', klasse: 'min-w-80' },
  ];
}

function passtZumStatus(zeile: ImportZeile, filter: StatusFilter): boolean {
  if (filter === 'alle') return true;
  if (filter === 'warnung') return zeile.meldungen.some((meldung) => meldung.schwere === 'warnung');
  return zeile.status === filter;
}

function enthaeltSuchbegriff(zeile: ImportZeile, suchbegriff: string): boolean {
  const texte = [
    ...Object.values(zeile.anzeige),
    ...zeile.meldungen.map((meldung) => meldung.text),
  ];
  return texte.some((text) => text.toLowerCase().includes(suchbegriff));
}

export function filtereZeilen(
  zeilen: readonly ImportZeile[],
  filter: StatusFilter,
  suchbegriff: string,
): ImportZeile[] {
  const begriff = suchbegriff.trim().toLowerCase();
  return zeilen.filter(
    (zeile) => passtZumStatus(zeile, filter) && (!begriff || enthaeltSuchbegriff(zeile, begriff)),
  );
}

export function statusOptionen(zusammenfassung: ImportZusammenfassung | undefined): StatusOption[] {
  return [
    { wert: 'alle', text: 'Alle', anzahl: zusammenfassung?.gesamt ?? 0 },
    { wert: 'neu', text: 'Neu', anzahl: zusammenfassung?.neu ?? 0 },
    { wert: 'fehler', text: 'Fehler', anzahl: zusammenfassung?.fehler ?? 0 },
    { wert: 'dublette', text: 'Dubletten', anzahl: zusammenfassung?.dublette ?? 0 },
    { wert: 'vorhanden', text: 'Vorhanden', anzahl: zusammenfassung?.vorhanden ?? 0 },
    { wert: 'warnung', text: 'Mit Warnung', anzahl: zusammenfassung?.warnungen ?? 0 },
  ];
}

export function analyseDateiname(analyse: ImportAnalyse, datum: string): string {
  return `importprotokoll-${analyse.art}-${datum}.csv`;
}

export function erzeugeAnalyseCsv(
  analyse: ImportAnalyse,
  einbezogeneDubletten: ReadonlySet<number>,
): Blob {
  const spalten = ANZEIGE_SPALTEN[analyse.art];
  const kopfzeile = [
    'Zeile',
    'Status',
    'Übernehmen',
    ...spalten.map((spalte) => spalte.titel),
    'Fehler',
    'Warnungen',
    'Hinweise',
  ];
  const zeilen = analyse.zeilen.map((zeile) => {
    const isUebernommen = zeile.status === 'neu' || einbezogeneDubletten.has(zeile.zeilennummer);
    return [
      zeile.zeilennummer,
      ZEILENSTATUS_TEXT[zeile.status],
      isUebernommen ? 'ja' : 'nein',
      ...spalten.map((spalte) => anzeigeWert(zeile, spalte.schluessel)),
      ...meldungenJeSchwere(zeile.meldungen),
    ];
  });
  return erzeugeCsv([kopfzeile, ...zeilen]);
}
