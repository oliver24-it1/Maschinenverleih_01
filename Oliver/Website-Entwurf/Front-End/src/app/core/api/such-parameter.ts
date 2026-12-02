import { HttpParams } from '@angular/common/http';

export type Suchwerte = Record<string, string | number | null>;

export function alsHttpParameter(suchwerte: Suchwerte): HttpParams {
  const gesetzteWerte = Object.entries(suchwerte).filter(
    ([, wert]) => wert !== null && wert !== '',
  );
  return gesetzteWerte.reduce(
    (parameter, [name, wert]) => parameter.set(name, String(wert)),
    new HttpParams(),
  );
}

export function pfadMitId(basisPfad: string, id: string, unterpfad = ''): string {
  return `${basisPfad}/${encodeURIComponent(id)}${unterpfad}`;
}
