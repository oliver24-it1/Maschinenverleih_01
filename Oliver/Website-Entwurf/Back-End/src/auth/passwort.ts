import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from 'node:crypto';

// OWASP empfiehlt N=2^17; 2^15 hält lokale Rechner flüssig und liegt weiter klar über dem Minimum.
const SCRYPT_PARAMETER = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 } as const;
const HASH_LAENGE_BYTES = 64;
const SALZ_LAENGE_BYTES = 16;
const HASH_KENNUNG = 'scrypt';
const HASH_TRENNER = '$';
const ANZAHL_HASH_TEILE = 6;

export const PASSWORT_MIN_LAENGE = 12;
const PASSWORT_MAX_LAENGE = 200;

function berechneScrypt(passwort: string, salz: Buffer, laenge: number, optionen: ScryptOptions): Promise<Buffer> {
  return new Promise((erfuellt, abgelehnt) =>
    scrypt(passwort.normalize('NFC'), salz, laenge, optionen, (fehler, schluessel) =>
      fehler ? abgelehnt(fehler) : erfuellt(schluessel),
    ),
  );
}

export async function hashePasswort(passwort: string): Promise<string> {
  const salz = randomBytes(SALZ_LAENGE_BYTES);
  const hash = await berechneScrypt(passwort, salz, HASH_LAENGE_BYTES, SCRYPT_PARAMETER);
  const { N, r, p } = SCRYPT_PARAMETER;
  return [HASH_KENNUNG, N, r, p, salz.toString('base64'), hash.toString('base64')].join(HASH_TRENNER);
}

export async function isPasswortKorrekt(passwort: string, gespeicherterHash: string): Promise<boolean> {
  const teile = gespeicherterHash.split(HASH_TRENNER);
  if (teile.length !== ANZAHL_HASH_TEILE || teile[0] !== HASH_KENNUNG) return false;
  const [N, r, p] = teile.slice(1, 4).map(Number);
  const salz = Buffer.from(teile[4] ?? '', 'base64');
  const erwarteterHash = Buffer.from(teile[5] ?? '', 'base64');
  const berechneterHash = await berechneScrypt(passwort, salz, erwarteterHash.length, {
    N, r, p, maxmem: SCRYPT_PARAMETER.maxmem,
  });
  return berechneterHash.length === erwarteterHash.length && timingSafeEqual(berechneterHash, erwarteterHash);
}

let attrappenHash: Promise<string> | null = null;

// Unbekannte Benutzer werden gegen diesen Hash geprüft, damit die Antwortzeit nichts verrät.
export function holeAttrappenHash(): Promise<string> {
  attrappenHash ??= hashePasswort(randomBytes(24).toString('base64'));
  return attrappenHash;
}

export function findePasswortRegelverstoss(passwort: string, benutzername: string): string | null {
  if (passwort.length < PASSWORT_MIN_LAENGE) return `Das Passwort braucht mindestens ${PASSWORT_MIN_LAENGE} Zeichen.`;
  if (passwort.length > PASSWORT_MAX_LAENGE) return 'Das Passwort ist zu lang.';
  if (passwort.toLowerCase().includes(benutzername.toLowerCase())) {
    return 'Das Passwort darf den Benutzernamen nicht enthalten.';
  }
  return null;
}
