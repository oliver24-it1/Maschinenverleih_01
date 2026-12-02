import { Component, input } from '@angular/core';
import { LucideCircleAlert, LucideCircleCheck, LucideCopy, LucideMinus } from '@lucide/angular';

import { ZeilenStatus } from '../../../core/api/api.typen';

export const ZEILENSTATUS_TEXT: Record<ZeilenStatus, string> = {
  neu: 'Neu',
  vorhanden: 'Bereits vorhanden',
  dublette: 'Vermutete Dublette',
  fehler: 'Fehler',
  ignoriert: 'Übersprungen',
};

const ICON_GROESSE = 13;

// Farbe, Symbol und Text gemeinsam – Status nie nur über Farbe vermitteln.
@Component({
  selector: 'app-zeilen-status',
  imports: [LucideCircleCheck, LucideCircleAlert, LucideCopy, LucideMinus],
  template: `
    @switch (status()) {
      @case ('neu') {
        <span class="badge badge-success"
          ><svg lucideCircleCheck [size]="iconGroesse" />{{ text.neu }}</span
        >
      }
      @case ('vorhanden') {
        <span class="badge badge-muted"
          ><svg lucideMinus [size]="iconGroesse" />{{ text.vorhanden }}</span
        >
      }
      @case ('dublette') {
        <span class="badge badge-warning"
          ><svg lucideCopy [size]="iconGroesse" />{{ text.dublette }}</span
        >
      }
      @case ('fehler') {
        <span class="badge badge-danger"
          ><svg lucideCircleAlert [size]="iconGroesse" />{{ text.fehler }}</span
        >
      }
      @default {
        <span class="badge badge-muted"
          ><svg lucideMinus [size]="iconGroesse" />{{ text.ignoriert }}</span
        >
      }
    }
  `,
})
export class ZeilenStatusAnzeige {
  readonly status = input.required<ZeilenStatus>();
  protected readonly text = ZEILENSTATUS_TEXT;
  protected readonly iconGroesse = ICON_GROESSE;
}
