import { nurFehler } from '../gemeinsam/meldung.ts';
import { Pruefer, VERSION_MAX_LAENGE } from '../gemeinsam/pruefer.ts';
import { korrigiereOrt } from '../import/parser/anschrift.ts';
import { normalisiereTelefon, TELEFONARTEN } from '../import/parser/kontakt.ts';
import { vereinheitlicheRechtsform } from '../import/parser/name.ts';
import { pruefeKunde } from './kunden-regeln.ts';
import {
  KUNDE_MAX_LAENGE,
  KUNDENSTATUS,
  KUNDENTYPEN,
  type KundenAnschrift,
  type KundenDaten,
  type KundenTelefon,
  MAX_KONTAKTE_JE_ART,
} from './kunden-typen.ts';

export interface KundenEingabe {
  daten: KundenDaten;
  version: string | null;
  isDublettePruefungBestaetigt: boolean;
}

const ERLAUBTE_FELDER = [
  'kundentyp', 'firmenname', 'vorname', 'nachname', 'ustIdnr', 'kundeSeit', 'beschreibung', 'status',
  'emails', 'telefone', 'anschrift', 'version', 'dublettenBestaetigt',
] as const;
const ANSCHRIFT_FELDER = ['strasse', 'hausnummer', 'adresszusatz', 'plz', 'ort'] as const;


function isTextliste(wert: unknown): wert is string[] {
  return Array.isArray(wert) && wert.every((eintrag) => typeof eintrag === 'string');
}

function leseEmails(pruefer: Pruefer): string[] {
  const eingabe = pruefer.roh('emails') ?? [];
  if (!isTextliste(eingabe) || eingabe.length > MAX_KONTAKTE_JE_ART) {
    pruefer.melde('emails', `E-Mail-Adressen: höchstens ${MAX_KONTAKTE_JE_ART} Einträge.`);
    return [];
  }
  return eingabe.map((email) => email.trim().toLowerCase()).filter(Boolean);
}

function leseTelefon(pruefer: Pruefer, eintrag: unknown, index: number): KundenTelefon | null {
  const { telefon, art } = (eintrag ?? {}) as Record<string, unknown>;
  if (typeof telefon !== 'string' || !telefon.trim()) return null;
  const feld = `telefone.${index}`;
  if (telefon.length > KUNDE_MAX_LAENGE.telefonEingabe) {
    pruefer.melde(feld, 'Telefonnummer ist zu lang.');
    return null;
  }
  const nummer = normalisiereTelefon(telefon);
  const telefonArt = TELEFONARTEN.find((erlaubt) => erlaubt === art);
  if (!nummer) pruefer.melde(feld, `„${telefon}“ ist keine gültige Telefonnummer (mit Vorwahl).`);
  else if (!telefonArt) pruefer.melde(feld, 'Art der Telefonnummer fehlt.');
  return nummer && telefonArt ? { telefon: nummer, art: telefonArt } : null;
}

function leseTelefone(pruefer: Pruefer): KundenTelefon[] {
  const eingabe = pruefer.roh('telefone') ?? [];
  if (!Array.isArray(eingabe) || eingabe.length > MAX_KONTAKTE_JE_ART) {
    pruefer.melde('telefone', `Telefonnummern: höchstens ${MAX_KONTAKTE_JE_ART} Einträge.`);
    return [];
  }
  return eingabe
    .map((eintrag: unknown, index) => leseTelefon(pruefer, eintrag, index))
    .filter((telefon): telefon is KundenTelefon => telefon !== null);
}

function leseAnschrift(pruefer: Pruefer): KundenAnschrift | null {
  const eingabe = pruefer.roh('anschrift');
  if (eingabe === undefined || eingabe === null) return null;
  const anschriftPruefer = new Pruefer(eingabe, ANSCHRIFT_FELDER);
  const plz = anschriftPruefer.text('plz', { maxLaenge: KUNDE_MAX_LAENGE.plz, name: 'PLZ' }) ?? '';
  const ort = anschriftPruefer.text('ort', { maxLaenge: KUNDE_MAX_LAENGE.ort, name: 'Ort' });
  const hausnummer = anschriftPruefer.text('hausnummer', { maxLaenge: KUNDE_MAX_LAENGE.hausnummer, name: 'Hausnummer' }) ?? '';
  const anschrift: KundenAnschrift = {
    strasse: anschriftPruefer.text('strasse', { maxLaenge: KUNDE_MAX_LAENGE.strasse, name: 'Straße' }) ?? '',
    hausnummer: hausnummer.replace(/\s/g, ''),
    adresszusatz: anschriftPruefer.text('adresszusatz', { maxLaenge: KUNDE_MAX_LAENGE.adresszusatz, name: 'Adresszusatz' }),
    plz,
    ort: ort ? korrigiereOrt(ort, plz || undefined).ort : '',
  };
  anschriftPruefer.fehler.forEach(({ feld, meldung }) => pruefer.melde(`anschrift.${feld}`, meldung));
  return anschrift;
}

function leseKundenDaten(pruefer: Pruefer): KundenDaten {
  const firmenname = pruefer.text('firmenname', { maxLaenge: KUNDE_MAX_LAENGE.firmenname, name: 'Firmenname' });
  const ustIdnr = pruefer.text('ustIdnr', { maxLaenge: KUNDE_MAX_LAENGE.ustIdnrEingabe, name: 'USt-IdNr.' });
  return {
    kundentyp: pruefer.auswahl('kundentyp', KUNDENTYPEN, { isPflicht: true, name: 'Kundentyp' }) ?? 'privat',
    firmenname: firmenname ? vereinheitlicheRechtsform(firmenname) : null,
    vorname: pruefer.text('vorname', { maxLaenge: KUNDE_MAX_LAENGE.vorname, name: 'Vorname' }),
    nachname: pruefer.text('nachname', { maxLaenge: KUNDE_MAX_LAENGE.nachname, name: 'Nachname' }),
    ustIdnr: ustIdnr ? ustIdnr.replace(/\s/g, '').toUpperCase() : null,
    kundeSeit: pruefer.datum('kundeSeit', { name: 'Kunde seit', isZukunftVerboten: true }),
    beschreibung: pruefer.text('beschreibung', { maxLaenge: KUNDE_MAX_LAENGE.beschreibung, name: 'Beschreibung', isMehrzeilig: true }),
    status: pruefer.auswahl('status', KUNDENSTATUS, { name: 'Status' }) ?? 'aktiv',
    emails: leseEmails(pruefer),
    telefone: leseTelefone(pruefer),
    anschrift: leseAnschrift(pruefer),
  };
}

export function leseKundenEingabe(eingabe: unknown, isVersionPflicht: boolean): KundenEingabe {
  const pruefer = new Pruefer(eingabe, ERLAUBTE_FELDER);
  const daten = leseKundenDaten(pruefer);
  const version = isVersionPflicht
    ? pruefer.text('version', { isPflicht: true, maxLaenge: VERSION_MAX_LAENGE, name: 'Version' })
    : null;
  const isDublettePruefungBestaetigt = pruefer.wahrheitswert('dublettenBestaetigt');
  if (pruefer.fehler.length === 0) {
    nurFehler(pruefeKunde(daten)).forEach((meldung) => pruefer.melde(meldung.feld ?? 'allgemein', meldung.text));
  }
  pruefer.pruefe();
  return { daten, version, isDublettePruefungBestaetigt };
}
