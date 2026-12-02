import { Injectable, inject, signal } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';

import { leseApiFehler, leseDublettenTreffer } from '../../core/api/api-fehler';
import { AuditEintrag, DublettenTreffer, Kunde, KundeEingabe } from '../../core/api/api.typen';
import { KundenApiService } from '../../core/api/kunden-api.service';
import { FormularFehler } from '../../shared/formular-fehler';

@Injectable()
export class KundeFormularStore {
  private readonly kundenApi = inject(KundenApiService);

  readonly kunde = signal<Kunde | null>(null);
  readonly historie = signal<AuditEintrag[]>([]);
  readonly dublettenTreffer = signal<DublettenTreffer[]>([]);
  readonly isLaedt = signal(false);
  readonly isSpeichert = signal(false);
  readonly erfolgsmeldung = signal('');
  readonly fehler = new FormularFehler();

  async lade(id: string): Promise<Kunde | null> {
    this.isLaedt.set(true);
    this.fehler.leere();
    try {
      return await this.ladeKundeMitHistorie(id);
    } catch (fehler) {
      this.fehler.setze(leseApiFehler(fehler));
      return null;
    } finally {
      this.isLaedt.set(false);
    }
  }

  legeAn(eingabe: KundeEingabe, isDublettePruefungBestaetigt: boolean): Promise<Kunde | null> {
    const neuerKunde = { ...eingabe, dublettenBestaetigt: isDublettePruefungBestaetigt };
    return this.speichere(this.kundenApi.legeAn(neuerKunde));
  }

  async aktualisiere(id: string, eingabe: KundeEingabe): Promise<Kunde | null> {
    const geaenderterKunde = { ...eingabe, version: this.kunde()?.version };
    const kunde = await this.speichere(this.kundenApi.aktualisiere(id, geaenderterKunde));
    if (!kunde) return null;
    this.kunde.set(kunde);
    this.erfolgsmeldung.set('Änderungen gespeichert und protokolliert.');
    await this.aktualisiereHistorie(id);
    return kunde;
  }

  private async aktualisiereHistorie(id: string): Promise<void> {
    try {
      this.historie.set(await firstValueFrom(this.kundenApi.ladeHistorie(id)));
    } catch {
      // Gespeichert ist bereits; die Historie wird beim nächsten Laden nachgeholt.
    }
  }

  private async ladeKundeMitHistorie(id: string): Promise<Kunde> {
    const [kunde, historie] = await Promise.all([
      firstValueFrom(this.kundenApi.lade(id)),
      firstValueFrom(this.kundenApi.ladeHistorie(id)),
    ]);
    this.kunde.set(kunde);
    this.historie.set(historie);
    return kunde;
  }

  private async speichere(anfrage$: Observable<Kunde>): Promise<Kunde | null> {
    this.isSpeichert.set(true);
    this.erfolgsmeldung.set('');
    this.fehler.leere();
    this.dublettenTreffer.set([]);
    try {
      return await firstValueFrom(anfrage$);
    } catch (fehler) {
      const apiFehler = leseApiFehler(fehler);
      this.fehler.setze(apiFehler);
      this.dublettenTreffer.set(leseDublettenTreffer(apiFehler));
      return null;
    } finally {
      this.isSpeichert.set(false);
    }
  }
}
