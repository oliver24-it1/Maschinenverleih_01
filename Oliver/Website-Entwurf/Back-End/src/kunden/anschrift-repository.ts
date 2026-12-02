import type { Abfrager } from '../db/datenbank.ts';
import type { KundenAnschrift } from './kunden-typen.ts';

const RECHNUNGSANSCHRIFT_ABFRAGE = `
  SELECT a.strasse, a.hausnummer, a.adresszusatz, p.plz, o.ort_ortsteil AS ort
    FROM kunde_adresse ka
    JOIN adresse a ON a.id = ka.adresse_id
    JOIN plz_ort_id po ON po.id = a.plz_ort_id
    JOIN plz p ON p.id = po.plz_id
    JOIN ort o ON o.id = po.ort_id
   WHERE ka.kunde_id = $1 AND ka.verwendung = 'rechnung' AND ka.ist_standard
   ORDER BY ka.id DESC LIMIT 1`;

export function isGleicheAnschrift(bisher: KundenAnschrift | null, neu: KundenAnschrift): boolean {
  if (!bisher) return false;
  return bisher.strasse === neu.strasse
    && bisher.hausnummer === neu.hausnummer
    && (bisher.adresszusatz ?? null) === (neu.adresszusatz ?? null)
    && bisher.plz === neu.plz
    && bisher.ort === neu.ort;
}

export class AnschriftRepository {
  private readonly datenbank: Abfrager;

  constructor(datenbank: Abfrager) {
    this.datenbank = datenbank;
  }

  async ladeRechnungsanschrift(kundeId: string): Promise<KundenAnschrift | null> {
    return (await this.datenbank.eine<KundenAnschrift>(RECHNUNGSANSCHRIFT_ABFRAGE, [kundeId])) ?? null;
  }

  // adresse ist append-only: Eine geänderte Anschrift wird neu angelegt, die alte bleibt für Dokumente erhalten.
  async setzeRechnungsanschrift(kundeId: string, empfaenger: string, anschrift: KundenAnschrift): Promise<void> {
    const plzOrtId = await this.findeOderLegePlzOrtAn(anschrift.plz, anschrift.ort);
    const adresse = await this.datenbank.eine<{ id: string }>(
      `INSERT INTO adresse (empfaenger, strasse, hausnummer, adresszusatz, plz_ort_id)
       VALUES ($1, $2, $3, $4, $5) RETURNING id::text`,
      [empfaenger, anschrift.strasse, anschrift.hausnummer, anschrift.adresszusatz, plzOrtId],
    );
    await this.datenbank.abfrage(
      `UPDATE kunde_adresse SET ist_standard = false
        WHERE kunde_id = $1 AND verwendung = 'rechnung' AND ist_standard`,
      [kundeId],
    );
    await this.datenbank.abfrage(
      `INSERT INTO kunde_adresse (kunde_id, adresse_id, verwendung, ist_standard) VALUES ($1, $2, 'rechnung', true)`,
      [kundeId, adresse?.id],
    );
  }

  private async findeOderLegePlzOrtAn(plz: string, ort: string): Promise<number> {
    const plzId = await this.findeOderLegeAn('SELECT id FROM plz WHERE plz = $1', 'INSERT INTO plz (plz) VALUES ($1) RETURNING id', [plz]);
    const ortId = await this.findeOderLegeAn(
      'SELECT id FROM ort WHERE lower(ort_ortsteil) = lower($1)',
      'INSERT INTO ort (ort_ortsteil) VALUES ($1) RETURNING id',
      [ort],
    );
    return this.findeOderLegeAn(
      'SELECT id FROM plz_ort_id WHERE plz_id = $1 AND ort_id = $2',
      'INSERT INTO plz_ort_id (plz_id, ort_id) VALUES ($1, $2) RETURNING id',
      [plzId, ortId],
    );
  }

  private async findeOderLegeAn(suche: string, anlage: string, parameter: unknown[]): Promise<number> {
    const vorhanden = await this.datenbank.eine<{ id: number }>(suche, parameter);
    if (vorhanden) return vorhanden.id;
    const angelegt = await this.datenbank.eine<{ id: number }>(anlage, parameter);
    if (!angelegt) throw new Error('Datensatz konnte nicht angelegt werden.');
    return angelegt.id;
  }
}
