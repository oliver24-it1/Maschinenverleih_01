import { Signal, WritableSignal, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Params, Router } from '@angular/router';
import { Observable, Subject, catchError, debounceTime, map, of, switchMap, tap } from 'rxjs';

import { leseApiFehler } from '../core/api/api-fehler';
import { Seite } from '../core/api/api.typen';
import { Suchwerte } from '../core/api/such-parameter';

export type ListenFilter = Record<string, string>;

const SUCHVERZOEGERUNG_MS = 250;
const ERSTE_SEITE = 1;
const SEITEN_PARAMETER = 'seite';

interface Abfrage<TFilter> {
  filter: TFilter;
  seitennummer: number;
}

type Ladeergebnis<TEintrag> = { seite: Seite<TEintrag> } | { fehlermeldung: string };

// Gemeinsame Logik der Listen: Filter in der URL, Blättern und verzögerte Suche.
// switchMap bricht eine laufende Anfrage ab, sobald sich Filter oder Seite ändern.
export abstract class ListenStore<TEintrag, TFilter extends ListenFilter> {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly suchEingabe = new Subject<string>();
  private readonly proSeite: number;

  readonly filter: WritableSignal<TFilter>;
  readonly seitennummer: WritableSignal<number>;
  readonly seitenAnzahl: Signal<number>;
  readonly hasVorherigeSeite: Signal<boolean>;
  readonly hasNaechsteSeite: Signal<boolean>;
  readonly eintraege = signal<TEintrag[]>([]);
  readonly gesamt = signal(0);
  readonly isLaedt = signal(false);
  readonly fehlermeldung = signal('');

  protected constructor(standardFilter: TFilter, proSeite: number) {
    this.proSeite = proSeite;
    this.filter = signal(this.leseFilterAusUrl(standardFilter));
    this.seitennummer = signal(this.leseSeitennummerAusUrl());
    this.seitenAnzahl = computed(() =>
      Math.max(ERSTE_SEITE, Math.ceil(this.gesamt() / this.proSeite)),
    );
    this.hasVorherigeSeite = computed(() => this.seitennummer() > ERSTE_SEITE);
    this.hasNaechsteSeite = computed(() => this.seitennummer() < this.seitenAnzahl());
    this.verbindeSuchEingabe();
    this.verbindeLaden();
  }

  protected abstract ladeSeite(suchwerte: Suchwerte): Observable<Seite<TEintrag>>;

  sucheAendern(suchbegriff: string): void {
    this.suchEingabe.next(suchbegriff);
  }

  setzeFilter<TFeld extends keyof TFilter>(feld: TFeld, wert: TFilter[TFeld]): void {
    this.seitennummer.set(ERSTE_SEITE);
    this.filter.update((filter) => ({ ...filter, [feld]: wert }));
  }

  zeigeVorherigeSeite(): void {
    if (this.hasVorherigeSeite()) this.seitennummer.update((seitennummer) => seitennummer - 1);
  }

  zeigeNaechsteSeite(): void {
    if (this.hasNaechsteSeite()) this.seitennummer.update((seitennummer) => seitennummer + 1);
  }

  private verbindeSuchEingabe(): void {
    this.suchEingabe
      .pipe(debounceTime(SUCHVERZOEGERUNG_MS), takeUntilDestroyed())
      .subscribe((suchbegriff) => {
        this.seitennummer.set(ERSTE_SEITE);
        this.filter.update((filter) => ({ ...filter, suche: suchbegriff }));
      });
  }

  private verbindeLaden(): void {
    const abfrage = computed(() => ({ filter: this.filter(), seitennummer: this.seitennummer() }));
    toObservable(abfrage)
      .pipe(
        tap((aktuelleAbfrage) => this.beginneLaden(aktuelleAbfrage)),
        switchMap((aktuelleAbfrage) => this.ladeErgebnis(aktuelleAbfrage)),
        takeUntilDestroyed(),
      )
      .subscribe((ergebnis) => this.uebernimm(ergebnis));
  }

  private ladeErgebnis({
    filter,
    seitennummer,
  }: Abfrage<TFilter>): Observable<Ladeergebnis<TEintrag>> {
    return this.ladeSeite({ ...filter, seite: seitennummer, proSeite: this.proSeite }).pipe(
      map((seite) => ({ seite })),
      catchError((fehler: unknown) => of({ fehlermeldung: leseApiFehler(fehler).meldung })),
    );
  }

  private beginneLaden(abfrage: Abfrage<TFilter>): void {
    this.isLaedt.set(true);
    this.fehlermeldung.set('');
    this.schreibeInUrl(abfrage);
  }

  private uebernimm(ergebnis: Ladeergebnis<TEintrag>): void {
    this.isLaedt.set(false);
    if ('fehlermeldung' in ergebnis) {
      this.fehlermeldung.set(ergebnis.fehlermeldung);
      return;
    }
    this.eintraege.set(ergebnis.seite.eintraege);
    this.gesamt.set(ergebnis.seite.gesamt);
  }

  private schreibeInUrl({ filter, seitennummer }: Abfrage<TFilter>): void {
    const gesetzterFilter = Object.entries(filter).map(([name, wert]): [string, string | null] => [
      name,
      wert || null,
    ]);
    const queryParams: Params = {
      ...Object.fromEntries(gesetzterFilter),
      [SEITEN_PARAMETER]: seitennummer > ERSTE_SEITE ? seitennummer : null,
    };
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  private leseFilterAusUrl(standardFilter: TFilter): TFilter {
    const parameter = this.route.snapshot.queryParamMap;
    const werte = Object.entries(standardFilter).map(([name, standard]): [string, string] => [
      name,
      parameter.get(name) ?? standard,
    ]);
    return { ...standardFilter, ...Object.fromEntries(werte) };
  }

  private leseSeitennummerAusUrl(): number {
    const seitennummer = Number(this.route.snapshot.queryParamMap.get(SEITEN_PARAMETER));
    return Number.isInteger(seitennummer) && seitennummer > ERSTE_SEITE
      ? seitennummer
      : ERSTE_SEITE;
  }
}
