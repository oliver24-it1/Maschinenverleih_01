import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { AuditEintrag, Kunde, KundeEingabe, KundenListenEintrag, Seite } from './api.typen';
import { alsHttpParameter, pfadMitId, Suchwerte } from './such-parameter';

const KUNDEN_PFAD = '/api/kunden';
const HISTORIE_UNTERPFAD = '/historie';

@Injectable({ providedIn: 'root' })
export class KundenApiService {
  private readonly http = inject(HttpClient);

  suche(suchwerte: Suchwerte): Observable<Seite<KundenListenEintrag>> {
    return this.http.get<Seite<KundenListenEintrag>>(KUNDEN_PFAD, {
      params: alsHttpParameter(suchwerte),
    });
  }

  lade(id: string): Observable<Kunde> {
    return this.http.get<Kunde>(pfadMitId(KUNDEN_PFAD, id));
  }

  legeAn(eingabe: KundeEingabe): Observable<Kunde> {
    return this.http.post<Kunde>(KUNDEN_PFAD, eingabe);
  }

  aktualisiere(id: string, eingabe: KundeEingabe): Observable<Kunde> {
    return this.http.put<Kunde>(pfadMitId(KUNDEN_PFAD, id), eingabe);
  }

  ladeHistorie(id: string): Observable<AuditEintrag[]> {
    return this.http.get<AuditEintrag[]>(pfadMitId(KUNDEN_PFAD, id, HISTORIE_UNTERPFAD));
  }
}
