import type { Abfrager } from '../db/datenbank.ts';
import type { Aenderungsquelle } from '../db/datenbank.ts';
import { type Seite, type Seitenparameter, SqlFilter } from '../gemeinsam/seiten.ts';

export interface AuditEintrag {
  id: string;
  zeitpunkt: string;
  akteur: string | null;
  aktion: string;
  tabellenname: string;
  datensatzId: string;
  alteWerte: Record<string, unknown> | null;
  neueWerte: Record<string, unknown> | null;
  quelle: string | null;
  importLaufId: string | null;
}

export interface ImportLaufUebersicht {
  id: string;
  art: string;
  dateiname: string;
  tabellenblatt: string;
  zeitpunkt: string;
  gestartetVon: string;
  anzahlZeilen: number;
  anzahlNeu: number;
  anzahlVorhanden: number;
  anzahlDubletten: number;
  anzahlFehler: number;
  inhaltSha256: string;
}

export interface ImportLaufDetail extends ImportLaufUebersicht {
  protokoll: unknown;
}

export const PROTOKOLLIERTE_TABELLEN = [
  'kunde', 'Email', 'Telefon', 'adresse', 'kunde_adresse', 'hersteller', 'maschinenmodell', 'maschine', 'wartung', 'garantie', 'profil',
] as const;
export type ProtokollierteTabelle = (typeof PROTOKOLLIERTE_TABELLEN)[number];
export const AENDERUNGSQUELLEN: readonly Aenderungsquelle[] = ['formular', 'import', 'system'];

export interface AuditSuche extends Seitenparameter {
  tabelle: ProtokollierteTabelle | null;
  quelle: Aenderungsquelle | null;
}

const MAX_HISTORIENEINTRAEGE = 500;
const MAX_IMPORTLAEUFE = 200;

const AUDIT_SPALTEN = `
  a.id::text, a.zeitpunkt::text, coalesce(p.anzeigename, 'System') AS akteur, a.aktion::text, a.tabellenname,
  a.datensatz_id AS "datensatzId", a.alte_werte AS "alteWerte", a.neue_werte AS "neueWerte", a.quelle,
  a.import_lauf_id::text AS "importLaufId"`;
const AUDIT_MIT_AKTEUR = 'FROM audit_log a LEFT JOIN profil p ON p.id = a.akteur_id';

const IMPORTLAUF_SPALTEN = `
  l.id::text, l.art, l.dateiname, l.tabellenblatt, l.zeitpunkt::text, coalesce(p.anzeigename, 'System') AS "gestartetVon",
  l.anzahl_zeilen AS "anzahlZeilen", l.anzahl_neu AS "anzahlNeu", l.anzahl_vorhanden AS "anzahlVorhanden",
  l.anzahl_dubletten AS "anzahlDubletten", l.anzahl_fehler AS "anzahlFehler", l.inhalt_sha256 AS "inhaltSha256"`;
const IMPORTLAUF_MIT_AKTEUR = 'FROM import_lauf l LEFT JOIN profil p ON p.id = l.gestartet_von';

export class AuditRepository {
  private readonly datenbank: Abfrager;

  constructor(datenbank: Abfrager) {
    this.datenbank = datenbank;
  }

  kundenHistorie(kundeId: string): Promise<AuditEintrag[]> {
    return this.datenbank.abfrage<AuditEintrag>(
      `SELECT ${AUDIT_SPALTEN} ${AUDIT_MIT_AKTEUR}
        WHERE (a.tabellenname = 'kunde' AND a.datensatz_id = $1)
           OR (a.tabellenname IN ('Email', 'Telefon', 'Mahnung') AND coalesce(a.neue_werte, a.alte_werte) ->> 'kunde_ID' = $1)
           OR (a.tabellenname = 'kunde_adresse' AND coalesce(a.neue_werte, a.alte_werte) ->> 'kunde_id' = $1)
           OR (a.tabellenname = 'adresse' AND a.datensatz_id IN (SELECT adresse_id::text FROM kunde_adresse WHERE kunde_id = $1::bigint))
        ORDER BY a.id DESC LIMIT ${MAX_HISTORIENEINTRAEGE}`,
      [kundeId],
    );
  }

  maschinenHistorie(maschineId: string): Promise<AuditEintrag[]> {
    return this.datenbank.abfrage<AuditEintrag>(
      `SELECT ${AUDIT_SPALTEN} ${AUDIT_MIT_AKTEUR}
        WHERE (a.tabellenname = 'maschine' AND a.datensatz_id = $1)
           OR (a.tabellenname IN ('wartung', 'garantie') AND coalesce(a.neue_werte, a.alte_werte) ->> 'maschine_id' = $1)
           OR (a.tabellenname = 'maschinenmodell'
               AND a.datensatz_id = (SELECT maschinenmodell_id::text FROM maschine WHERE id = $1::bigint))
        ORDER BY a.id DESC LIMIT ${MAX_HISTORIENEINTRAEGE}`,
      [maschineId],
    );
  }

  async liste(suche: AuditSuche): Promise<Seite<AuditEintrag>> {
    const filter = new SqlFilter();
    if (suche.tabelle) filter.fuegeBedingungHinzu(`a.tabellenname = ${filter.fuegeParameterHinzu(suche.tabelle)}`);
    if (suche.quelle) filter.fuegeBedingungHinzu(`a.quelle = ${filter.fuegeParameterHinzu(suche.quelle)}`);
    const anzahl = await this.datenbank.eine<{ anzahl: number }>(
      `SELECT count(*)::int AS anzahl FROM audit_log a ${filter.where}`,
      filter.parameter,
    );
    const { limit, offset, parameter } = filter.seitenParameter(suche);
    const eintraege = await this.datenbank.abfrage<AuditEintrag>(
      `SELECT ${AUDIT_SPALTEN} ${AUDIT_MIT_AKTEUR} ${filter.where} ORDER BY a.id DESC LIMIT ${limit} OFFSET ${offset}`,
      parameter,
    );
    return { eintraege, gesamt: anzahl?.anzahl ?? 0 };
  }

  importLaeufe(): Promise<ImportLaufUebersicht[]> {
    return this.datenbank.abfrage<ImportLaufUebersicht>(
      `SELECT ${IMPORTLAUF_SPALTEN} ${IMPORTLAUF_MIT_AKTEUR} ORDER BY l.id DESC LIMIT ${MAX_IMPORTLAEUFE}`,
    );
  }

  importLauf(id: string): Promise<ImportLaufDetail | undefined> {
    return this.datenbank.eine<ImportLaufDetail>(
      `SELECT ${IMPORTLAUF_SPALTEN}, l.protokoll ${IMPORTLAUF_MIT_AKTEUR} WHERE l.id = $1`,
      [id],
    );
  }
}
