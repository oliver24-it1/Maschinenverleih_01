import { Aenderungsquelle, AuditAktion, AuditEintrag } from '../core/api/api.typen';
import { LEERER_WERT } from './formatierung';

export interface GeaenderterWert {
  feld: string;
  alt: string;
  neu: string;
}

export const TABELLEN_TEXT: Record<string, string> = {
  kunde: 'Kunde',
  Email: 'E-Mail',
  Telefon: 'Telefon',
  adresse: 'Adresse',
  kunde_adresse: 'Adresszuordnung',
  maschine: 'Maschine',
  maschinenmodell: 'Modell',
  hersteller: 'Hersteller',
  wartung: 'Wartung',
  garantie: 'Garantie',
  profil: 'Benutzer',
};

export const AKTION_TEXT: Record<AuditAktion, string> = {
  insert: 'angelegt',
  update: 'geändert',
  delete: 'gelöscht',
};

export const QUELLE_TEXT: Record<Aenderungsquelle, string> = {
  formular: 'Formular',
  import: 'Import',
  system: 'System',
};

const TECHNISCHE_FELDER = new Set([
  'id',
  'created_at',
  'updated_at',
  'kunde_ID',
  'kunde_id',
  'maschine_id',
  'plz_ort_id',
  'adresse_id',
]);
const MAX_FELDER_KURZFASSUNG = 4;

export function tabellenText(tabelle: string): string {
  return TABELLEN_TEXT[tabelle] ?? tabelle;
}

export function quellenText(quelle: Aenderungsquelle | null): string {
  return QUELLE_TEXT[quelle ?? 'system'];
}

function alsText(wert: unknown): string {
  if (wert === null || wert === undefined || wert === '') return LEERER_WERT;
  return typeof wert === 'object' ? JSON.stringify(wert) : String(wert);
}

export function aktuellerWert(eintrag: AuditEintrag, wert: GeaenderterWert): string {
  return eintrag.aktion === 'insert' ? wert.neu : wert.alt;
}

function hasInhalt(eintrag: AuditEintrag, wert: GeaenderterWert): boolean {
  if (eintrag.aktion === 'update') return wert.alt !== LEERER_WERT || wert.neu !== LEERER_WERT;
  return aktuellerWert(eintrag, wert) !== LEERER_WERT;
}

export function geaenderteWerte(eintrag: AuditEintrag): GeaenderterWert[] {
  const alteWerte = eintrag.alteWerte ?? {};
  const neueWerte = eintrag.neueWerte ?? {};
  const felder = new Set([...Object.keys(alteWerte), ...Object.keys(neueWerte)]);
  return [...felder]
    .filter((feld) => !TECHNISCHE_FELDER.has(feld))
    .map((feld) => ({
      feld,
      alt: eintrag.aktion === 'insert' ? '' : alsText(alteWerte[feld]),
      neu: eintrag.aktion === 'delete' ? '' : alsText(neueWerte[feld]),
    }))
    .filter((wert) => hasInhalt(eintrag, wert));
}

export function kurzfassung(eintrag: AuditEintrag): string {
  return geaenderteWerte(eintrag)
    .slice(0, MAX_FELDER_KURZFASSUNG)
    .map((wert) =>
      eintrag.aktion === 'update'
        ? `${wert.feld}: ${wert.alt} → ${wert.neu}`
        : `${wert.feld}: ${aktuellerWert(eintrag, wert)}`,
    )
    .join(' · ');
}
