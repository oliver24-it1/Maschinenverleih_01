import { type Abfrager, likeMuster } from '../db/datenbank.ts';
import { type Seite, SqlFilter } from '../gemeinsam/seiten.ts';
import { formatiereInventarnummer } from '../import/parser/geraet.ts';
import type { Maschine, MaschinenDaten, MaschinenListenEintrag, MaschinenSuche } from './maschinen-typen.ts';
import { ModellRepository } from './modell-repository.ts';
import { berechneNaechsteWartung, WartungRepository } from './wartung-repository.ts';

interface MaschinenZeile extends MaschinenDaten {
  id: string;
  modellId: string;
  version: string;
}

const MASCHINEN_TABELLEN = `
  FROM maschine m
  JOIN maschinenmodell mm ON mm.id = m.maschinenmodell_id
  JOIN hersteller h ON h.id = mm.hersteller_id`;

const LETZTE_WARTUNG = `
  LEFT JOIN LATERAL (
    SELECT w.durchgefuehrt_am AS datum, w.naechste_faellig_am AS naechste FROM wartung w
     WHERE w.maschine_id = m.id AND w.status = 'abgeschlossen'
     ORDER BY w.durchgefuehrt_am DESC, w.id DESC LIMIT 1) lw ON true`;

const LISTEN_SPALTEN = `
  m.id::text, m.inventarnummer, mm.bezeichnung AS typ, h.name AS hersteller, mm.herstellermodellnummer AS modell,
  m.baujahr, m.betriebsstunden::float8, m.status::text, mm.wartungsintervall_monate AS "wartungsintervallMonate",
  to_char(lw.datum, 'YYYY-MM-DD') AS "letzteWartung",
  to_char(coalesce(lw.naechste, (lw.datum + make_interval(months => mm.wartungsintervall_monate))::date), 'YYYY-MM-DD') AS "naechsteFaellig"`;

function maschinenWerte(maschine: MaschinenDaten): unknown[] {
  return [
    maschine.inventarnummer, maschine.seriennummer, maschine.baujahr, maschine.anschaffungsdatum,
    maschine.anschaffungspreisNetto, maschine.status, maschine.betriebsstunden, maschine.ausgemustertAm, maschine.notiz,
  ];
}

function baueSuchfilter(suche: MaschinenSuche): SqlFilter {
  const filter = new SqlFilter();
  if (suche.status) filter.fuegeBedingungHinzu(`m.status = ${filter.fuegeParameterHinzu(suche.status)}::maschinenstatus`);
  if (suche.modellId) filter.fuegeBedingungHinzu(`m.maschinenmodell_id = ${filter.fuegeParameterHinzu(suche.modellId)}`);
  if (suche.suchbegriff) {
    const muster = filter.fuegeParameterHinzu(likeMuster(suche.suchbegriff));
    filter.fuegeBedingungHinzu(`(m.inventarnummer ILIKE ${muster} OR m.seriennummer ILIKE ${muster}
      OR mm.bezeichnung ILIKE ${muster} OR mm.herstellermodellnummer ILIKE ${muster}
      OR h.name ILIKE ${muster} OR m.notiz ILIKE ${muster})`);
  }
  return filter;
}

export class MaschinenRepository {
  private readonly datenbank: Abfrager;
  private readonly modelle: ModellRepository;
  private readonly wartungen: WartungRepository;

  constructor(datenbank: Abfrager) {
    this.datenbank = datenbank;
    this.modelle = new ModellRepository(datenbank);
    this.wartungen = new WartungRepository(datenbank);
  }

  async vorhandeneInventarnummern(inventarnummern: string[]): Promise<Set<string>> {
    if (inventarnummern.length === 0) return new Set();
    const zeilen = await this.datenbank.abfrage<{ inventarnummer: string }>(
      'SELECT inventarnummer FROM maschine WHERE inventarnummer = ANY($1::text[])',
      [inventarnummern],
    );
    return new Set(zeilen.map(({ inventarnummer }) => inventarnummer));
  }

  async naechsteInventarnummer(): Promise<string> {
    for (;;) {
      const zeile = await this.datenbank.eine<{ nummer: string }>(
        `UPDATE nummernkreis SET letzte_nummer = GREATEST(letzte_nummer,
           COALESCE((SELECT max(substring(inventarnummer FROM 3)::bigint) FROM maschine), 0)) + 1
          WHERE schluessel = 'maschine' RETURNING letzte_nummer::text AS nummer`,
      );
      if (!zeile) throw new Error('Nummernkreis „maschine“ fehlt.');
      const inventarnummer = formatiereInventarnummer(zeile.nummer);
      if (!(await this.findeIdZuInventarnummer(inventarnummer))) return inventarnummer;
    }
  }

  async hebeNummernkreisAn(): Promise<void> {
    await this.datenbank.abfrage(
      `UPDATE nummernkreis SET letzte_nummer = GREATEST(letzte_nummer,
         COALESCE((SELECT max(substring(inventarnummer FROM 3)::bigint) FROM maschine), 0))
       WHERE schluessel = 'maschine'`,
    );
  }

  async findeIdZuInventarnummer(inventarnummer: string): Promise<string | null> {
    const zeile = await this.datenbank.eine<{ id: string }>('SELECT id::text FROM maschine WHERE inventarnummer = $1', [inventarnummer]);
    return zeile?.id ?? null;
  }

  findeMitSeriennummer(modellId: string, seriennummer: string): Promise<{ id: string; inventarnummer: string } | undefined> {
    return this.datenbank.eine(
      'SELECT id::text, inventarnummer FROM maschine WHERE maschinenmodell_id = $1 AND seriennummer = $2',
      [modellId, seriennummer],
    );
  }

  async legeAn(modellId: string, maschine: MaschinenDaten): Promise<string> {
    const zeile = await this.datenbank.eine<{ id: string }>(
      `INSERT INTO maschine (maschinenmodell_id, inventarnummer, seriennummer, baujahr, anschaffungsdatum,
                             anschaffungspreis_netto, status, betriebsstunden, ausgemustert_am, notiz)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id::text`,
      [modellId, ...maschinenWerte(maschine)],
    );
    if (!zeile) throw new Error('Maschine konnte nicht angelegt werden.');
    return zeile.id;
  }

  async aktualisiere(id: string, version: string, modellId: string, maschine: MaschinenDaten): Promise<boolean> {
    const zeile = await this.datenbank.eine(
      `UPDATE maschine SET maschinenmodell_id = $3, inventarnummer = $4, seriennummer = $5, baujahr = $6,
              anschaffungsdatum = $7, anschaffungspreis_netto = $8, status = $9, betriebsstunden = $10,
              ausgemustert_am = $11, notiz = $12
        WHERE id = $1 AND updated_at::text = $2 RETURNING id`,
      [id, version, modellId, ...maschinenWerte(maschine)],
    );
    return zeile !== undefined;
  }

  async lade(id: string): Promise<Maschine | null> {
    const zeile = await this.datenbank.eine<MaschinenZeile>(
      `SELECT id::text, inventarnummer, maschinenmodell_id::text AS "modellId", seriennummer, baujahr,
              to_char(anschaffungsdatum, 'YYYY-MM-DD') AS anschaffungsdatum,
              anschaffungspreis_netto::float8 AS "anschaffungspreisNetto", status::text, betriebsstunden::float8,
              to_char(ausgemustert_am, 'YYYY-MM-DD') AS "ausgemustertAm", notiz, updated_at::text AS version
         FROM maschine WHERE id = $1`,
      [id],
    );
    if (!zeile) return null;
    const { modellId, ...maschine } = zeile;
    const modell = await this.modelle.lade(modellId);
    if (!modell) return null;
    const wartungen = await this.wartungen.ladeWartungen(id);
    const garantien = await this.wartungen.ladeGarantien(id);
    const naechsteWartung = berechneNaechsteWartung(wartungen, modell.wartungsintervallMonate);
    return { ...maschine, modell, wartungen, garantien, naechsteWartung };
  }

  async suche(suche: MaschinenSuche): Promise<Seite<MaschinenListenEintrag>> {
    const filter = baueSuchfilter(suche);
    const anzahl = await this.datenbank.eine<{ anzahl: number }>(
      `SELECT count(*)::int AS anzahl ${MASCHINEN_TABELLEN} ${filter.where}`,
      filter.parameter,
    );
    const { limit, offset, parameter } = filter.seitenParameter(suche);
    const eintraege = await this.datenbank.abfrage<MaschinenListenEintrag>(
      `SELECT ${LISTEN_SPALTEN} ${MASCHINEN_TABELLEN} ${LETZTE_WARTUNG} ${filter.where}
        ORDER BY m.inventarnummer LIMIT ${limit} OFFSET ${offset}`,
      parameter,
    );
    return { eintraege, gesamt: anzahl?.anzahl ?? 0 };
  }
}
