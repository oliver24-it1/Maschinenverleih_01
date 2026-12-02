import type { Abfrager } from '../db/datenbank.ts';
import type { KundenTelefon } from './kunden-typen.ts';

interface GespeicherteEmail {
  id: string;
  email: string;
}

interface GespeichertesTelefon extends KundenTelefon {
  id: string;
}

export class KontaktRepository {
  private readonly datenbank: Abfrager;

  constructor(datenbank: Abfrager) {
    this.datenbank = datenbank;
  }

  async ladeEmails(kundeId: string): Promise<string[]> {
    const zeilen = await this.datenbank.abfrage<{ email: string }>('SELECT email FROM "Email" WHERE "kunde_ID" = $1 ORDER BY id', [kundeId]);
    return zeilen.map(({ email }) => email);
  }

  ladeTelefone(kundeId: string): Promise<KundenTelefon[]> {
    return this.datenbank.abfrage<KundenTelefon>('SELECT telefon, art FROM "Telefon" WHERE "kunde_ID" = $1 ORDER BY id', [kundeId]);
  }

  async legeEmailAn(kundeId: string, email: string): Promise<void> {
    await this.datenbank.abfrage('INSERT INTO "Email" ("kunde_ID", email) VALUES ($1, $2)', [kundeId, email]);
  }

  async legeTelefonAn(kundeId: string, telefon: KundenTelefon): Promise<void> {
    await this.datenbank.abfrage('INSERT INTO "Telefon" ("kunde_ID", telefon, art) VALUES ($1, $2, $3)', [
      kundeId, telefon.telefon, telefon.art,
    ]);
  }

  async gleicheEmailsAb(kundeId: string, neueEmails: readonly string[]): Promise<void> {
    const bisherige = await this.datenbank.abfrage<GespeicherteEmail>(
      'SELECT id::text, email FROM "Email" WHERE "kunde_ID" = $1',
      [kundeId],
    );
    const entfernte = bisherige.filter(({ email }) => !neueEmails.includes(email));
    const hinzugekommene = neueEmails.filter((email) => !bisherige.some((bisher) => bisher.email === email));
    for (const { id } of entfernte) await this.datenbank.abfrage('DELETE FROM "Email" WHERE id = $1', [id]);
    for (const email of hinzugekommene) await this.legeEmailAn(kundeId, email);
  }

  async gleicheTelefoneAb(kundeId: string, neueTelefone: readonly KundenTelefon[]): Promise<void> {
    const bisherige = await this.datenbank.abfrage<GespeichertesTelefon>(
      'SELECT id::text, telefon, art FROM "Telefon" WHERE "kunde_ID" = $1',
      [kundeId],
    );
    for (const bisher of bisherige) await this.aktualisiereOderLoesche(bisher, neueTelefone);
    const hinzugekommene = neueTelefone.filter((neu) => !bisherige.some((bisher) => bisher.telefon === neu.telefon));
    for (const telefon of hinzugekommene) await this.legeTelefonAn(kundeId, telefon);
  }

  private async aktualisiereOderLoesche(bisher: GespeichertesTelefon, neueTelefone: readonly KundenTelefon[]): Promise<void> {
    const neu = neueTelefone.find(({ telefon }) => telefon === bisher.telefon);
    if (!neu) {
      await this.datenbank.abfrage('DELETE FROM "Telefon" WHERE id = $1', [bisher.id]);
      return;
    }
    if (neu.art !== bisher.art) await this.datenbank.abfrage('UPDATE "Telefon" SET art = $2 WHERE id = $1', [bisher.id, neu.art]);
  }
}
