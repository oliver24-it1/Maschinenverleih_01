import type { Kundentyp } from '../../kunden/kunden-typen.ts';
import type { SpaltenDefinition } from '../spalten-zuordnung.ts';

export type KundenFeld = 'kundennummer' | 'name' | 'anschrift' | 'telefon' | 'email' | 'kundentyp' | 'kundeSeit' | 'anmerkung';

export const KUNDEN_FELDER: readonly KundenFeld[] = [
  'kundennummer', 'name', 'anschrift', 'telefon', 'email', 'kundentyp', 'kundeSeit', 'anmerkung',
];

export const KUNDEN_SPALTEN: SpaltenDefinition<KundenFeld>[] = [
  { feld: 'kundennummer', bezeichnung: 'Kundennummer', aliase: ['kdnr', 'kundennummer', 'kundennr', 'kdnummer'], isPflicht: true },
  {
    feld: 'name',
    bezeichnung: 'Name / Firma + Ansprechpartner',
    aliase: ['kundeansprechpartner', 'kunde', 'name', 'firma', 'kundenname'],
    isPflicht: true,
  },
  { feld: 'anschrift', bezeichnung: 'Anschrift', aliase: ['adresse', 'anschrift', 'rechnungsanschrift'], isPflicht: true },
  { feld: 'telefon', bezeichnung: 'Telefon', aliase: ['telefon', 'tel', 'telefonnummer'] },
  { feld: 'email', bezeichnung: 'E-Mail', aliase: ['email', 'emailadresse', 'mail'] },
  { feld: 'kundentyp', bezeichnung: 'Kundentyp', aliase: ['kundentyp', 'typ', 'kundenart'], isPflicht: true },
  { feld: 'kundeSeit', bezeichnung: 'Kunde seit', aliase: ['kundeseit'] },
  { feld: 'anmerkung', bezeichnung: 'Anmerkung → Beschreibung', aliase: ['anmerkung', 'bemerkung', 'notiz'] },
];

export const KUNDENTYP_SCHREIBWEISEN: Record<string, Kundentyp> = {
  privat: 'privat',
  privatkunde: 'privat',
  privatperson: 'privat',
  pk: 'privat',
  p: 'privat',
  gewerbe: 'unternehmen',
  gewerbekunde: 'unternehmen',
  gewerblich: 'unternehmen',
  firma: 'unternehmen',
  firmenkunde: 'unternehmen',
  unternehmen: 'unternehmen',
  geschaeftskunde: 'unternehmen',
  gk: 'unternehmen',
};
