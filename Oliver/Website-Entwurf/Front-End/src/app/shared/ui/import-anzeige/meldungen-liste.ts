import { Component, input } from '@angular/core';
import { LucideCircleAlert, LucideInfo, LucideTriangleAlert } from '@lucide/angular';

import { ImportMeldung, Schwere } from '../../../core/api/api.typen';

const SCHWERE_VORLESETEXT: Record<Schwere, string> = {
  fehler: 'Fehler:',
  warnung: 'Warnung:',
  hinweis: 'Hinweis:',
};

@Component({
  selector: 'app-meldungen-liste',
  imports: [LucideCircleAlert, LucideTriangleAlert, LucideInfo],
  template: `
    @if (meldungen().length) {
      <ul class="space-y-1.5">
        @for (meldung of meldungen(); track $index) {
          <li
            class="flex gap-2"
            [class.text-danger]="meldung.schwere === 'fehler'"
            [class.text-warning]="meldung.schwere === 'warnung'"
            [class.text-chalk-muted]="meldung.schwere === 'hinweis'"
          >
            <span class="sr-only">{{ vorlesetext[meldung.schwere] }}</span>
            @switch (meldung.schwere) {
              @case ('fehler') {
                <svg lucideCircleAlert [size]="14" class="mt-1 shrink-0" />
              }
              @case ('warnung') {
                <svg lucideTriangleAlert [size]="14" class="mt-1 shrink-0" />
              }
              @default {
                <svg lucideInfo [size]="14" class="mt-1 shrink-0" />
              }
            }
            <span>{{ meldung.text }}</span>
          </li>
        }
      </ul>
    } @else {
      <span class="text-chalk-muted">Keine</span>
    }
  `,
})
export class MeldungenListe {
  readonly meldungen = input.required<readonly ImportMeldung[]>();
  protected readonly vorlesetext = SCHWERE_VORLESETEXT;
}
