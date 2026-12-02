import { heuteIso, isKalenderdatum } from '../gemeinsam/pruefer.ts';
import { type Meldung, Meldungen } from '../gemeinsam/meldung.ts';
import { isGueltigeEmail } from '../import/parser/kontakt.ts';
import { vollerName } from '../import/parser/name.ts';
import { KUNDE_MAX_LAENGE, type KundenAnschrift, type KundenDaten } from './kunden-typen.ts';

const UST_IDNR_FORMAT = /^(DE\d{9}|(?!DE)[A-Z]{2}[0-9A-Z]{2,12})$/;
const TELEFON_E164 = /^\+\d{8,15}$/;
const DEUTSCHE_PLZ = /^\d{5}$/;
const FRUEHESTES_KUNDENDATUM = '1950-01-01';

type LaengenGeprueftesFeld = 'firmenname' | 'vorname' | 'nachname' | 'beschreibung' | 'ustIdnr';

const LAENGENPRUEFUNG: [LaengenGeprueftesFeld, string][] = [
  ['firmenname', 'Firmenname'],
  ['vorname', 'Vorname'],
  ['nachname', 'Nachname'],
  ['beschreibung', 'Beschreibung'],
  ['ustIdnr', 'USt-IdNr.'],
];

type AnschriftPflichtfeld = 'strasse' | 'hausnummer' | 'ort';

const ANSCHRIFT_PFLICHTFELDER: [AnschriftPflichtfeld, string][] = [
  ['strasse', 'Straße'],
  ['hausnummer', 'Hausnummer'],
  ['ort', 'Ort'],
];

function hatDoppelte(werte: readonly string[]): boolean {
  return new Set(werte).size !== werte.length;
}

function pruefePflichtnamen(kunde: KundenDaten, meldungen: Meldungen): void {
  if (kunde.kundentyp === 'unternehmen' && !kunde.firmenname) {
    meldungen.fehler('firmenname', 'Bei Unternehmen ist der Firmenname Pflicht.');
  }
  if (kunde.kundentyp === 'privat' && !kunde.nachname) {
    meldungen.fehler('nachname', 'Bei Privatkunden ist der Nachname Pflicht.');
  }
}

function pruefeFeldlaengen(kunde: KundenDaten, meldungen: Meldungen): void {
  for (const [feld, name] of LAENGENPRUEFUNG) {
    const wert = kunde[feld];
    if (wert && wert.length > KUNDE_MAX_LAENGE[feld]) {
      meldungen.fehler(feld, `${name} ist zu lang (max. ${KUNDE_MAX_LAENGE[feld]} Zeichen).`);
    }
  }
}

function isPlausiblesKundendatum(datum: string): boolean {
  return isKalenderdatum(datum) && datum <= heuteIso() && datum >= FRUEHESTES_KUNDENDATUM;
}

function pruefeStammangaben(kunde: KundenDaten, meldungen: Meldungen): void {
  if (kunde.ustIdnr && !UST_IDNR_FORMAT.test(kunde.ustIdnr)) {
    meldungen.fehler('ustIdnr', 'USt-IdNr. hat ein ungültiges Format (z. B. DE123456789).');
  }
  if (kunde.kundeSeit && !isPlausiblesKundendatum(kunde.kundeSeit)) {
    meldungen.fehler('kundeSeit', '„Kunde seit“ ist kein plausibles Datum.');
  }
}

function pruefeKontakte(kunde: KundenDaten, meldungen: Meldungen): void {
  kunde.emails.forEach((email, index) => {
    if (!isGueltigeEmail(email)) meldungen.fehler(`emails.${index}`, `E-Mail-Adresse „${email}“ ist ungültig.`);
  });
  if (hatDoppelte(kunde.emails)) meldungen.fehler('emails', 'Eine E-Mail-Adresse ist doppelt eingetragen.');

  kunde.telefone.forEach(({ telefon }, index) => {
    if (!TELEFON_E164.test(telefon)) meldungen.fehler(`telefone.${index}`, `Telefonnummer „${telefon}“ ist ungültig.`);
  });
  if (hatDoppelte(kunde.telefone.map(({ telefon }) => telefon))) {
    meldungen.fehler('telefone', 'Eine Telefonnummer ist doppelt eingetragen.');
  }
  if (kunde.emails.length === 0 && kunde.telefone.length === 0) {
    meldungen.fehler('emails', 'Mindestens eine E-Mail-Adresse oder Telefonnummer ist Pflicht.');
  }
}

function pruefeAnschriftPflichtfeld(anschrift: KundenAnschrift, feld: AnschriftPflichtfeld, name: string, meldungen: Meldungen): void {
  const wert = anschrift[feld];
  if (!wert) meldungen.fehler(`anschrift.${feld}`, `${name} fehlt.`);
  else if (wert.length > KUNDE_MAX_LAENGE[feld]) meldungen.fehler(`anschrift.${feld}`, `${name} ist zu lang.`);
}

function pruefeAnschrift(anschrift: KundenAnschrift | null, meldungen: Meldungen): void {
  if (!anschrift) {
    meldungen.fehler('anschrift', 'Die Rechnungsanschrift ist Pflicht.');
    return;
  }
  ANSCHRIFT_PFLICHTFELDER.forEach(([feld, name]) => pruefeAnschriftPflichtfeld(anschrift, feld, name, meldungen));
  if (anschrift.adresszusatz && anschrift.adresszusatz.length > KUNDE_MAX_LAENGE.adresszusatz) {
    meldungen.fehler('anschrift.adresszusatz', 'Adresszusatz ist zu lang.');
  }
  if (!anschrift.plz) meldungen.fehler('anschrift.plz', 'PLZ fehlt.');
  else if (!DEUTSCHE_PLZ.test(anschrift.plz)) {
    meldungen.fehler('anschrift.plz', `PLZ „${anschrift.plz}“ ist keine gültige deutsche Postleitzahl.`);
  }
}

export function pruefeKunde(kunde: KundenDaten): Meldung[] {
  const meldungen = new Meldungen();
  pruefePflichtnamen(kunde, meldungen);
  pruefeFeldlaengen(kunde, meldungen);
  pruefeStammangaben(kunde, meldungen);
  pruefeKontakte(kunde, meldungen);
  pruefeAnschrift(kunde.anschrift, meldungen);
  return meldungen.liste;
}

export function empfaengerName(kunde: Pick<KundenDaten, 'firmenname' | 'vorname' | 'nachname' | 'kundentyp'>): string {
  const name = kunde.kundentyp === 'unternehmen' ? kunde.firmenname : vollerName(kunde);
  return (name ?? '').slice(0, KUNDE_MAX_LAENGE.empfaenger);
}
