import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { KundenListenEintrag, Seite } from '../../core/api/api.typen';
import { KundenApiService } from '../../core/api/kunden-api.service';
import { Suchwerte } from '../../core/api/such-parameter';
import { ListenStore } from '../../shared/listen-store';

const KUNDEN_PRO_SEITE = 25;

type KundenFilter = { suche: string; typ: string; status: string };

@Injectable()
export class KundenListeStore extends ListenStore<KundenListenEintrag, KundenFilter> {
  private readonly kundenApi = inject(KundenApiService);

  constructor() {
    super({ suche: '', typ: '', status: '' }, KUNDEN_PRO_SEITE);
  }

  protected ladeSeite(suchwerte: Suchwerte): Observable<Seite<KundenListenEintrag>> {
    return this.kundenApi.suche(suchwerte);
  }
}
