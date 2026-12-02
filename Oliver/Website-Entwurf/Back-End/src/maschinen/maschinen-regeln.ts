import { type Meldung, Meldungen } from '../gemeinsam/meldung.ts';
import { heuteIso, isKalenderdatum } from '../gemeinsam/pruefer.ts';
import { INVENTARNUMMER_FORMAT, MASCHINE_GRENZEN, type MaschinenDaten, type ModellDaten } from './maschinen-typen.ts';

const ANSCHAFFUNGSJAHR_LAENGE = 4;

export function spaetestesBaujahr(): number {
  return new Date().getFullYear() + 1;
}

function anschaffungsjahr(anschaffungsdatum: string): number {
  return Number(anschaffungsdatum.slice(0, ANSCHAFFUNGSJAHR_LAENGE));
}

function pruefeBaujahr(maschine: MaschinenDaten, meldungen: Meldungen): void {
  const { baujahr } = maschine;
  if (baujahr === null) return;
  const isImBereich = Number.isInteger(baujahr) && baujahr >= MASCHINE_GRENZEN.fruehestesBaujahr && baujahr <= spaetestesBaujahr();
  if (!isImBereich) {
    meldungen.fehler('baujahr', `Baujahr muss zwischen ${MASCHINE_GRENZEN.fruehestesBaujahr} und ${spaetestesBaujahr()} liegen.`);
  }
}

function pruefeAnschaffung(maschine: MaschinenDaten, meldungen: Meldungen): void {
  const { anschaffungsdatum, baujahr, anschaffungspreisNetto } = maschine;
  const isPreisUnplausibel = anschaffungspreisNetto !== null
    && (anschaffungspreisNetto < 0 || anschaffungspreisNetto > MASCHINE_GRENZEN.maxAnschaffungspreis);
  if (isPreisUnplausibel) meldungen.fehler('anschaffungspreisNetto', 'Anschaffungspreis ist nicht plausibel.');
  if (anschaffungsdatum === null) return;

  if (!isKalenderdatum(anschaffungsdatum) || anschaffungsdatum < MASCHINE_GRENZEN.fruehestesDatum) {
    meldungen.fehler('anschaffungsdatum', 'Anschaffungsdatum ist ungültig.');
  } else if (anschaffungsdatum > heuteIso()) {
    meldungen.fehler('anschaffungsdatum', 'Anschaffungsdatum darf nicht in der Zukunft liegen.');
  } else if (baujahr !== null && baujahr > anschaffungsjahr(anschaffungsdatum) + 1) {
    meldungen.fehler('baujahr', 'Baujahr liegt nach der Anschaffung.');
  }
}

function pruefeBetriebsstunden(maschine: MaschinenDaten, meldungen: Meldungen): void {
  const { betriebsstunden } = maschine;
  if (Number.isFinite(betriebsstunden) && betriebsstunden >= 0 && betriebsstunden <= MASCHINE_GRENZEN.maxBetriebsstunden) return;
  meldungen.fehler('betriebsstunden', 'Betriebsstunden müssen zwischen 0 und 1.000.000 liegen.');
}

function pruefeAusmusterung(maschine: MaschinenDaten, meldungen: Meldungen): void {
  const { status, ausgemustertAm, anschaffungsdatum } = maschine;
  const isAusgemustert = status === 'ausgemustert';
  if (isAusgemustert && !ausgemustertAm) meldungen.fehler('ausgemustertAm', 'Bei Status „ausgemustert“ ist das Datum Pflicht.');
  if (!isAusgemustert && ausgemustertAm) meldungen.fehler('ausgemustertAm', 'Ausmusterungsdatum nur bei Status „ausgemustert“.');
  if (ausgemustertAm && anschaffungsdatum && ausgemustertAm < anschaffungsdatum) {
    meldungen.fehler('ausgemustertAm', 'Ausmusterung liegt vor der Anschaffung.');
  }
}

function pruefeTextlaengen(maschine: MaschinenDaten, meldungen: Meldungen): void {
  if ((maschine.seriennummer?.length ?? 0) > MASCHINE_GRENZEN.seriennummerLaenge) {
    meldungen.fehler('seriennummer', 'Seriennummer ist zu lang.');
  }
  if ((maschine.notiz?.length ?? 0) > MASCHINE_GRENZEN.notizLaenge) meldungen.fehler('notiz', 'Notiz ist zu lang.');
}

export function pruefeMaschine(maschine: MaschinenDaten): Meldung[] {
  const meldungen = new Meldungen();
  if (!INVENTARNUMMER_FORMAT.test(maschine.inventarnummer)) {
    meldungen.fehler('inventarnummer', 'Inventarnummer muss das Format M-001 haben.');
  }
  pruefeBaujahr(maschine, meldungen);
  pruefeAnschaffung(maschine, meldungen);
  pruefeBetriebsstunden(maschine, meldungen);
  pruefeAusmusterung(maschine, meldungen);
  pruefeTextlaengen(maschine, meldungen);
  return meldungen.liste;
}

type ModellTextfeld = 'hersteller' | 'herstellermodellnummer' | 'bezeichnung';

const MODELL_TEXTFELDER: { feld: ModellTextfeld; maxLaenge: number; pflichtMeldung: string; zuLangMeldung: string }[] = [
  { feld: 'hersteller', maxLaenge: MASCHINE_GRENZEN.herstellerLaenge, pflichtMeldung: 'Hersteller ist Pflicht.', zuLangMeldung: 'Hersteller ist zu lang.' },
  {
    feld: 'herstellermodellnummer',
    maxLaenge: MASCHINE_GRENZEN.modellnummerLaenge,
    pflichtMeldung: 'Modellbezeichnung des Herstellers ist Pflicht.',
    zuLangMeldung: 'Modellbezeichnung ist zu lang.',
  },
  {
    feld: 'bezeichnung',
    maxLaenge: MASCHINE_GRENZEN.bezeichnungLaenge,
    pflichtMeldung: 'Maschinentyp ist Pflicht (z. B. „Minibagger 3t“).',
    zuLangMeldung: 'Maschinentyp ist zu lang.',
  },
];

export function isGueltigesWartungsintervall(monate: number): boolean {
  return Number.isInteger(monate) && monate >= MASCHINE_GRENZEN.minWartungsintervall && monate <= MASCHINE_GRENZEN.maxWartungsintervall;
}

export function pruefeModell(modell: ModellDaten): Meldung[] {
  const meldungen = new Meldungen();
  for (const { feld, maxLaenge, pflichtMeldung, zuLangMeldung } of MODELL_TEXTFELDER) {
    if (!modell[feld]) meldungen.fehler(feld, pflichtMeldung);
    else if (modell[feld].length > maxLaenge) meldungen.fehler(feld, zuLangMeldung);
  }
  if (!isGueltigesWartungsintervall(modell.wartungsintervallMonate)) {
    meldungen.fehler('wartungsintervallMonate', 'Wartungsintervall muss zwischen 1 und 120 Monaten liegen.');
  }
  return meldungen.liste;
}
