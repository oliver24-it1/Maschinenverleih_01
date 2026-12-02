import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import type { Datenbank } from '../db/datenbank.ts';
import { HttpFehler } from '../http/http-fehler.ts';
import { HTTP_STATUS } from '../http/http-status.ts';
import type { AngemeldetesProfil, Rolle } from '../http/router.ts';
import { AnmeldeRepository, type KontoZeile, type SitzungZeile } from './anmelde-repository.ts';
import { IpDrossel } from './ip-drossel.ts';
import { holeAttrappenHash, isPasswortKorrekt } from './passwort.ts';

export interface AnmeldeEinstellungen {
  sitzungInaktivMinuten: number;
  sitzungMaxStunden: number;
  maxFehlversuche: number;
  sperreMinuten: number;
}

export interface NeueSitzung {
  token: string;
  csrfToken: string;
  profil: AngemeldetesProfil;
  maxAgeSekunden: number;
}

export interface GueltigeSitzung {
  profil: AngemeldetesProfil;
  tokenHash: string;
  csrfToken: string;
}

const SEKUNDEN_PRO_STUNDE = 3600;
const TOKEN_LAENGE_BYTES = 32;
const SITZUNGSTOKEN_FORMAT = /^[A-Za-z0-9_-]{43}$/;
const IP_DROSSEL_MAX_VERSUCHE = 20;
const IP_DROSSEL_ZEITFENSTER_MS = 15 * 60 * 1000;
const ERLAUBTE_ROLLEN: readonly Rolle[] = ['mitarbeiter', 'admin'];

export function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

function isErlaubteRolle(rolle: string): rolle is Rolle {
  return (ERLAUBTE_ROLLEN as readonly string[]).includes(rolle);
}

function isGesperrt(konto: KontoZeile): boolean {
  return konto.gesperrt_bis !== null && new Date(konto.gesperrt_bis) > new Date();
}

function anmeldungFehlgeschlagen(): HttpFehler {
  return new HttpFehler(HTTP_STATUS.nichtAngemeldet, 'ANMELDUNG_FEHLGESCHLAGEN', 'Benutzername oder Passwort ist falsch.');
}

export class AnmeldeDienst {
  private readonly repository: AnmeldeRepository;
  private readonly einstellungen: AnmeldeEinstellungen;
  private readonly ipDrossel = new IpDrossel(IP_DROSSEL_MAX_VERSUCHE, IP_DROSSEL_ZEITFENSTER_MS);

  constructor(datenbank: Datenbank, einstellungen: AnmeldeEinstellungen) {
    this.repository = new AnmeldeRepository(datenbank);
    this.einstellungen = einstellungen;
  }

  async anmelden(benutzername: string, passwort: string, ip: string): Promise<NeueSitzung> {
    this.ipDrossel.zaehleVersuch(ip);
    const konto = await this.repository.findeKonto(benutzername);
    if (!konto) return this.lehneUnbekanntesKontoAb(passwort);
    if (isGesperrt(konto)) return this.lehneGesperrtesKontoAb(passwort);
    await this.pruefeZugangsdaten(konto, passwort);
    return this.starteSitzung(konto);
  }

  async pruefeSitzung(token: string | undefined): Promise<GueltigeSitzung | null> {
    if (!token || !SITZUNGSTOKEN_FORMAT.test(token)) return null;
    const tokenHash = sha256(token);
    const sitzung = await this.repository.verlaengereSitzung(tokenHash, this.einstellungen.sitzungInaktivMinuten);
    if (!sitzung || !isErlaubteRolle(sitzung.rolle)) return null;
    return { tokenHash, csrfToken: sitzung.csrf_token, profil: profilAusSitzung(sitzung, sitzung.rolle) };
  }

  async abmelden(tokenHash: string): Promise<void> {
    await this.repository.loescheSitzung(tokenHash);
  }

  static isCsrfTokenGueltig(erwartetesToken: string, erhaltenesToken: string | undefined): boolean {
    if (!erhaltenesToken || erhaltenesToken.length !== erwartetesToken.length) return false;
    return timingSafeEqual(Buffer.from(erwartetesToken), Buffer.from(erhaltenesToken));
  }

  private async lehneUnbekanntesKontoAb(passwort: string): Promise<never> {
    await isPasswortKorrekt(passwort, await holeAttrappenHash());
    throw anmeldungFehlgeschlagen();
  }

  private async lehneGesperrtesKontoAb(passwort: string): Promise<never> {
    await isPasswortKorrekt(passwort, await holeAttrappenHash());
    throw new HttpFehler(HTTP_STATUS.gesperrt, 'GESPERRT', 'Das Konto ist wegen zu vieler Fehlversuche vorübergehend gesperrt.');
  }

  private async pruefeZugangsdaten(konto: KontoZeile, passwort: string): Promise<void> {
    const isKorrekt = await isPasswortKorrekt(passwort, konto.passwort_hash);
    if (!isKorrekt) {
      const { maxFehlversuche, sperreMinuten } = this.einstellungen;
      await this.repository.zaehleFehlversuch(konto.profil_id, maxFehlversuche, sperreMinuten);
      throw anmeldungFehlgeschlagen();
    }
    if (!konto.aktiv || !isErlaubteRolle(konto.rolle)) throw anmeldungFehlgeschlagen();
  }

  private async starteSitzung(konto: KontoZeile): Promise<NeueSitzung> {
    const token = randomBytes(TOKEN_LAENGE_BYTES).toString('base64url');
    const csrfToken = randomBytes(TOKEN_LAENGE_BYTES).toString('hex');
    const maxAgeSekunden = this.einstellungen.sitzungMaxStunden * SEKUNDEN_PRO_STUNDE;
    await this.repository.merkeErfolgreicheAnmeldung(konto.profil_id);
    await this.repository.legeSitzungAn({
      tokenHash: sha256(token), profilId: konto.profil_id, csrfToken, gueltigSekunden: maxAgeSekunden,
    });
    await this.repository.loescheAbgelaufeneSitzungen(this.einstellungen.sitzungInaktivMinuten);
    const profil: AngemeldetesProfil = {
      id: konto.profil_id, anzeigename: konto.anzeigename, rolle: konto.rolle as Rolle, benutzername: konto.benutzername,
    };
    return { token, csrfToken, maxAgeSekunden, profil };
  }
}

function profilAusSitzung(sitzung: SitzungZeile, rolle: Rolle): AngemeldetesProfil {
  return { id: sitzung.id, anzeigename: sitzung.anzeigename, rolle, benutzername: sitzung.benutzername };
}
