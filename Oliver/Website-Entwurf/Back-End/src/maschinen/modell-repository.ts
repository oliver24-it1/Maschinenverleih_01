import type { Abfrager } from '../db/datenbank.ts';
import type { Modell, ModellDaten } from './maschinen-typen.ts';

const MODELL_SPALTEN = `
  mm.id::text, mm.hersteller_id::text AS "herstellerId", h.name AS hersteller, mm.herstellermodellnummer,
  mm.bezeichnung, mm.wartungsintervall_monate AS "wartungsintervallMonate", mm.updated_at::text AS version,
  (SELECT count(*)::int FROM maschine x WHERE x.maschinenmodell_id = mm.id) AS "anzahlMaschinen"`;
const MODELL_TABELLEN = 'FROM maschinenmodell mm JOIN hersteller h ON h.id = mm.hersteller_id';

export type ModellAenderung = Pick<ModellDaten, 'bezeichnung' | 'wartungsintervallMonate'>;

export function modellSchluessel(modell: Pick<ModellDaten, 'hersteller' | 'herstellermodellnummer'>): string {
  return `${modell.hersteller}|${modell.herstellermodellnummer}`.toLowerCase();
}

export class ModellRepository {
  private readonly datenbank: Abfrager;

  constructor(datenbank: Abfrager) {
    this.datenbank = datenbank;
  }

  async finde(hersteller: string, modellnummer: string): Promise<Modell | null> {
    const modell = await this.datenbank.eine<Modell>(
      `SELECT ${MODELL_SPALTEN} ${MODELL_TABELLEN}
        WHERE lower(h.name) = lower($1) AND lower(mm.herstellermodellnummer) = lower($2)`,
      [hersteller, modellnummer],
    );
    return modell ?? null;
  }

  async lade(id: string): Promise<Modell | null> {
    return (await this.datenbank.eine<Modell>(`SELECT ${MODELL_SPALTEN} ${MODELL_TABELLEN} WHERE mm.id = $1`, [id])) ?? null;
  }

  aktiveModelle(): Promise<Modell[]> {
    return this.datenbank.abfrage<Modell>(
      `SELECT ${MODELL_SPALTEN} ${MODELL_TABELLEN} WHERE mm.aktiv ORDER BY mm.bezeichnung, h.name, mm.herstellermodellnummer`,
    );
  }

  async legeAn(modell: ModellDaten): Promise<string> {
    const herstellerId = await this.findeOderLegeHerstellerAn(modell.hersteller);
    const zeile = await this.datenbank.eine<{ id: string }>(
      `INSERT INTO maschinenmodell (hersteller_id, herstellermodellnummer, bezeichnung, wartungsintervall_monate)
       VALUES ($1, $2, $3, $4) RETURNING id::text`,
      [herstellerId, modell.herstellermodellnummer, modell.bezeichnung, modell.wartungsintervallMonate],
    );
    if (!zeile) throw new Error('Modell konnte nicht angelegt werden.');
    return zeile.id;
  }

  async findeOderLegeAn(modell: ModellDaten): Promise<string> {
    const vorhanden = await this.finde(modell.hersteller, modell.herstellermodellnummer);
    return vorhanden?.id ?? this.legeAn(modell);
  }

  async aktualisiere(id: string, version: string, aenderung: ModellAenderung): Promise<boolean> {
    const zeile = await this.datenbank.eine(
      `UPDATE maschinenmodell SET bezeichnung = $3, wartungsintervall_monate = $4
        WHERE id = $1 AND updated_at::text = $2 RETURNING id`,
      [id, version, aenderung.bezeichnung, aenderung.wartungsintervallMonate],
    );
    return zeile !== undefined;
  }

  private async findeOderLegeHerstellerAn(name: string): Promise<string> {
    const vorhanden = await this.datenbank.eine<{ id: string }>('SELECT id::text FROM hersteller WHERE lower(name) = lower($1)', [name]);
    if (vorhanden) return vorhanden.id;
    const angelegt = await this.datenbank.eine<{ id: string }>('INSERT INTO hersteller (name) VALUES ($1) RETURNING id::text', [name]);
    if (!angelegt) throw new Error('Hersteller konnte nicht angelegt werden.');
    return angelegt.id;
  }
}
