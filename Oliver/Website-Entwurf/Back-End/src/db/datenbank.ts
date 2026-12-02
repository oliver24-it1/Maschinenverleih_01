import fs from 'node:fs/promises';
import path from 'node:path';
import { PGlite, type Transaction } from '@electric-sql/pglite';

export type Aenderungsquelle = 'formular' | 'import' | 'system';

export interface Aenderungskontext {
  akteurId: string;
  quelle: Aenderungsquelle;
  importLaufId?: string | null;
}

export interface Abfrager {
  abfrage<T = Record<string, unknown>>(sql: string, parameter?: unknown[]): Promise<T[]>;
  eine<T = Record<string, unknown>>(sql: string, parameter?: unknown[]): Promise<T | undefined>;
}

const MIGRATIONSDATEI = /^\d+_.+\.sql$/;

class TransaktionsAbfrager implements Abfrager {
  private readonly transaktion: Transaction;

  constructor(transaktion: Transaction) {
    this.transaktion = transaktion;
  }

  async abfrage<T>(sql: string, parameter: unknown[] = []): Promise<T[]> {
    return (await this.transaktion.query<T>(sql, parameter)).rows;
  }

  async eine<T>(sql: string, parameter: unknown[] = []): Promise<T | undefined> {
    return (await this.abfrage<T>(sql, parameter))[0];
  }
}

export class Datenbank implements Abfrager {
  private readonly pglite: PGlite;

  private constructor(pglite: PGlite) {
    this.pglite = pglite;
  }

  static async oeffne(datenverzeichnis: string | null, sqlVerzeichnis: string): Promise<Datenbank> {
    if (datenverzeichnis) await fs.mkdir(datenverzeichnis, { recursive: true });
    const pglite = datenverzeichnis ? await PGlite.create(datenverzeichnis) : await PGlite.create();
    const datenbank = new Datenbank(pglite);
    await datenbank.migriere(sqlVerzeichnis);
    return datenbank;
  }

  async abfrage<T = Record<string, unknown>>(sql: string, parameter: unknown[] = []): Promise<T[]> {
    return (await this.pglite.query<T>(sql, parameter)).rows;
  }

  async eine<T = Record<string, unknown>>(sql: string, parameter: unknown[] = []): Promise<T | undefined> {
    return (await this.abfrage<T>(sql, parameter))[0];
  }

  async transaktion<T>(kontext: Aenderungskontext, arbeit: (abfrager: Abfrager) => Promise<T>): Promise<T> {
    return this.pglite.transaction(async (transaktion) => {
      // Die Audit-Trigger lesen Akteur, Quelle und Importlauf aus diesen transaktionslokalen Einstellungen.
      await transaktion.query(
        `SELECT set_config('app.akteur_id', $1, true),
                set_config('app.quelle', $2, true),
                set_config('app.import_lauf_id', $3, true)`,
        [kontext.akteurId, kontext.quelle, kontext.importLaufId ?? ''],
      );
      return arbeit(new TransaktionsAbfrager(transaktion));
    });
  }

  async schliesse(): Promise<void> {
    await this.pglite.close();
  }

  private async migriere(sqlVerzeichnis: string): Promise<void> {
    await this.pglite.exec(`CREATE TABLE IF NOT EXISTS schema_migration (
      datei varchar(200) PRIMARY KEY,
      ausgefuehrt_am timestamptz NOT NULL DEFAULT now()
    )`);
    const erledigteDateien = await this.erledigteMigrationen();
    const alleDateien = (await fs.readdir(sqlVerzeichnis)).filter((datei) => MIGRATIONSDATEI.test(datei)).sort();
    const offeneDateien = alleDateien.filter((datei) => !erledigteDateien.has(datei));
    for (const datei of offeneDateien) {
      await this.fuehreMigrationAus(path.join(sqlVerzeichnis, datei), datei);
    }
  }

  private async erledigteMigrationen(): Promise<Set<string>> {
    const zeilen = await this.abfrage<{ datei: string }>('SELECT datei FROM schema_migration');
    return new Set(zeilen.map((zeile) => zeile.datei));
  }

  private async fuehreMigrationAus(dateipfad: string, datei: string): Promise<void> {
    const sql = await fs.readFile(dateipfad, 'utf8');
    await this.pglite.transaction(async (transaktion) => {
      await transaktion.exec(sql);
      await transaktion.query('INSERT INTO schema_migration (datei) VALUES ($1)', [datei]);
    });
  }
}

export function likeMuster(suchtext: string): string {
  const maskiert = suchtext.replace(/[\\%_]/g, (zeichen) => `\\${zeichen}`);
  return `%${maskiert}%`;
}
