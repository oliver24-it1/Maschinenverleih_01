import { Injectable, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Observable, catchError, of } from 'rxjs';

import { MaschinenListenEintrag, Modell, Seite } from '../../core/api/api.typen';
import { MaschinenApiService } from '../../core/api/maschinen-api.service';
import { Suchwerte } from '../../core/api/such-parameter';
import { ListenStore } from '../../shared/listen-store';

const MASCHINEN_PRO_SEITE = 25;
const KEINE_MODELLE: Modell[] = [];

type MaschinenFilter = { suche: string; status: string; modellId: string };

@Injectable()
export class MaschinenListeStore extends ListenStore<MaschinenListenEintrag, MaschinenFilter> {
  private readonly maschinenApi = inject(MaschinenApiService);

  readonly modelle = toSignal(
    this.maschinenApi.ladeModelle().pipe(catchError(() => of(KEINE_MODELLE))),
    { initialValue: KEINE_MODELLE },
  );

  constructor() {
    super({ suche: '', status: '', modellId: '' }, MASCHINEN_PRO_SEITE);
  }

  protected ladeSeite(suchwerte: Suchwerte): Observable<Seite<MaschinenListenEintrag>> {
    return this.maschinenApi.suche(suchwerte);
  }
}
