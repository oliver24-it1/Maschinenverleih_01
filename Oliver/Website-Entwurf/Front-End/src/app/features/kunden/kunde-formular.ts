import { FormArray, FormControl, FormGroup } from '@angular/forms';

import {
  Kunde,
  KundeEingabe,
  Kundenstatus,
  Kundentyp,
  Telefon,
  TelefonArt,
} from '../../core/api/api.typen';

const DEUTSCHE_LAENDERVORWAHL = '+49';
const INLAENDISCHE_VORWAHL = '0';
const STANDARD_TELEFONART: TelefonArt = 'festnetz';

export type TelefonGruppe = FormGroup<{
  telefon: FormControl<string>;
  art: FormControl<TelefonArt>;
}>;

function textFeld(wert = ''): FormControl<string> {
  return new FormControl(wert, { nonNullable: true });
}

function textOderNull(text: string): string | null {
  return text.trim() || null;
}

// Gespeichert wird +492025551234; zum Bearbeiten ist die Inlandsschreibweise 02025551234 vertrauter.
function telefonZumBearbeiten(telefon: string): string {
  return telefon.startsWith(DEUTSCHE_LAENDERVORWAHL)
    ? INLAENDISCHE_VORWAHL + telefon.slice(DEUTSCHE_LAENDERVORWAHL.length)
    : telefon;
}

export function erstelleEmailFeld(email = ''): FormControl<string> {
  return textFeld(email);
}

export function erstelleTelefonGruppe(
  telefon = '',
  art: TelefonArt = STANDARD_TELEFONART,
): TelefonGruppe {
  return new FormGroup({
    telefon: textFeld(telefon),
    art: new FormControl<TelefonArt>(art, { nonNullable: true }),
  });
}

export function erstelleKundenFormular() {
  return new FormGroup({
    kundentyp: new FormControl<Kundentyp>('unternehmen', { nonNullable: true }),
    firmenname: textFeld(),
    vorname: textFeld(),
    nachname: textFeld(),
    ustIdnr: textFeld(),
    kundeSeit: textFeld(),
    beschreibung: textFeld(),
    status: new FormControl<Kundenstatus>('aktiv', { nonNullable: true }),
    emails: new FormArray([erstelleEmailFeld()]),
    telefone: new FormArray([erstelleTelefonGruppe()]),
    anschrift: new FormGroup({
      strasse: textFeld(),
      hausnummer: textFeld(),
      adresszusatz: textFeld(),
      plz: textFeld(),
      ort: textFeld(),
    }),
  });
}

export type KundenFormular = ReturnType<typeof erstelleKundenFormular>;
type KundenFormularwerte = ReturnType<KundenFormular['getRawValue']>;

function ausgefuellteTelefone(telefone: KundenFormularwerte['telefone']): Telefon[] {
  return telefone
    .filter((eintrag) => eintrag.telefon.trim())
    .map((eintrag) => ({ telefon: eintrag.telefon.trim(), art: eintrag.art }));
}

export function alsKundeEingabe(werte: KundenFormularwerte): KundeEingabe {
  const { anschrift } = werte;
  const isUnternehmen = werte.kundentyp === 'unternehmen';
  return {
    kundentyp: werte.kundentyp,
    firmenname: isUnternehmen ? textOderNull(werte.firmenname) : null,
    vorname: textOderNull(werte.vorname),
    nachname: textOderNull(werte.nachname),
    ustIdnr: textOderNull(werte.ustIdnr),
    kundeSeit: textOderNull(werte.kundeSeit),
    beschreibung: textOderNull(werte.beschreibung),
    status: werte.status,
    emails: werte.emails.map((email) => email.trim()).filter(Boolean),
    telefone: ausgefuellteTelefone(werte.telefone),
    anschrift: {
      strasse: anschrift.strasse.trim(),
      hausnummer: anschrift.hausnummer.trim(),
      adresszusatz: textOderNull(anschrift.adresszusatz),
      plz: anschrift.plz.trim(),
      ort: anschrift.ort.trim(),
    },
  };
}

function setzeEmails(formular: KundenFormular, emails: string[]): void {
  const felder = formular.controls.emails;
  felder.clear();
  const anzuzeigendeEmails = emails.length ? emails : [''];
  anzuzeigendeEmails.forEach((email) => felder.push(erstelleEmailFeld(email)));
}

function setzeTelefone(formular: KundenFormular, telefone: Telefon[]): void {
  const gruppen = formular.controls.telefone;
  gruppen.clear();
  if (telefone.length === 0) gruppen.push(erstelleTelefonGruppe());
  telefone.forEach(({ telefon, art }) =>
    gruppen.push(erstelleTelefonGruppe(telefonZumBearbeiten(telefon), art)),
  );
}

export function uebertrageKundeInFormular(formular: KundenFormular, kunde: Kunde): void {
  setzeEmails(formular, kunde.emails);
  setzeTelefone(formular, kunde.telefone);
  formular.patchValue({
    kundentyp: kunde.kundentyp,
    firmenname: kunde.firmenname ?? '',
    vorname: kunde.vorname ?? '',
    nachname: kunde.nachname ?? '',
    ustIdnr: kunde.ustIdnr ?? '',
    kundeSeit: kunde.kundeSeit ?? '',
    beschreibung: kunde.beschreibung ?? '',
    status: kunde.status,
    anschrift: {
      strasse: kunde.anschrift?.strasse ?? '',
      hausnummer: kunde.anschrift?.hausnummer ?? '',
      adresszusatz: kunde.anschrift?.adresszusatz ?? '',
      plz: kunde.anschrift?.plz ?? '',
      ort: kunde.anschrift?.ort ?? '',
    },
  });
}
