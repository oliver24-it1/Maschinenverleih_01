import type { TelefonArt } from '../import/parser/kontakt.ts';

export const KUNDENTYPEN = ['privat', 'unternehmen'] as const;
export const KUNDENSTATUS = ['aktiv', 'gesperrt'] as const;

export type Kundentyp = (typeof KUNDENTYPEN)[number];
export type Kundenstatus = (typeof KUNDENSTATUS)[number];

export interface KundenAnschrift {
  strasse: string;
  hausnummer: string;
  adresszusatz: string | null;
  plz: string;
  ort: string;
}

export interface KundenTelefon {
  telefon: string;
  art: TelefonArt;
}

export interface KundenDaten {
  kundentyp: Kundentyp;
  firmenname: string | null;
  vorname: string | null;
  nachname: string | null;
  ustIdnr: string | null;
  kundeSeit: string | null;
  beschreibung: string | null;
  status: Kundenstatus;
  emails: string[];
  telefone: KundenTelefon[];
  anschrift: KundenAnschrift | null;
}

export interface Kunde extends KundenDaten {
  id: string;
  kundennummer: string;
  version: string;
  erstelltAm: string;
}

export interface KundenListenEintrag {
  id: string;
  kundennummer: string;
  kundentyp: string;
  name: string;
  ansprechpartner: string | null;
  email: string | null;
  telefon: string | null;
  ort: string | null;
  status: string;
}

export interface KundenSuche {
  suchbegriff: string | null;
  kundentyp: Kundentyp | null;
  status: Kundenstatus | null;
  seite: number;
  proSeite: number;
}

export const KUNDE_MAX_LAENGE = {
  firmenname: 200,
  vorname: 100,
  nachname: 100,
  beschreibung: 200,
  ustIdnr: 20,
  ustIdnrEingabe: 30,
  email: 254,
  telefonEingabe: 40,
  strasse: 150,
  hausnummer: 20,
  adresszusatz: 150,
  plz: 5,
  ort: 100,
  empfaenger: 200,
} as const;

export const KUNDENNUMMER_FORMAT = /^K-\d{4,10}$/;
export const MAX_KONTAKTE_JE_ART = 10;
