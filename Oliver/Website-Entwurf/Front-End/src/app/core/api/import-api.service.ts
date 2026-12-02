import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import {
  AuditEintrag,
  ImportAnalyse,
  ImportArt,
  ImportLauf,
  ImportTabelle,
  Seite,
  UebernahmeErgebnis,
} from './api.typen';
import { alsHttpParameter, pfadMitId, Suchwerte } from './such-parameter';

const IMPORT_PFAD = '/api/import';
const IMPORTLAEUFE_PFAD = '/api/import/laeufe';
const AUDIT_PFAD = '/api/audit';

@Injectable({ providedIn: 'root' })
export class ImportApiService {
  private readonly http = inject(HttpClient);

  pruefe(art: ImportArt, tabelle: ImportTabelle): Observable<ImportAnalyse> {
    return this.http.post<ImportAnalyse>(`${IMPORT_PFAD}/${art}/vorschau`, tabelle);
  }

  uebernimm(
    art: ImportArt,
    tabelle: ImportTabelle,
    einbezogeneDubletten: number[],
  ): Observable<UebernahmeErgebnis> {
    return this.http.post<UebernahmeErgebnis>(`${IMPORT_PFAD}/${art}/uebernehmen`, {
      ...tabelle,
      einbeziehen: einbezogeneDubletten,
    });
  }

  ladeImportlaeufe(): Observable<ImportLauf[]> {
    return this.http.get<ImportLauf[]>(IMPORTLAEUFE_PFAD);
  }

  ladeImportlauf(id: string): Observable<ImportLauf> {
    return this.http.get<ImportLauf>(pfadMitId(IMPORTLAEUFE_PFAD, id));
  }

  sucheAuditEintraege(suchwerte: Suchwerte): Observable<Seite<AuditEintrag>> {
    return this.http.get<Seite<AuditEintrag>>(AUDIT_PFAD, { params: alsHttpParameter(suchwerte) });
  }
}
