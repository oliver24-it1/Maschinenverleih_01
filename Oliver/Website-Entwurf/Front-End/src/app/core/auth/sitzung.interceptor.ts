import { HttpErrorResponse, HttpInterceptorFn, HttpStatusCode } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { ABGELAUFEN_PARAMETER, ANMELDE_ROUTE, RUECKSPRUNG_PARAMETER } from './anmelde-ziel';
import { AUTH_PFAD, AuthService } from './auth.service';

function isSitzungAbgelaufen(fehler: unknown, url: string): boolean {
  const isNichtAngemeldet =
    fehler instanceof HttpErrorResponse && fehler.status === HttpStatusCode.Unauthorized;
  return isNichtAngemeldet && !url.startsWith(AUTH_PFAD);
}

export const sitzungInterceptor: HttpInterceptorFn = (anfrage, weiter) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return weiter(anfrage).pipe(
    catchError((fehler: unknown) => {
      if (isSitzungAbgelaufen(fehler, anfrage.url)) {
        auth.verwerfeSitzung();
        void router.navigate([ANMELDE_ROUTE], {
          queryParams: { [RUECKSPRUNG_PARAMETER]: router.url, [ABGELAUFEN_PARAMETER]: 1 },
        });
      }
      return throwError(() => fehler);
    }),
  );
};
