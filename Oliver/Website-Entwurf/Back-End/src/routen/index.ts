import type { AnmeldeDienst } from '../auth/anmelde-dienst.ts';
import type { Datenbank } from '../db/datenbank.ts';
import { Router } from '../http/router.ts';
import { registriereAuthRouten } from './auth-routen.ts';
import { registriereImportRouten } from './import-routen.ts';
import { registriereKundenRouten, registriereMaschinenRouten } from './stammdaten-routen.ts';

export { CSRF_COOKIE, SITZUNG_COOKIE } from './auth-routen.ts';

export function erzeugeRouter(datenbank: Datenbank, anmeldeDienst: AnmeldeDienst, isCookieSecure: boolean): Router {
  const router = new Router();
  registriereAuthRouten(router, anmeldeDienst, isCookieSecure);
  registriereKundenRouten(router, datenbank);
  registriereMaschinenRouten(router, datenbank);
  registriereImportRouten(router, datenbank);
  return router;
}
