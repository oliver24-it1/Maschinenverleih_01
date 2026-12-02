import type { Abfrager } from '../db/datenbank.ts';
import type { Garantie, NeueGarantie, NeueWartung, Wartung } from './maschinen-typen.ts';

export class WartungRepository {
  private readonly datenbank: Abfrager;

  constructor(datenbank: Abfrager) {
    this.datenbank = datenbank;
  }

  async legeWartungAn(maschineId: string, wartung: NeueWartung): Promise<boolean> {
    const zeile = await this.datenbank.eine(
      `INSERT INTO wartung (maschine_id, art, status, geplant_fuer, durchgefuehrt_am, betriebsstunden, beschreibung,
                            kosten_brutto, naechste_faellig_am)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT DO NOTHING RETURNING id`,
      [maschineId, wartung.art, wartung.status, wartung.geplantFuer, wartung.durchgefuehrtAm, wartung.betriebsstunden,
        wartung.beschreibung, wartung.kostenBrutto, wartung.naechsteFaelligAm],
    );
    return zeile !== undefined;
  }

  async legeGarantieAn(maschineId: string, garantie: NeueGarantie): Promise<void> {
    await this.datenbank.abfrage(
      `INSERT INTO garantie (maschine_id, garantiegeber, beginn, ende, status, bedingungen)
       VALUES ($1, $2, $3, $4, $5::garantiestatus, $6)`,
      [maschineId, garantie.garantiegeber, garantie.beginn, garantie.ende, garantie.status, garantie.bedingungen],
    );
  }

  ladeWartungen(maschineId: string): Promise<Wartung[]> {
    return this.datenbank.abfrage<Wartung>(
      `SELECT id::text, art::text, status::text, to_char(durchgefuehrt_am, 'YYYY-MM-DD') AS "durchgefuehrtAm",
              to_char(geplant_fuer, 'YYYY-MM-DD') AS "geplantFuer", betriebsstunden::float8, beschreibung,
              kosten_brutto::float8 AS "kostenBrutto", to_char(naechste_faellig_am, 'YYYY-MM-DD') AS "naechsteFaelligAm"
         FROM wartung WHERE maschine_id = $1 ORDER BY coalesce(durchgefuehrt_am, geplant_fuer) DESC, id DESC`,
      [maschineId],
    );
  }

  ladeGarantien(maschineId: string): Promise<Garantie[]> {
    return this.datenbank.abfrage<Garantie>(
      `SELECT id::text, garantiegeber, to_char(beginn, 'YYYY-MM-DD') AS beginn, to_char(ende, 'YYYY-MM-DD') AS ende, status::text
         FROM garantie WHERE maschine_id = $1 ORDER BY ende DESC`,
      [maschineId],
    );
  }
}

const ISO_DATUM_LAENGE = 10;

export function berechneNaechsteWartung(wartungen: readonly Wartung[], intervallMonate: number): string | null {
  const letzte = wartungen.find((wartung) => wartung.status === 'abgeschlossen' && wartung.durchgefuehrtAm);
  if (!letzte?.durchgefuehrtAm) return null;
  if (letzte.naechsteFaelligAm) return letzte.naechsteFaelligAm;
  const faelligkeit = new Date(`${letzte.durchgefuehrtAm}T00:00:00Z`);
  faelligkeit.setUTCMonth(faelligkeit.getUTCMonth() + intervallMonate);
  return faelligkeit.toISOString().slice(0, ISO_DATUM_LAENGE);
}
