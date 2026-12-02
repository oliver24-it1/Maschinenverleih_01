import { nurFehler } from '../gemeinsam/meldung.ts';
import { DATENBANK_ID, Pruefer, VERSION_MAX_LAENGE } from '../gemeinsam/pruefer.ts';
import { pruefeMaschine, pruefeModell, spaetestesBaujahr } from './maschinen-regeln.ts';
import {
  INVENTARNUMMER_FORMAT,
  INVENTARNUMMER_PLATZHALTER,
  MASCHINE_GRENZEN,
  type MaschinenDaten,
  MASCHINENSTATUS,
  type ModellDaten,
} from './maschinen-typen.ts';

export interface MaschinenEingabe {
  daten: MaschinenDaten;
  modellId: string | null;
  neuesModell: ModellDaten | null;
  version: string | null;
  isBetriebsstundenKorrektur: boolean;
}

export interface ModellEingabe {
  bezeichnung: string;
  wartungsintervallMonate: number;
  version: string;
}

const ERLAUBTE_FELDER = [
  'inventarnummer', 'modellId', 'neuesModell', 'seriennummer', 'baujahr', 'anschaffungsdatum', 'anschaffungspreisNetto',
  'status', 'betriebsstunden', 'ausgemustertAm', 'notiz', 'version', 'betriebsstundenKorrektur',
] as const;
const NEUES_MODELL_FELDER = ['hersteller', 'herstellermodellnummer', 'bezeichnung', 'wartungsintervallMonate'] as const;
const MODELL_AENDERUNG_FELDER = ['bezeichnung', 'wartungsintervallMonate', 'version'] as const;
const PREIS_NACHKOMMASTELLEN = 2;
const STUNDEN_NACHKOMMASTELLEN = 1;

const WARTUNGSINTERVALL_OPTIONEN = {
  isPflicht: true,
  min: MASCHINE_GRENZEN.minWartungsintervall,
  max: MASCHINE_GRENZEN.maxWartungsintervall,
  isGanzzahl: true,
  name: 'Wartungsintervall',
};

function leseModellId(pruefer: Pruefer): string | null {
  const eingabe = pruefer.roh('modellId');
  if (typeof eingabe === 'string' && DATENBANK_ID.test(eingabe)) return eingabe;
  if (eingabe !== undefined && eingabe !== null && eingabe !== '') pruefer.melde('modellId', 'Ungültiges Modell.');
  return null;
}

function leseNeuesModell(pruefer: Pruefer): ModellDaten | null {
  const eingabe = pruefer.roh('neuesModell');
  if (eingabe === undefined || eingabe === null) {
    pruefer.melde('modellId', 'Bitte ein Modell wählen oder ein neues anlegen.');
    return null;
  }
  const modellPruefer = new Pruefer(eingabe, NEUES_MODELL_FELDER);
  const modell: ModellDaten = {
    hersteller: modellPruefer.text('hersteller', { isPflicht: true, maxLaenge: MASCHINE_GRENZEN.herstellerLaenge, name: 'Hersteller' }) ?? '',
    herstellermodellnummer: modellPruefer.text('herstellermodellnummer', {
      isPflicht: true, maxLaenge: MASCHINE_GRENZEN.modellnummerLaenge, name: 'Modell',
    }) ?? '',
    bezeichnung: modellPruefer.text('bezeichnung', { isPflicht: true, maxLaenge: MASCHINE_GRENZEN.bezeichnungLaenge, name: 'Maschinentyp' }) ?? '',
    wartungsintervallMonate: modellPruefer.zahl('wartungsintervallMonate', WARTUNGSINTERVALL_OPTIONEN) ?? 0,
  };
  const fehler = modellPruefer.fehler.length > 0
    ? modellPruefer.fehler
    : pruefeModell(modell).map(({ feld, text }) => ({ feld: feld ?? 'allgemein', meldung: text }));
  fehler.forEach(({ feld, meldung }) => pruefer.melde(`neuesModell.${feld}`, meldung));
  return modell;
}

function leseMaschinenDaten(pruefer: Pruefer): MaschinenDaten {
  return {
    inventarnummer: pruefer.text('inventarnummer', {
      maxLaenge: MASCHINE_GRENZEN.inventarnummerLaenge,
      name: 'Inventarnummer',
      muster: INVENTARNUMMER_FORMAT,
      musterMeldung: 'Inventarnummer muss das Format M-001 haben.',
    }) ?? '',
    seriennummer: pruefer.text('seriennummer', { maxLaenge: MASCHINE_GRENZEN.seriennummerLaenge, name: 'Seriennummer' }),
    baujahr: pruefer.zahl('baujahr', {
      min: MASCHINE_GRENZEN.fruehestesBaujahr, max: spaetestesBaujahr(), isGanzzahl: true, name: 'Baujahr',
    }),
    anschaffungsdatum: pruefer.datum('anschaffungsdatum', { name: 'Anschaffungsdatum', isZukunftVerboten: true }),
    anschaffungspreisNetto: pruefer.zahl('anschaffungspreisNetto', {
      min: 0, max: MASCHINE_GRENZEN.maxAnschaffungspreis, nachkommastellen: PREIS_NACHKOMMASTELLEN, name: 'Anschaffungspreis',
    }),
    status: pruefer.auswahl('status', MASCHINENSTATUS, { isPflicht: true, name: 'Status' }) ?? 'im_bestand',
    betriebsstunden: pruefer.zahl('betriebsstunden', {
      isPflicht: true, min: 0, max: MASCHINE_GRENZEN.maxBetriebsstunden, nachkommastellen: STUNDEN_NACHKOMMASTELLEN, name: 'Betriebsstunden',
    }) ?? 0,
    ausgemustertAm: pruefer.datum('ausgemustertAm', { name: 'Ausgemustert am', isZukunftVerboten: true }),
    notiz: pruefer.text('notiz', { maxLaenge: MASCHINE_GRENZEN.notizLaenge, name: 'Notiz', isMehrzeilig: true }),
  };
}

export function leseMaschinenEingabe(eingabe: unknown, isVersionPflicht: boolean): MaschinenEingabe {
  const pruefer = new Pruefer(eingabe, ERLAUBTE_FELDER);
  const modellId = leseModellId(pruefer);
  const neuesModell = modellId ? null : leseNeuesModell(pruefer);
  const daten = leseMaschinenDaten(pruefer);
  const version = isVersionPflicht
    ? pruefer.text('version', { isPflicht: true, maxLaenge: VERSION_MAX_LAENGE, name: 'Version' })
    : null;
  const isBetriebsstundenKorrektur = pruefer.wahrheitswert('betriebsstundenKorrektur');
  if (pruefer.fehler.length === 0) {
    // Bei Neuanlage ohne Inventarnummer vergibt später der Nummernkreis; geprüft wird mit Platzhalter.
    const zuPruefen = { ...daten, inventarnummer: daten.inventarnummer || INVENTARNUMMER_PLATZHALTER };
    nurFehler(pruefeMaschine(zuPruefen)).forEach(({ feld, text }) => pruefer.melde(feld ?? 'allgemein', text));
  }
  pruefer.pruefe();
  return { daten, modellId, neuesModell, version, isBetriebsstundenKorrektur };
}

export function leseModellEingabe(eingabe: unknown): ModellEingabe {
  const pruefer = new Pruefer(eingabe, MODELL_AENDERUNG_FELDER);
  const bezeichnung = pruefer.text('bezeichnung', { isPflicht: true, maxLaenge: MASCHINE_GRENZEN.bezeichnungLaenge, name: 'Maschinentyp' });
  const wartungsintervallMonate = pruefer.zahl('wartungsintervallMonate', WARTUNGSINTERVALL_OPTIONEN);
  const version = pruefer.text('version', { isPflicht: true, maxLaenge: VERSION_MAX_LAENGE, name: 'Version' });
  pruefer.pruefe();
  return { bezeichnung: bezeichnung ?? '', wartungsintervallMonate: wartungsintervallMonate ?? 0, version: version ?? '' };
}
