import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { AuditEintrag, Seite } from '../../core/api/api.typen';
import { ImportApiService } from '../../core/api/import-api.service';
import { Suchwerte } from '../../core/api/such-parameter';
import { ListenStore } from '../../shared/listen-store';

const AUDIT_EINTRAEGE_PRO_SEITE = 50;

type AuditFilter = { tabelle: string; quelle: string };

@Injectable()
export class AuditListeStore extends ListenStore<AuditEintrag, AuditFilter> {
  private readonly importApi = inject(ImportApiService);

  constructor() {
    super({ tabelle: '', quelle: '' }, AUDIT_EINTRAEGE_PRO_SEITE);
  }

  protected ladeSeite(suchwerte: Suchwerte): Observable<Seite<AuditEintrag>> {
    return this.importApi.sucheAuditEintraege(suchwerte);
  }
}
