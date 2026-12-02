import { ElementRef, Injector, afterNextRender, computed, signal } from '@angular/core';

import { ApiFehler, Feldfehler } from '../core/api/api-fehler';

export function feldId(feld: string): string {
  return 'feld-' + feld.replace(/\./g, '-');
}

// Feldfehler kommen vom Server mit Pfad, z. B. „anschrift.plz“ oder „telefone.1“.
export class FormularFehler {
  readonly meldung = signal('');
  readonly feldfehler = signal<Feldfehler[]>([]);
  readonly hasFehler = computed(() => this.meldung() !== '');
  private readonly meldungJeFeld = computed(
    () => new Map(this.feldfehler().map((fehler) => [fehler.feld, fehler.meldung])),
  );

  setze(fehler: ApiFehler): void {
    this.meldung.set(fehler.meldung);
    this.feldfehler.set(fehler.feldfehler);
  }

  leere(): void {
    this.meldung.set('');
    this.feldfehler.set([]);
  }

  zuFeld(feld: string): string | null {
    return this.meldungJeFeld().get(feld) ?? null;
  }

  fokussiere(ziel: () => ElementRef<HTMLElement> | undefined, injector: Injector): void {
    afterNextRender(() => ziel()?.nativeElement.focus(), { injector });
  }
}
