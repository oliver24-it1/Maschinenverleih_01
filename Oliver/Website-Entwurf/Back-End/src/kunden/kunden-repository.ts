import { type Abfrager, likeMuster } from '../db/datenbank.ts';
import { type Seite, SqlFilter } from '../gemeinsam/seiten.ts';
import { anschriftSchluessel } from '../import/parser/anschrift.ts';
import { namensSchluessel, vollerName } from '../import/parser/name.ts';
import { AnschriftRepository, isGleicheAnschrift } from './anschrift-repository.ts';
import type { DublettenMerkmale } from './dubletten.ts';
import { KontaktRepository } from './kontakt-repository.ts';
import { empfaengerName } from './kunden-regeln.ts';
import type { Kunde, KundenDaten, KundenListenEintrag, KundenSuche } from './kunden-typen.ts';

export interface Vergleichskunde extends DublettenMerkmale {
  id: string;
  kundennummer: string;
  name: string;
  emails: Set<string>;
  telefone: Set<string>;
}

interface KundeZeile {
  id: string;
  kundennummer: string;
  kundentyp: KundenDaten['kundentyp'];
  firmenname: string | null;
  vorname: string | null;
  nachname: string | null;
  ust_idnr: string | null;
  kunde_seit: string | null;
  beschreibung: string | null;
  status: KundenDaten['status'];
  version: string;
  erstellt_am: string;
}

interface VergleichsZeile {
  id: string;
  kundennummer: string;
  firmenname: string | null;
  vorname: string | null;
  nachname: string | null;
  strasse: string | null;
  hausnummer: string | null;
  plz: string | null;
  emails: string[] | null;
  telefone: string[] | null;
}

const MIN_ZIFFERN_TELEFONSUCHE = 4;

const KUNDEN_MIT_RECHNUNGSANSCHRIFT = `
  FROM kunde k
  LEFT JOIN LATERAL (
    SELECT p.plz, o.ort_ortsteil AS ort, a.strasse FROM kunde_adresse ka
      JOIN adresse a ON a.id = ka.adresse_id JOIN plz_ort_id po ON po.id = a.plz_ort_id
      JOIN plz p ON p.id = po.plz_id JOIN ort o ON o.id = po.ort_id
     WHERE ka.kunde_id = k.id AND ka.verwendung = 'rechnung' AND ka.ist_standard
     ORDER BY ka.id DESC LIMIT 1) ra ON true`;

const LISTEN_SPALTEN = `
  k.id::text, k.kundennummer, k.kundentyp::text, k.status::text,
  CASE WHEN k.kundentyp = 'unternehmen' THEN k.firmenname ELSE concat_ws(' ', k.vorname, k.nachname) END AS name,
  CASE WHEN k.kundentyp = 'unternehmen' THEN nullif(concat_ws(' ', k.vorname, k.nachname), '') END AS ansprechpartner,
  (SELECT email FROM "Email" e WHERE e."kunde_ID" = k.id ORDER BY e.id LIMIT 1) AS email,
  (SELECT telefon FROM "Telefon" t WHERE t."kunde_ID" = k.id ORDER BY t.id LIMIT 1) AS telefon,
  nullif(concat_ws(' ', ra.plz, ra.ort), '') AS ort`;

function zuKunde(zeile: KundeZeile): Omit<Kunde, 'emails' | 'telefone' | 'anschrift'> {
  return {
    id: zeile.id,
    kundennummer: zeile.kundennummer,
    kundentyp: zeile.kundentyp,
    firmenname: zeile.firmenname,
    vorname: zeile.vorname,
    nachname: zeile.nachname,
    ustIdnr: zeile.ust_idnr,
    kundeSeit: zeile.kunde_seit,
    beschreibung: zeile.beschreibung,
    status: zeile.status,
    version: zeile.version,
    erstelltAm: zeile.erstellt_am,
  };
}

function zuVergleichskunde(zeile: VergleichsZeile): Vergleichskunde {
  return {
    id: zeile.id,
    kundennummer: zeile.kundennummer,
    name: zeile.firmenname ?? vollerName(zeile),
    namensSchluessel: namensSchluessel(zeile),
    anschriftSchluessel: anschriftSchluessel({
      strasse: zeile.strasse ?? undefined, hausnummer: zeile.hausnummer ?? undefined, plz: zeile.plz ?? undefined,
    }),
    emails: new Set(zeile.emails ?? []),
    telefone: new Set(zeile.telefone ?? []),
  };
}

function fuegeSuchbegriffHinzu(filter: SqlFilter, suchbegriff: string): void {
  const muster = filter.fuegeParameterHinzu(likeMuster(suchbegriff));
  const ziffern = suchbegriff.replace(/\D/g, '');
  const telefonBedingung = ziffern.length >= MIN_ZIFFERN_TELEFONSUCHE
    ? ` OR EXISTS (SELECT 1 FROM "Telefon" t WHERE t."kunde_ID" = k.id AND t.telefon ILIKE ${filter.fuegeParameterHinzu(likeMuster(ziffern.replace(/^0/, '')))})`
    : '';
  filter.fuegeBedingungHinzu(`(k.kundennummer ILIKE ${muster} OR k.firmenname ILIKE ${muster}
    OR k.vorname ILIKE ${muster} OR k.nachname ILIKE ${muster}
    OR (coalesce(k.vorname,'') || ' ' || coalesce(k.nachname,'')) ILIKE ${muster}
    OR EXISTS (SELECT 1 FROM "Email" e WHERE e."kunde_ID" = k.id AND e.email ILIKE ${muster})
    OR ra.plz ILIKE ${muster} OR ra.ort ILIKE ${muster} OR ra.strasse ILIKE ${muster}${telefonBedingung})`);
}

function baueSuchfilter(suche: KundenSuche): SqlFilter {
  const filter = new SqlFilter();
  filter.fuegeBedingungHinzu("k.status <> 'anonymisiert'");
  if (suche.kundentyp) filter.fuegeBedingungHinzu(`k.kundentyp = ${filter.fuegeParameterHinzu(suche.kundentyp)}::kundentyp`);
  if (suche.status) filter.fuegeBedingungHinzu(`k.status = ${filter.fuegeParameterHinzu(suche.status)}::kundenstatus`);
  if (suche.suchbegriff) fuegeSuchbegriffHinzu(filter, suche.suchbegriff);
  return filter;
}

export class KundenRepository {
  private readonly datenbank: Abfrager;
  private readonly kontakte: KontaktRepository;
  private readonly anschriften: AnschriftRepository;

  constructor(datenbank: Abfrager) {
    this.datenbank = datenbank;
    this.kontakte = new KontaktRepository(datenbank);
    this.anschriften = new AnschriftRepository(datenbank);
  }

  async naechsteKundennummer(): Promise<string> {
    for (;;) {
      const zeile = await this.datenbank.eine<{ nummer: string }>(
        `UPDATE nummernkreis SET letzte_nummer = letzte_nummer + 1 WHERE schluessel = 'kunde'
         RETURNING praefix || letzte_nummer AS nummer`,
      );
      if (!zeile) throw new Error('Nummernkreis „kunde“ fehlt.');
      if (!(await this.isNummerVergeben(zeile.nummer))) return zeile.nummer;
    }
  }

  // Auch Nummern nicht übernommener Dubletten bleiben reserviert, damit sie nie doppelt vergeben werden.
  async hebeNummernkreisAn(hoechsteAltnummer = 0): Promise<void> {
    await this.datenbank.abfrage(
      `UPDATE nummernkreis SET letzte_nummer = GREATEST(letzte_nummer, $1::bigint,
         COALESCE((SELECT max(substring(kundennummer FROM 3)::bigint) FROM kunde), 0))
       WHERE schluessel = 'kunde'`,
      [hoechsteAltnummer],
    );
  }

  async vorhandeneNummern(kundennummern: string[]): Promise<Set<string>> {
    if (kundennummern.length === 0) return new Set();
    const zeilen = await this.datenbank.abfrage<{ kundennummer: string }>(
      'SELECT kundennummer FROM kunde WHERE kundennummer = ANY($1::text[])',
      [kundennummern],
    );
    return new Set(zeilen.map(({ kundennummer }) => kundennummer));
  }

  async legeAn(kundennummer: string, kunde: KundenDaten): Promise<string> {
    const zeile = await this.datenbank.eine<{ id: string }>(
      `INSERT INTO kunde (kundennummer, kundentyp, firmenname, vorname, nachname, ust_idnr, kunde_seit, beschreibung, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id::text`,
      [kundennummer, kunde.kundentyp, kunde.firmenname, kunde.vorname, kunde.nachname, kunde.ustIdnr,
        kunde.kundeSeit, kunde.beschreibung, kunde.status],
    );
    if (!zeile) throw new Error('Kunde konnte nicht angelegt werden.');
    for (const email of kunde.emails) await this.kontakte.legeEmailAn(zeile.id, email);
    for (const telefon of kunde.telefone) await this.kontakte.legeTelefonAn(zeile.id, telefon);
    if (kunde.anschrift) await this.anschriften.setzeRechnungsanschrift(zeile.id, empfaengerName(kunde), kunde.anschrift);
    return zeile.id;
  }

  // Optimistische Sperre: Nur wenn updated_at noch der geladenen Version entspricht, wird gespeichert.
  async aktualisiere(id: string, version: string, kunde: KundenDaten): Promise<boolean> {
    const zeile = await this.datenbank.eine<{ id: string }>(
      `UPDATE kunde SET kundentyp = $3, firmenname = $4, vorname = $5, nachname = $6, ust_idnr = $7,
              kunde_seit = $8, beschreibung = $9, status = $10
        WHERE id = $1 AND updated_at::text = $2 RETURNING id::text`,
      [id, version, kunde.kundentyp, kunde.firmenname, kunde.vorname, kunde.nachname, kunde.ustIdnr,
        kunde.kundeSeit, kunde.beschreibung, kunde.status],
    );
    if (!zeile) return false;
    await this.kontakte.gleicheEmailsAb(id, kunde.emails);
    await this.kontakte.gleicheTelefoneAb(id, kunde.telefone);
    await this.aktualisiereAnschrift(id, kunde);
    return true;
  }

  async lade(id: string): Promise<Kunde | null> {
    const zeile = await this.datenbank.eine<KundeZeile>(
      `SELECT id::text, kundennummer, kundentyp, firmenname, vorname, nachname, ust_idnr,
              to_char(kunde_seit, 'YYYY-MM-DD') AS kunde_seit, beschreibung, status,
              updated_at::text AS version, created_at::text AS erstellt_am
         FROM kunde WHERE id = $1 AND status <> 'anonymisiert'`,
      [id],
    );
    if (!zeile) return null;
    return {
      ...zuKunde(zeile),
      emails: await this.kontakte.ladeEmails(id),
      telefone: await this.kontakte.ladeTelefone(id),
      anschrift: await this.anschriften.ladeRechnungsanschrift(id),
    };
  }

  async suche(suche: KundenSuche): Promise<Seite<KundenListenEintrag>> {
    const filter = baueSuchfilter(suche);
    const anzahl = await this.datenbank.eine<{ anzahl: number }>(
      `SELECT count(*)::int AS anzahl ${KUNDEN_MIT_RECHNUNGSANSCHRIFT} ${filter.where}`,
      filter.parameter,
    );
    const { limit, offset, parameter } = filter.seitenParameter(suche);
    const eintraege = await this.datenbank.abfrage<KundenListenEintrag>(
      `SELECT ${LISTEN_SPALTEN} ${KUNDEN_MIT_RECHNUNGSANSCHRIFT} ${filter.where}
        ORDER BY k.kundennummer LIMIT ${limit} OFFSET ${offset}`,
      parameter,
    );
    return { eintraege, gesamt: anzahl?.anzahl ?? 0 };
  }

  async vergleichskunden(): Promise<Vergleichskunde[]> {
    const zeilen = await this.datenbank.abfrage<VergleichsZeile>(
      `SELECT k.id::text, k.kundennummer, k.firmenname, k.vorname, k.nachname, a.strasse, a.hausnummer, p.plz,
              (SELECT array_agg(lower(email)) FROM "Email" e WHERE e."kunde_ID" = k.id) AS emails,
              (SELECT array_agg(telefon) FROM "Telefon" t WHERE t."kunde_ID" = k.id) AS telefone
         FROM kunde k
         LEFT JOIN kunde_adresse ka ON ka.kunde_id = k.id AND ka.verwendung = 'rechnung' AND ka.ist_standard
         LEFT JOIN adresse a ON a.id = ka.adresse_id
         LEFT JOIN plz_ort_id po ON po.id = a.plz_ort_id
         LEFT JOIN plz p ON p.id = po.plz_id
        WHERE k.status <> 'anonymisiert'`,
    );
    return zeilen.map(zuVergleichskunde);
  }

  private async isNummerVergeben(kundennummer: string): Promise<boolean> {
    return (await this.datenbank.eine('SELECT 1 FROM kunde WHERE kundennummer = $1', [kundennummer])) !== undefined;
  }

  private async aktualisiereAnschrift(id: string, kunde: KundenDaten): Promise<void> {
    if (!kunde.anschrift) return;
    const bisherige = await this.anschriften.ladeRechnungsanschrift(id);
    if (isGleicheAnschrift(bisherige, kunde.anschrift)) return;
    await this.anschriften.setzeRechnungsanschrift(id, empfaengerName(kunde), kunde.anschrift);
  }
}
