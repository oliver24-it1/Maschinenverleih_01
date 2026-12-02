import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import {
  AuditEintrag,
  Maschine,
  MaschineEingabe,
  MaschinenListenEintrag,
  Modell,
  ModellEingabe,
  Seite,
} from './api.typen';
import { alsHttpParameter, pfadMitId, Suchwerte } from './such-parameter';

const MASCHINEN_PFAD = '/api/maschinen';
const MODELLE_PFAD = '/api/modelle';
const HISTORIE_UNTERPFAD = '/historie';

@Injectable({ providedIn: 'root' })
export class MaschinenApiService {
  private readonly http = inject(HttpClient);

  suche(suchwerte: Suchwerte): Observable<Seite<MaschinenListenEintrag>> {
    return this.http.get<Seite<MaschinenListenEintrag>>(MASCHINEN_PFAD, {
      params: alsHttpParameter(suchwerte),
    });
  }

  lade(id: string): Observable<Maschine> {
    return this.http.get<Maschine>(pfadMitId(MASCHINEN_PFAD, id));
  }

  legeAn(eingabe: MaschineEingabe): Observable<Maschine> {
    return this.http.post<Maschine>(MASCHINEN_PFAD, eingabe);
  }

  aktualisiere(id: string, eingabe: MaschineEingabe): Observable<Maschine> {
    return this.http.put<Maschine>(pfadMitId(MASCHINEN_PFAD, id), eingabe);
  }

  ladeHistorie(id: string): Observable<AuditEintrag[]> {
    return this.http.get<AuditEintrag[]>(pfadMitId(MASCHINEN_PFAD, id, HISTORIE_UNTERPFAD));
  }

  ladeModelle(): Observable<Modell[]> {
    return this.http.get<Modell[]>(MODELLE_PFAD);
  }

  aktualisiereModell(id: string, eingabe: ModellEingabe): Observable<Modell> {
    return this.http.put<Modell>(pfadMitId(MODELLE_PFAD, id), eingabe);
  }
}
