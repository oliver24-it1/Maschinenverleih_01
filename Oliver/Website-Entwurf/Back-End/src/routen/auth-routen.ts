import type { AnmeldeDienst, NeueSitzung } from '../auth/anmelde-dienst.ts';
import { Pruefer } from '../gemeinsam/pruefer.ts';
import { baueCookie } from '../http/anfrage-werkzeuge.ts';
import { HTTP_STATUS } from '../http/http-status.ts';
import type { Anfrage, Router } from '../http/router.ts';

export const SITZUNG_COOKIE = 'kh_sitzung';
export const CSRF_COOKIE = 'XSRF-TOKEN';
const ANMELDUNG_MAX_BYTES = 4096;
const BENUTZERNAME_MAX_LAENGE = 50;
const PASSWORT_MAX_LAENGE = 200;
const SOFORT_ABGELAUFEN = 0;

function leseZugangsdaten(anfrage: Anfrage): { benutzername: string; passwort: string } {
  const pruefer = new Pruefer(anfrage.koerper, ['benutzername', 'passwort']);
  const benutzername = pruefer.text('benutzername', { isPflicht: true, maxLaenge: BENUTZERNAME_MAX_LAENGE, name: 'Benutzername' });
  const passwort = pruefer.roh('passwort');
  const isPasswortGueltig = typeof passwort === 'string' && passwort.length > 0 && passwort.length <= PASSWORT_MAX_LAENGE;
  if (!isPasswortGueltig) pruefer.melde('passwort', 'Passwort ist ein Pflichtfeld.');
  pruefer.pruefe();
  return { benutzername: benutzername ?? '', passwort: passwort as string };
}

function sitzungsCookies(sitzung: Pick<NeueSitzung, 'token' | 'csrfToken' | 'maxAgeSekunden'>, isCookieSecure: boolean): string[] {
  const { token, csrfToken, maxAgeSekunden } = sitzung;
  return [
    baueCookie(SITZUNG_COOKIE, token, { isHttpOnly: true, isSecure: isCookieSecure, maxAgeSekunden }),
    baueCookie(CSRF_COOKIE, csrfToken, { isHttpOnly: false, isSecure: isCookieSecure, maxAgeSekunden }),
  ];
}

export function registriereAuthRouten(router: Router, anmeldeDienst: AnmeldeDienst, isCookieSecure: boolean): void {
  router.post(
    '/api/auth/anmelden',
    async (anfrage) => {
      const { benutzername, passwort } = leseZugangsdaten(anfrage);
      const sitzung = await anmeldeDienst.anmelden(benutzername, passwort, anfrage.ip);
      return { daten: { profil: sitzung.profil }, header: { 'Set-Cookie': sitzungsCookies(sitzung, isCookieSecure) } };
    },
    { isOeffentlich: true, maxBytes: ANMELDUNG_MAX_BYTES },
  );

  router.post('/api/auth/abmelden', async (anfrage) => {
    if (anfrage.sitzungTokenHash) await anmeldeDienst.abmelden(anfrage.sitzungTokenHash);
    const geloeschteCookies = sitzungsCookies({ token: '', csrfToken: '', maxAgeSekunden: SOFORT_ABGELAUFEN }, isCookieSecure);
    return { status: HTTP_STATUS.keinInhalt, header: { 'Set-Cookie': geloeschteCookies } };
  });

  router.get('/api/auth/ich', async (anfrage) => ({ daten: { profil: anfrage.profil } }));
}
