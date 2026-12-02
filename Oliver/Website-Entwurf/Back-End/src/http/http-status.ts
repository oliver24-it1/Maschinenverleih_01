export const HTTP_STATUS = {
  ok: 200,
  erstellt: 201,
  keinInhalt: 204,
  ungueltigeAnfrage: 400,
  nichtAngemeldet: 401,
  verboten: 403,
  nichtGefunden: 404,
  methodeNichtErlaubt: 405,
  konflikt: 409,
  zuGross: 413,
  falschesFormat: 415,
  nichtVerarbeitbar: 422,
  gesperrt: 423,
  zuVieleAnfragen: 429,
  internerFehler: 500,
} as const;

export type HttpStatus = (typeof HTTP_STATUS)[keyof typeof HTTP_STATUS];
