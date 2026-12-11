import crypto from 'node:crypto';

export const CLIENT_PIN_HASH_REGEX = /^[0-9a-f]{64}$/;

export function isValidClientPinHash(pinHash: string): boolean {
  return CLIENT_PIN_HASH_REGEX.test(pinHash);
}

/**
 * Strengthens the already frontend-hashed PIN digest with a random per-user salt
 * before database storage. Raw plaintext PINs are rejected and never accepted on the server.
 */
export function hashClientPinDigest(clientPinHash: string): { hash: string; salt: string } {
  if (!isValidClientPinHash(clientPinHash)) {
    throw new Error('Payment PIN must be hashed on the frontend before sending');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(clientPinHash, salt, 64);
  return {
    hash: derived.toString('hex'),
    salt,
  };
}

export function verifyClientPinDigest(
  clientPinHash: string,
  expectedHashHex: string,
  saltHex: string
): boolean {
  if (!isValidClientPinHash(clientPinHash) || !expectedHashHex || !saltHex) {
    return false;
  }
  const derived = crypto.scryptSync(clientPinHash, saltHex, 64);
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (derived.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, expected);
}
