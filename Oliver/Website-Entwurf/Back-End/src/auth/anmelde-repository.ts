import type { Abfrager } from '../db/datenbank.ts';

export interface KontoZeile {
  profil_id: string;
  benutzername: string;
  passwort_hash: string;
  gesperrt_bis: string | null;
  anzeigename: string;
  rolle: string;
  aktiv: boolean;
}

export interface SitzungZeile {
  csrf_token: string;
  id: string;
  anzeigename: string;
  rolle: string;
  benutzername: string;
}

export interface NeueSitzungDaten {
  tokenHash: string;
  profilId: string;
  csrfToken: string;
  gueltigSekunden: number;
}

export interface KontoDaten {
  profilId: string;
  benutzername: string;
  anzeigename: string;
  rolle: string;
  passwortHash: string;
}

export class AnmeldeRepository {
  private readonly datenbank: Abfrager;

  constructor(datenbank: Abfrager) {
    this.datenbank = datenbank;
  }

  findeKonto(benutzername: string): Promise<KontoZeile | undefined> {
    return this.datenbank.eine<KontoZeile>(
      `SELECT a.profil_id, a.benutzername, a.passwort_hash, a.gesperrt_bis, p.anzeigename, p.rolle, p.aktiv
         FROM anmeldung a JOIN profil p ON p.id = a.profil_id
        WHERE lower(a.benutzername) = lower($1)`,
      [benutzername],
    );
  }

  async zaehleFehlversuch(profilId: string, maxFehlversuche: number, sperreMinuten: number): Promise<void> {
    await this.datenbank.abfrage(
      `UPDATE anmeldung
          SET fehlversuche = fehlversuche + 1,
              gesperrt_bis = CASE WHEN fehlversuche + 1 >= $2 THEN now() + make_interval(mins => $3) ELSE gesperrt_bis END
        WHERE profil_id = $1`,
      [profilId, maxFehlversuche, sperreMinuten],
    );
  }

  async merkeErfolgreicheAnmeldung(profilId: string): Promise<void> {
    await this.datenbank.abfrage(
      'UPDATE anmeldung SET fehlversuche = 0, gesperrt_bis = NULL, letzte_anmeldung = now() WHERE profil_id = $1',
      [profilId],
    );
  }

  async legeSitzungAn(sitzung: NeueSitzungDaten): Promise<void> {
    await this.datenbank.abfrage(
      `INSERT INTO sitzung (token_hash, profil_id, csrf_token, laeuft_ab_am)
       VALUES ($1, $2, $3, now() + make_interval(secs => $4))`,
      [sitzung.tokenHash, sitzung.profilId, sitzung.csrfToken, sitzung.gueltigSekunden],
    );
  }

  async loescheAbgelaufeneSitzungen(inaktivMinuten: number): Promise<void> {
    await this.datenbank.abfrage(
      'DELETE FROM sitzung WHERE laeuft_ab_am < now() OR letzte_aktivitaet < now() - make_interval(mins => $1)',
      [inaktivMinuten],
    );
  }

  verlaengereSitzung(tokenHash: string, inaktivMinuten: number): Promise<SitzungZeile | undefined> {
    return this.datenbank.eine<SitzungZeile>(
      `UPDATE sitzung s SET letzte_aktivitaet = now()
         FROM profil p JOIN anmeldung a ON a.profil_id = p.id
        WHERE s.token_hash = $1 AND p.id = s.profil_id AND p.aktiv
          AND s.laeuft_ab_am > now()
          AND s.letzte_aktivitaet > now() - make_interval(mins => $2)
      RETURNING s.csrf_token, p.id, p.anzeigename, p.rolle, a.benutzername`,
      [tokenHash, inaktivMinuten],
    );
  }

  async loescheSitzung(tokenHash: string): Promise<void> {
    await this.datenbank.abfrage('DELETE FROM sitzung WHERE token_hash = $1', [tokenHash]);
  }

  async loescheSitzungenVon(profilId: string): Promise<void> {
    await this.datenbank.abfrage('DELETE FROM sitzung WHERE profil_id = $1', [profilId]);
  }

  async legeKontoAn(konto: KontoDaten): Promise<void> {
    await this.datenbank.abfrage('INSERT INTO profil (id, rolle, anzeigename) VALUES ($1, $2, $3)', [
      konto.profilId, konto.rolle, konto.anzeigename,
    ]);
    await this.datenbank.abfrage('INSERT INTO anmeldung (profil_id, benutzername, passwort_hash) VALUES ($1, $2, $3)', [
      konto.profilId, konto.benutzername, konto.passwortHash,
    ]);
  }

  async setzePasswortHash(benutzername: string, passwortHash: string): Promise<string | undefined> {
    const zeile = await this.datenbank.eine<{ profil_id: string }>(
      `UPDATE anmeldung SET passwort_hash = $2, fehlversuche = 0, gesperrt_bis = NULL
        WHERE lower(benutzername) = lower($1) RETURNING profil_id`,
      [benutzername, passwortHash],
    );
    return zeile?.profil_id;
  }

  listeKonten(): Promise<Record<string, unknown>[]> {
    return this.datenbank.abfrage(
      `SELECT a.benutzername, p.anzeigename, p.rolle, a.letzte_anmeldung::text AS letzte_anmeldung
         FROM anmeldung a JOIN profil p ON p.id = a.profil_id ORDER BY 1`,
    );
  }

  async zaehleKonten(): Promise<number> {
    return (await this.datenbank.eine<{ anzahl: number }>('SELECT count(*)::int AS anzahl FROM anmeldung'))?.anzahl ?? 0;
  }
}
