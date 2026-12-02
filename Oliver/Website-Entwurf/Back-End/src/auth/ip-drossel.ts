import { HttpFehler } from '../http/http-fehler.ts';
import { HTTP_STATUS } from '../http/http-status.ts';

const MAX_GEMERKTE_IPS = 10_000;

export class IpDrossel {
  private readonly versucheJeIp = new Map<string, number[]>();
  private readonly maxVersuche: number;
  private readonly zeitfensterMs: number;

  constructor(maxVersuche: number, zeitfensterMs: number) {
    this.maxVersuche = maxVersuche;
    this.zeitfensterMs = zeitfensterMs;
  }

  zaehleVersuch(ip: string): void {
    const jetzt = Date.now();
    const aktuelleVersuche = (this.versucheJeIp.get(ip) ?? []).filter((zeitpunkt) => jetzt - zeitpunkt < this.zeitfensterMs);
    if (aktuelleVersuche.length >= this.maxVersuche) {
      throw new HttpFehler(
        HTTP_STATUS.zuVieleAnfragen,
        'ZU_VIELE_VERSUCHE',
        'Zu viele Anmeldeversuche. Bitte in einigen Minuten erneut versuchen.',
      );
    }
    if (this.versucheJeIp.size > MAX_GEMERKTE_IPS) this.versucheJeIp.clear();
    this.versucheJeIp.set(ip, [...aktuelleVersuche, jetzt]);
  }
}
