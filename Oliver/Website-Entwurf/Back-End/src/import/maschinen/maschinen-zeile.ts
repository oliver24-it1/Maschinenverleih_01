import { Meldungen } from '../../gemeinsam/meldung.ts';
import { pruefeMaschine, pruefeModell } from '../../maschinen/maschinen-regeln.ts';
import {
  INVENTARNUMMER_PLATZHALTER,
  MASCHINE_GRENZEN,
  type MaschinenDaten,
  type ModellDaten,
  type NeueGarantie,
  type NeueWartung,
} from '../../maschinen/maschinen-typen.ts';
import { type AnalyseZeile, zuLangeFelder, zuLangeZellenZeile } from '../analyse.ts';
import { deutschesDatum } from '../parser/datum.ts';
import { type GelesenesGeraet, leseWartungsintervall, zerlegeGeraet } from '../parser/geraet.ts';
import { einzeilig, saeubere } from '../parser/text.ts';
import { formatiereEuro } from '../parser/zahl.ts';
import { type GeleseneAnschaffung, leseAnschaffung } from './anschaffung.ts';
import { leseBemerkung } from './bemerkung.ts';
import { EINZEILIGE_MASCHINEN_FELDER, type MaschinenFeld } from './maschinen-spalten.ts';
import { leseWartungen } from './wartungen.ts';

export interface MaschineImportDaten {
  modell: ModellDaten;
  maschine: MaschinenDaten;
  wartungen: NeueWartung[];
  garantie: NeueGarantie | null;
  laufendeNummer: number | null;
}

type Zellwert = (feld: MaschinenFeld) => string;

function leseGeraetespalte(wert: Zellwert, meldungen: Meldungen): GelesenesGeraet {
  const eingabe = einzeilig(wert('geraet'));
  const geraet = zerlegeGeraet(eingabe);
  if (!eingabe) meldungen.fehler('geraet', 'Gerätebezeichnung fehlt.');
  if (!geraet.hersteller) {
    meldungen.fehler('geraet', 'Hersteller nicht erkannt – bitte im Herstellerkatalog ergänzen oder Maschine im Formular anlegen.');
  }
  if (!geraet.modell) meldungen.fehler('geraet', 'Modellbezeichnung des Herstellers fehlt.');
  if (!geraet.typ) meldungen.fehler('geraet', 'Maschinentyp (z. B. „Minibagger 3t“) nicht erkannt.');
  return geraet;
}

function leseIntervall(wert: Zellwert, meldungen: Meldungen): number | null {
  const eingabe = einzeilig(wert('intervall'));
  const intervall = leseWartungsintervall(eingabe);
  if (!eingabe) meldungen.fehler('intervall', 'Wartungsintervall fehlt.');
  else if (!intervall) meldungen.fehler('intervall', `Wartungsintervall „${eingabe}“ nicht erkannt.`);
  return intervall;
}

function hoechsteBetriebsstunden(betriebsstunden: readonly number[], meldungen: Meldungen): number {
  if (betriebsstunden.length > 0) return Math.max(...betriebsstunden);
  meldungen.hinweis('betriebsstunden', 'Keine Betriebsstunden im Altsystem – mit 0 h angelegt.');
  return 0;
}

function anzeigeAnschaffung(anschaffung: GeleseneAnschaffung): string {
  const { datum, preisNetto } = anschaffung;
  const teile = [
    datum ? deutschesDatum(datum.iso, datum.genauigkeit) : null,
    preisNetto !== null ? formatiereEuro(preisNetto) : null,
  ];
  return teile.filter(Boolean).join(' · ') || '–';
}

function pruefeGemeinsameRegeln(modell: ModellDaten, maschine: MaschinenDaten, meldungen: Meldungen): void {
  if (meldungen.hasFehler) return;
  meldungen.uebernimm(pruefeModell(modell));
  meldungen.uebernimm(pruefeMaschine({ ...maschine, inventarnummer: maschine.inventarnummer || INVENTARNUMMER_PLATZHALTER }));
}

export function leseMaschinenZeile(zeilennummer: number, wert: Zellwert): AnalyseZeile<MaschineImportDaten> {
  const zuLang = zuLangeFelder(EINZEILIGE_MASCHINEN_FELDER, wert);
  if (zuLang.length > 0) return zuLangeZellenZeile(zeilennummer, zuLang);

  const meldungen = new Meldungen();
  const geraet = leseGeraetespalte(wert, meldungen);
  const intervall = leseIntervall(wert, meldungen);
  const anschaffung = leseAnschaffung(wert('anschaffung'), meldungen);
  const historie = leseWartungen(
    {
      daten: wert('wartungsdatum'),
      arbeiten: wert('arbeiten'),
      durchgefuehrtVon: wert('durchgefuehrtVon'),
      kosten: wert('kosten'),
      betriebsstunden: wert('betriebsstunden'),
    },
    wert('naechsteWartung'),
    meldungen,
  );
  const bemerkung = leseBemerkung(wert('bemerkung'), anschaffung.datum, geraet.hersteller, meldungen);
  const betriebsstunden = hoechsteBetriebsstunden(historie.betriebsstunden, meldungen);
  const notiz = [bemerkung.notiz, anschaffung.notiz, ...historie.notizen].filter(Boolean).join('\n');

  const maschine: MaschinenDaten = {
    inventarnummer: geraet.inventarnummer ?? '',
    seriennummer: null,
    baujahr: null,
    anschaffungsdatum: anschaffung.datum?.iso ?? null,
    anschaffungspreisNetto: anschaffung.preisNetto,
    status: bemerkung.status,
    betriebsstunden,
    ausgemustertAm: null,
    notiz: saeubere(notiz).slice(0, MASCHINE_GRENZEN.notizLaenge) || null,
  };
  const modell: ModellDaten = {
    hersteller: geraet.hersteller ?? '',
    herstellermodellnummer: geraet.modell ?? '',
    bezeichnung: geraet.typ,
    wartungsintervallMonate: intervall ?? 0,
  };
  pruefeGemeinsameRegeln(modell, maschine, meldungen);

  return {
    zeilennummer,
    status: meldungen.hasFehler ? 'fehler' : 'neu',
    schluessel: geraet.inventarnummer,
    anzeige: {
      inventarnummer: geraet.inventarnummer ?? '?',
      typ: geraet.typ,
      hersteller: [geraet.hersteller, geraet.modell].filter(Boolean).join(' '),
      intervall: intervall ? `${intervall} Monate` : '–',
      betriebsstunden: historie.betriebsstunden.length > 0 ? `${betriebsstunden.toLocaleString('de-DE')} h` : '–',
      anschaffung: anzeigeAnschaffung(anschaffung),
      wartungen: String(historie.wartungen.length),
      status: bemerkung.status,
    },
    meldungen: meldungen.liste,
    daten: { modell, maschine, wartungen: historie.wartungen, garantie: bemerkung.garantie, laufendeNummer: geraet.laufendeNummer },
  };
}
