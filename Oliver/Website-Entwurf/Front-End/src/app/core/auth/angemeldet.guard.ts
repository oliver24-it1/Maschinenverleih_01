import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';

import { ANMELDE_ROUTE, RUECKSPRUNG_PARAMETER } from './anmelde-ziel';
import { AuthService } from './auth.service';

// Nur Benutzerführung – die eigentliche Zugriffskontrolle macht der Server bei jedem API-Aufruf.
export const angemeldetGuard: CanActivateFn = (_route, zustand) => {
  const router = inject(Router);
  const zurAnmeldung = router.createUrlTree([ANMELDE_ROUTE], {
    queryParams: { [RUECKSPRUNG_PARAMETER]: zustand.url },
  });
  return inject(AuthService)
    .pruefeSitzung()
    .pipe(map((profil) => (profil ? true : zurAnmeldung)));
};
