import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { leseApiFehler } from '../../core/api/api-fehler';
import { ImportLauf, ZeilenStatus } from '../../core/api/api.typen';
import { ImportApiService } from '../../core/api/import-api.service';

export type ZeilenFilter = 'alle' | ZeilenStatus;
const STANDARD_ZEILENFILTER: ZeilenFilter = 'fehler';

@Injectable()
export class ImportlaufStore {
  private readonly importApi = inject(ImportApiService);

  readonly importlaeufe = signal<ImportLauf[]>([]);
  readonly ausgewaehlterLauf = signal<ImportLauf | null>(null);
  readonly zeilenFilter = signal<ZeilenFilter>(STANDARD_ZEILENFILTER);
  readonly fehlermeldung = signal('');
  readonly gefilterteZeilen = computed(() => {
    const filter = this.zeilenFilter();
    const zeilen = this.ausgewaehlterLauf()?.protokoll?.zeilen ?? [];
    return filter === 'alle' ? zeilen : zeilen.filter((zeile) => zeile.status === filter);
  });

  async lade(gewuenschteLaufId: string | null): Promise<void> {
    try {
      const importlaeufe = await firstValueFrom(this.importApi.ladeImportlaeufe());
      this.importlaeufe.set(importlaeufe);
      const isVorhanden = importlaeufe.some((lauf) => lauf.id === gewuenschteLaufId);
      const laufId = isVorhanden ? gewuenschteLaufId : importlaeufe[0]?.id;
      if (laufId) await this.waehleLauf(laufId);
    } catch (fehler) {
      this.fehlermeldung.set(leseApiFehler(fehler).meldung);
    }
  }

  async waehleLauf(id: string): Promise<void> {
    try {
      this.ausgewaehlterLauf.set(await firstValueFrom(this.importApi.ladeImportlauf(id)));
      this.zeilenFilter.set(STANDARD_ZEILENFILTER);
    } catch (fehler) {
      this.fehlermeldung.set(leseApiFehler(fehler).meldung);
    }
  }
}
