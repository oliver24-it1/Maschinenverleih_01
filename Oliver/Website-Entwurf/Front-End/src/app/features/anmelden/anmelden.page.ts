import { Component, ElementRef, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { LucideCircleAlert, LucideLock, LucideLogIn } from '@lucide/angular';
import { finalize } from 'rxjs';

import { leseApiFehler } from '../../core/api/api-fehler';
import {
  ABGELAUFEN_PARAMETER,
  RUECKSPRUNG_PARAMETER,
  sicheresZiel,
} from '../../core/auth/anmelde-ziel';
import { AuthService } from '../../core/auth/auth.service';

const BENUTZERNAME_MAX_LAENGE = 50;
const PASSWORT_MAX_LAENGE = 200;

type Anmeldefeld = 'benutzername' | 'passwort';

@Component({
  selector: 'app-anmelden-page',
  imports: [ReactiveFormsModule, LucideLock, LucideLogIn, LucideCircleAlert],
  templateUrl: './anmelden.page.html',
})
export class AnmeldenPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly parameter = inject(ActivatedRoute).snapshot.queryParamMap;
  private readonly erstesFeld = viewChild.required<ElementRef<HTMLInputElement>>('erstesFeld');

  protected readonly isSitzungAbgelaufen = this.parameter.has(ABGELAUFEN_PARAMETER);
  protected readonly isAnmeldungAktiv = signal(false);
  protected readonly fehlermeldung = signal('');
  protected readonly formular = new FormGroup({
    benutzername: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(BENUTZERNAME_MAX_LAENGE)],
    }),
    passwort: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(PASSWORT_MAX_LAENGE)],
    }),
  });

  constructor() {
    afterNextRender(() => this.erstesFeld().nativeElement.focus());
  }

  protected isUngueltig(feld: Anmeldefeld): true | null {
    const eingabe = this.formular.controls[feld];
    return eingabe.invalid && eingabe.touched ? true : null;
  }

  protected anmelden(): void {
    this.formular.markAllAsTouched();
    if (this.formular.invalid) {
      this.fehlermeldung.set('Bitte Benutzername und Passwort eingeben.');
      return;
    }
    const { benutzername, passwort } = this.formular.getRawValue();
    this.isAnmeldungAktiv.set(true);
    this.fehlermeldung.set('');
    this.auth
      .anmelden(benutzername.trim(), passwort)
      .pipe(finalize(() => this.isAnmeldungAktiv.set(false)))
      .subscribe({
        next: () => this.weiterZumZiel(),
        error: (fehler: unknown) => this.zeigeFehler(fehler),
      });
  }

  private weiterZumZiel(): void {
    void this.router.navigateByUrl(sicheresZiel(this.parameter.get(RUECKSPRUNG_PARAMETER)));
  }

  private zeigeFehler(fehler: unknown): void {
    this.fehlermeldung.set(leseApiFehler(fehler).meldung);
    this.formular.controls.passwort.reset();
  }
}
