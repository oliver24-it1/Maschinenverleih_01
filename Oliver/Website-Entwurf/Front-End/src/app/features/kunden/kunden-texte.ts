import { Kundenstatus, Kundentyp, TelefonArt } from '../../core/api/api.typen';

export const KUNDENTYP_TEXT: Record<Kundentyp, string> = {
  unternehmen: 'Unternehmen',
  privat: 'Privat',
};

export const KUNDENSTATUS_TEXT: Record<Kundenstatus, string> = {
  aktiv: 'Aktiv',
  gesperrt: 'Gesperrt',
};

export const TELEFONART_TEXT: Record<TelefonArt, string> = {
  festnetz: 'Festnetz',
  mobil: 'Mobil',
  fax: 'Fax',
  privat: 'Privat',
};

export const MAX_KONTAKTE_JE_ART = 10;

export const KUNDE_MAX_LAENGE = {
  firmenname: 200,
  vorname: 100,
  nachname: 100,
  ustIdnr: 30,
  beschreibung: 200,
  email: 254,
  telefon: 40,
  suche: 100,
} as const;

export interface AnschriftFeld {
  name: 'strasse' | 'hausnummer' | 'adresszusatz' | 'plz' | 'ort';
  beschriftung: string;
  spaltenklasse: string;
  maxLaenge: number;
  autocomplete: string;
  isPflicht: boolean;
}

export const ANSCHRIFT_FELDER: readonly AnschriftFeld[] = [
  {
    name: 'strasse',
    beschriftung: 'Straße',
    spaltenklasse: 'md:col-span-4',
    maxLaenge: 150,
    autocomplete: 'address-line1',
    isPflicht: true,
  },
  {
    name: 'hausnummer',
    beschriftung: 'Hausnummer',
    spaltenklasse: 'md:col-span-2',
    maxLaenge: 20,
    autocomplete: 'off',
    isPflicht: true,
  },
  {
    name: 'adresszusatz',
    beschriftung: 'Adresszusatz',
    spaltenklasse: 'md:col-span-6',
    maxLaenge: 150,
    autocomplete: 'address-line2',
    isPflicht: false,
  },
  {
    name: 'plz',
    beschriftung: 'PLZ',
    spaltenklasse: 'md:col-span-2',
    maxLaenge: 5,
    autocomplete: 'postal-code',
    isPflicht: true,
  },
  {
    name: 'ort',
    beschriftung: 'Ort',
    spaltenklasse: 'md:col-span-4',
    maxLaenge: 100,
    autocomplete: 'address-level2',
    isPflicht: true,
  },
];
