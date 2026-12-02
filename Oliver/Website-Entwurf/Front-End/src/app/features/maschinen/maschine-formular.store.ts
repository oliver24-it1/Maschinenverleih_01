import { Injectable, inject, signal } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';

import { leseApiFehler } from '../../core/api/api-fehler';
import {
  AuditEintrag,
  Maschine,
  MaschineEingabe,
  Modell,
  ModellEingabe,
} from '../../core/api/api.typen';
import { MaschinenApiService } from '../../core/api/maschinen-api.service';
import { FormularFehler } from '../../shared/formular-fehler';

@Injectable()
export class MaschineFormularStore {
  private readonly maschinenApi = inject(MaschinenApiService);

  readonly maschine = signal<Maschine | null>(null);
  readonly modelle = signal<Modell[]>([]);
  readonly historie = signal<AuditEintrag[]>([]);
  readonly isLaedt = signal(false);
  readonly isSpeichert = signal(false);
  readonly erfolgsmeldung = signal('');
  readonly fehler = new FormularFehler();
  readonly modellErfolgsmeldung = signal('');
  readonly modellFehler = new FormularFehler();

  async lade(id: string | null): Promise<Maschine | null> {
    this.isLaedt.set(true);
    this.fehler.leere();
    try {
      await this.ladeModelle();
      return id ? await this.ladeMaschineMitHistorie(id) : null;
    } catch (fehler) {
      this.fehler.setze(leseApiFehler(fehler));
      return null;
    } finally {
      this.isLaedt.set(false);
    }
  }

  legeAn(eingabe: MaschineEingabe): Promise<Maschine | null> {
    return this.speichere(this.maschinenApi.legeAn(eingabe));
  }

  async aktualisiere(
    id: string,
    eingabe: MaschineEingabe,
    isBetriebsstundenKorrektur: boolean,
  ): Promise<Maschine | null> {
    const geaenderteMaschine: MaschineEingabe = {
      ...eingabe,
      version: this.maschine()?.version,
      betriebsstundenKorrektur: isBetriebsstundenKorrektur,
    };
    const maschine = await this.speichere(this.maschinenApi.aktualisiere(id, geaenderteMaschine));
    if (!maschine) return null;
    this.maschine.set(maschine);
    this.erfolgsmeldung.set('Änderungen gespeichert und protokolliert.');
    await this.ladeNachSpeichern(id);
    return maschine;
  }

  async speichereModell(eingabe: ModellEingabe): Promise<Maschine | null> {
    const maschine = this.maschine();
    if (!maschine) return null;
    this.modellFehler.leere();
    this.modellErfolgsmeldung.set('');
    try {
      await firstValueFrom(this.maschinenApi.aktualisiereModell(maschine.modell.id, eingabe));
      const aktualisierteMaschine = await this.ladeMaschineMitHistorie(maschine.id);
      await this.ladeModelle();
      this.modellErfolgsmeldung.set('Modell gespeichert – gilt für alle Maschinen dieses Modells.');
      return aktualisierteMaschine;
    } catch (fehler) {
      this.modellFehler.setze(leseApiFehler(fehler));
      return null;
    }
  }

  private async ladeModelle(): Promise<void> {
    this.modelle.set(await firstValueFrom(this.maschinenApi.ladeModelle()));
  }

  private async ladeMaschineMitHistorie(id: string): Promise<Maschine> {
    const [maschine, historie] = await Promise.all([
      firstValueFrom(this.maschinenApi.lade(id)),
      firstValueFrom(this.maschinenApi.ladeHistorie(id)),
    ]);
    this.maschine.set(maschine);
    this.historie.set(historie);
    return maschine;
  }

  private async ladeNachSpeichern(id: string): Promise<void> {
    try {
      await this.ladeModelle();
      this.historie.set(await firstValueFrom(this.maschinenApi.ladeHistorie(id)));
    } catch {
      // Gespeichert ist bereits; Modelle und Historie werden beim nächsten Laden nachgeholt.
    }
  }

  private async speichere(anfrage$: Observable<Maschine>): Promise<Maschine | null> {
    this.isSpeichert.set(true);
    this.erfolgsmeldung.set('');
    this.fehler.leere();
    try {
      return await firstValueFrom(anfrage$);
    } catch (fehler) {
      this.fehler.setze(leseApiFehler(fehler));
      return null;
    } finally {
      this.isSpeichert.set(false);
    }
  }
}
