export interface Seite<T> {
  eintraege: T[];
  gesamt: number;
}

export interface Seitenparameter {
  seite: number;
  proSeite: number;
}

export interface Suchparameter extends Seitenparameter {
  suchbegriff: string | null;
}

export class SqlFilter {
  private readonly bedingungen: string[] = ['true'];
  readonly parameter: unknown[] = [];

  fuegeParameterHinzu(wert: unknown): string {
    this.parameter.push(wert);
    return `$${this.parameter.length}`;
  }

  fuegeBedingungHinzu(bedingung: string): void {
    this.bedingungen.push(bedingung);
  }

  get where(): string {
    return `WHERE ${this.bedingungen.join(' AND ')}`;
  }

  seitenParameter(seite: Seitenparameter): { limit: string; offset: string; parameter: unknown[] } {
    const parameter = [...this.parameter, seite.proSeite, (seite.seite - 1) * seite.proSeite];
    return { limit: `$${parameter.length - 1}`, offset: `$${parameter.length}`, parameter };
  }
}
