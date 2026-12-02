import { Meldungen, nurFehler } from '../../gemeinsam/meldung.ts';
import { heuteIso } from '../../gemeinsam/pruefer.ts';
import { type DublettenMerkmale, dublettenMerkmale } from '../../kunden/dubletten.ts';
import { pruefeKunde } from '../../kunden/kunden-regeln.ts';
import { KUNDE_MAX_LAENGE, KUNDENNUMMER_FORMAT, type KundenAnschrift, type KundenDaten, type Kundentyp } from '../../kunden/kunden-typen.ts';
import { type AnalyseZeile, zuLangeFelder, zuLangeZellenZeile } from '../analyse.ts';
import {
  type Anschrift,
  ANSCHRIFTSTEIL_NAMEN,
  anschriftSchluessel,
  formatiereAnschrift,
  type GeleseneAnschrift,
  isPlzPassendZuOrt,
  zerlegeAnschrift,
} from '../parser/anschrift.ts';
import { deutschesDatum, genauigkeitText, leseDatum } from '../parser/datum.ts';
import { enthaeltUmlaut, type GeleseneEmails, type GeleseneTelefonnummern, zerlegeEmails, zerlegeTelefonnummern } from '../parser/kontakt.ts';
import { type GelesenerName, vollerName, zerlegeKundenname } from '../parser/name.ts';
import { einzeilig, vergleichsSchluessel } from '../parser/text.ts';
import { KUNDEN_FELDER, type KundenFeld, KUNDENTYP_SCHREIBWEISEN } from './kunden-spalten.ts';

export interface KundeImportDaten {
  kundennummer: string;
  daten: KundenDaten;
  merkmale: DublettenMerkmale;
  anmerkungDubletteZu: string | null;
  hasAnmerkungDublette: boolean;
}

interface Anmerkung {
  beschreibung: string | null;
  hasDublette: boolean;
  dubletteZu: string | null;
}

const ANMERKUNG_TRENNER = /\s*;\s*/;
const INTERNE_ANMERKUNG = /kdnr fehlt|dublette/i;
const DUBLETTE = /dublette/i;
const DUBLETTE_ZU = /dublette\s+zu\s+(K-\d{4,10})/i;
const MAHNUNG = /mahnung/i;

type Zellwert = (feld: KundenFeld) => string;

function leseKundennummer(wert: Zellwert, meldungen: Meldungen): string {
  const kundennummer = einzeilig(wert('kundennummer')).toUpperCase().replace(/\s/g, '');
  if (!kundennummer) {
    meldungen.fehler('kundennummer', 'Kundennummer fehlt, bitte im Formular „Kunde anlegen“ erfassen (neue Nummer).');
  } else if (!KUNDENNUMMER_FORMAT.test(kundennummer)) {
    meldungen.fehler('kundennummer', `Kundennummer „${kundennummer}“ hat nicht das Format K-1234.`);
  }
  return kundennummer;
}

function leseKundentyp(wert: Zellwert, meldungen: Meldungen): Kundentyp {
  const eingabe = einzeilig(wert('kundentyp'));
  const kundentyp = KUNDENTYP_SCHREIBWEISEN[vergleichsSchluessel(eingabe)];
  if (!eingabe) meldungen.fehler('kundentyp', 'Kundentyp fehlt.');
  else if (!kundentyp) meldungen.fehler('kundentyp', `Kundentyp „${eingabe}“ ist unbekannt (erlaubt: privat, Gewerbe/Firma).`);
  return kundentyp ?? 'privat';
}

function leseName(wert: Zellwert, kundentyp: Kundentyp, meldungen: Meldungen): GelesenerName {
  const eingabe = einzeilig(wert('name'));
  const name = zerlegeKundenname(eingabe, kundentyp);
  if (!eingabe) meldungen.fehler('name', 'Name/Firma fehlt.');
  name.korrekturen.forEach((text) => meldungen.hinweis('firmenname', text));
  name.hinweise.forEach((text) => meldungen.warnung('name', text));
  return name;
}

function leseAnschrift(wert: Zellwert, meldungen: Meldungen): GeleseneAnschrift {
  const eingabe = wert('anschrift');
  const gelesen = zerlegeAnschrift(eingabe);
  gelesen.korrekturen.forEach((text) => meldungen.hinweis('anschrift', text));
  if (!einzeilig(eingabe)) {
    meldungen.fehler('anschrift', 'Anschrift fehlt.');
  } else if (gelesen.fehlend.length > 0) {
    const fehlend = gelesen.fehlend.map((teil) => ANSCHRIFTSTEIL_NAMEN[teil]).join(', ');
    meldungen.fehler('anschrift', `Anschrift unvollständig: ${fehlend} fehlt.`);
  }
  const { plz, ort } = gelesen.anschrift;
  if (plz && ort && isPlzPassendZuOrt(plz, ort) === false) meldungen.warnung('anschrift', `PLZ ${plz} passt nicht zu ${ort}.`);
  return gelesen;
}

function leseTelefone(wert: Zellwert, meldungen: Meldungen): GeleseneTelefonnummern {
  const telefone = zerlegeTelefonnummern(wert('telefon'));
  telefone.unklar.forEach((angabe) => meldungen.warnung('telefon', `Telefonangabe „${angabe}“ nicht erkannt.`));
  return telefone;
}

function pruefeEmailSchreibweise(email: string, meldungen: Meldungen): void {
  const [lokalerTeil = ''] = email.split('@');
  if (enthaeltUmlaut(lokalerTeil)) meldungen.warnung('email', `„${email}“: Umlaut vor @.`);
  else if (enthaeltUmlaut(email)) meldungen.hinweis('email', `„${email}“: Umlaut-Domain.`);
}

function leseEmails(wert: Zellwert, hasTelefon: boolean, meldungen: Meldungen): GeleseneEmails {
  const emails = zerlegeEmails(wert('email'));
  emails.ungueltig.forEach((angabe) => meldungen.fehler('email', `E-Mail-Adresse „${angabe}“ ist ungültig.`));
  emails.gueltig.forEach((email) => pruefeEmailSchreibweise(email, meldungen));
  if (emails.gueltig.length === 0 && hasTelefon) meldungen.hinweis('email', 'Keine E-Mail-Adresse hinterlegt.');
  return emails;
}

function leseKundeSeit(wert: Zellwert, meldungen: Meldungen): string | null {
  const eingabe = einzeilig(wert('kundeSeit'));
  if (!eingabe) return null;
  const datum = leseDatum(eingabe);
  if (!datum) {
    meldungen.warnung('kundeSeit', `„Kunde seit“ „${eingabe}“ ist kein Datum – nicht übernommen.`);
    return null;
  }
  if (datum.iso > heuteIso()) {
    meldungen.warnung('kundeSeit', `„Kunde seit“ ${eingabe} liegt in der Zukunft.`);
    return null;
  }
  if (datum.genauigkeit !== 'tag') {
    const genauigkeit = genauigkeitText(datum.genauigkeit);
    meldungen.warnung('kundeSeit', `„Kunde seit“ nur als ${genauigkeit} angegeben – als ${deutschesDatum(datum.iso)} gespeichert.`);
  }
  return datum.iso;
}

// Hinweise wie „KdNr fehlt“ oder „Dublette zu …“ werden ausgewertet, aber nicht als Beschreibung gespeichert.
function leseAnmerkung(wert: Zellwert, meldungen: Meldungen): Anmerkung {
  const anmerkung = einzeilig(wert('anmerkung'));
  const beschreibung = anmerkung
    .split(ANMERKUNG_TRENNER)
    .filter((teil) => teil && !INTERNE_ANMERKUNG.test(teil))
    .join('; ')
    .slice(0, KUNDE_MAX_LAENGE.beschreibung) || null;
  if (beschreibung && MAHNUNG.test(beschreibung)) {
    meldungen.hinweis('beschreibung', 'Mahnhinweis als Beschreibung übernommen (Tabelle Mahnung braucht Rechnungsbezug und Beträge).');
  }
  return {
    beschreibung,
    hasDublette: DUBLETTE.test(anmerkung),
    dubletteZu: DUBLETTE_ZU.exec(anmerkung)?.[1]?.toUpperCase() ?? null,
  };
}

function vollstaendigeAnschrift(gelesen: GeleseneAnschrift): KundenAnschrift | null {
  if (gelesen.fehlend.length > 0) return null;
  const anschrift = gelesen.anschrift as Anschrift;
  return { ...anschrift, adresszusatz: null };
}

// Anschriftfehler wurden beim Zerlegen schon genauer gemeldet.
function uebernimmGemeinsameRegeln(daten: KundenDaten, meldungen: Meldungen): void {
  const bekannteTexte = new Set(meldungen.liste.map(({ text }) => text));
  const neueFehler = nurFehler(pruefeKunde(daten)).filter(
    (meldung) => !meldung.feld?.startsWith('anschrift') && !bekannteTexte.has(meldung.text),
  );
  meldungen.uebernimm(neueFehler);
}

function anzeigeName(daten: KundenDaten, eingabe: string): string {
  if (daten.kundentyp === 'unternehmen') return daten.firmenname ?? eingabe;
  return vollerName(daten) || eingabe;
}

function baueAnzeige(daten: KundenDaten, kundennummer: string, name: GelesenerName, anschrift: Partial<Anschrift>, eingabe: string) {
  const isUnternehmen = daten.kundentyp === 'unternehmen';
  return {
    kundennummer: kundennummer || '–',
    name: anzeigeName(daten, eingabe),
    ansprechpartner: isUnternehmen ? [name.anrede, daten.vorname, daten.nachname].filter(Boolean).join(' ') : '',
    kundentyp: daten.kundentyp,
    anschrift: formatiereAnschrift(anschrift),
    email: daten.emails.join(', '),
    telefon: daten.telefone.map(({ telefon }) => telefon).join(', '),
  };
}

export function leseKundenZeile(zeilennummer: number, wert: Zellwert): AnalyseZeile<KundeImportDaten> {
  const zuLang = zuLangeFelder(KUNDEN_FELDER, wert);
  if (zuLang.length > 0) return zuLangeZellenZeile(zeilennummer, zuLang);

  const meldungen = new Meldungen();
  const kundennummer = leseKundennummer(wert, meldungen);
  const kundentyp = leseKundentyp(wert, meldungen);
  const name = leseName(wert, kundentyp, meldungen);
  const anschrift = leseAnschrift(wert, meldungen);
  const telefone = leseTelefone(wert, meldungen);
  const emails = leseEmails(wert, telefone.nummern.length > 0, meldungen);
  const kundeSeit = leseKundeSeit(wert, meldungen);
  const anmerkung = leseAnmerkung(wert, meldungen);

  const daten: KundenDaten = {
    kundentyp,
    firmenname: name.firmenname,
    vorname: name.vorname,
    nachname: name.nachname,
    ustIdnr: null,
    kundeSeit,
    beschreibung: anmerkung.beschreibung,
    status: 'aktiv',
    emails: emails.gueltig,
    telefone: telefone.nummern.map(({ telefon, art }) => ({ telefon, art })),
    anschrift: vollstaendigeAnschrift(anschrift),
  };
  uebernimmGemeinsameRegeln(daten, meldungen);

  // Auch fehlerhafte Zeilen bekommen Merkmale, damit auf vermutlich gleiche Kunden hingewiesen werden kann.
  const merkmale = { ...dublettenMerkmale(daten), anschriftSchluessel: anschriftSchluessel(anschrift.anschrift) };
  return {
    zeilennummer,
    status: meldungen.hasFehler ? 'fehler' : 'neu',
    schluessel: kundennummer || null,
    anzeige: baueAnzeige(daten, kundennummer, name, anschrift.anschrift, einzeilig(wert('name'))),
    meldungen: meldungen.liste,
    daten: { kundennummer, daten, merkmale, anmerkungDubletteZu: anmerkung.dubletteZu, hasAnmerkungDublette: anmerkung.hasDublette },
  };
}
