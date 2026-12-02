import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, catchError, finalize, map, of, shareReplay, tap } from 'rxjs';

import { Profil } from '../api/api.typen';

export const AUTH_PFAD = '/api/auth';
const ANMELDEN_PFAD = `${AUTH_PFAD}/anmelden`;
const ABMELDEN_PFAD = `${AUTH_PFAD}/abmelden`;
const SITZUNG_PFAD = `${AUTH_PFAD}/ich`;

interface ProfilAntwort {
  profil: Profil;
}

// Das Sitzungstoken ist ein HttpOnly-Cookie und für JavaScript unsichtbar; hier liegt nur das Profil zur Anzeige.
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly angemeldetesProfil = signal<Profil | null>(null);
  private sitzung$: Observable<Profil | null> | null = null;

  readonly profil = this.angemeldetesProfil.asReadonly();
  readonly isAngemeldet = computed(() => this.angemeldetesProfil() !== null);

  pruefeSitzung(): Observable<Profil | null> {
    this.sitzung$ ??= this.http.get<ProfilAntwort>(SITZUNG_PFAD).pipe(
      map((antwort) => antwort.profil),
      catchError(() => of(null)),
      tap((profil) => this.angemeldetesProfil.set(profil)),
      shareReplay(1),
    );
    return this.sitzung$;
  }

  anmelden(benutzername: string, passwort: string): Observable<Profil> {
    return this.http.post<ProfilAntwort>(ANMELDEN_PFAD, { benutzername, passwort }).pipe(
      map((antwort) => antwort.profil),
      tap((profil) => this.merkeSitzung(profil)),
    );
  }

  abmelden(): Observable<void> {
    return this.http.post<void>(ABMELDEN_PFAD, {}).pipe(finalize(() => this.merkeSitzung(null)));
  }

  verwerfeSitzung(): void {
    this.merkeSitzung(null);
  }

  private merkeSitzung(profil: Profil | null): void {
    this.angemeldetesProfil.set(profil);
    this.sitzung$ = of(profil);
  }
}
