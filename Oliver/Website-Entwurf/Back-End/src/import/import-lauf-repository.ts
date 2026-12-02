import type { Abfrager } from '../db/datenbank.ts';
import type { Analyse, ImportArt } from './analyse.ts';
import type { ImportTabelle } from './import-tabelle.ts';

export interface LaufStart {
  art: ImportArt;
  tabelle: ImportTabelle;
  inhaltSha256: string;
  gestartetVon: string;
  anzahlZeilen: number;
}

export interface LaufErgebnis {
  anzahlNeu: number;
  anzahlVorhanden: number;
  anzahlDubletten: number;
  anzahlFehler: number;
  protokoll: unknown;
}

export function protokollAus(analyse: Analyse<unknown>, uebernommeneZeilen: ReadonlySet<number>): unknown {
  return {
    hinweise: analyse.hinweise,
    spalten: analyse.spalten,
    zeilen: analyse.zeilen.map((zeile) => ({
      zeile: zeile.zeilennummer,
      status: zeile.status,
      uebernommen: uebernommeneZeilen.has(zeile.zeilennummer),
      schluessel: zeile.schluessel,
      anzeige: zeile.anzeige,
      meldungen: zeile.meldungen,
      dubletteVon: zeile.dubletteVon ?? null,
    })),
  };
}

export class ImportLaufRepository {
  private readonly datenbank: Abfrager;

  constructor(datenbank: Abfrager) {
    this.datenbank = datenbank;
  }

  // Die Laufnummer wird transaktionslokal gesetzt, damit jeder Audit-Eintrag auf diesen Importlauf verweist.
  async starte(lauf: LaufStart): Promise<string> {
    const zeile = await this.datenbank.eine<{ id: string }>(
      `INSERT INTO import_lauf (art, dateiname, tabellenblatt, inhalt_sha256, gestartet_von, anzahl_zeilen, anzahl_neu,
                                anzahl_vorhanden, anzahl_dubletten, anzahl_fehler, protokoll)
       VALUES ($1, $2, $3, $4, $5, $6, 0, 0, 0, 0, '{}') RETURNING id::text`,
      [lauf.art, lauf.tabelle.dateiname, lauf.tabelle.tabellenblatt, lauf.inhaltSha256, lauf.gestartetVon, lauf.anzahlZeilen],
    );
    if (!zeile) throw new Error('Importlauf konnte nicht angelegt werden.');
    await this.datenbank.abfrage("SELECT set_config('app.import_lauf_id', $1, true)", [zeile.id]);
    return zeile.id;
  }

  async schliesseAb(laufId: string, ergebnis: LaufErgebnis): Promise<void> {
    await this.datenbank.abfrage(
      `UPDATE import_lauf SET anzahl_neu = $2, anzahl_vorhanden = $3, anzahl_dubletten = $4, anzahl_fehler = $5, protokoll = $6
        WHERE id = $1`,
      [laufId, ergebnis.anzahlNeu, ergebnis.anzahlVorhanden, ergebnis.anzahlDubletten, ergebnis.anzahlFehler,
        JSON.stringify(ergebnis.protokoll)],
    );
  }
}
