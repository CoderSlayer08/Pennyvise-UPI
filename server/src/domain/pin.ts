import crypto from 'node:crypto';

export const PAYMENT_PIN_REGEX = /^(\d{4}|\d{6})$/;

export function isValidPaymentPinFormat(pin: string): boolean {
  return PAYMENT_PIN_REGEX.test(pin);
}

export function hashPaymentPin(pin: string): { hash: string; salt: string } {
  if (!isValidPaymentPinFormat(pin)) {
    throw new Error('Payment PIN must be 4 or 6 digits');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64);
  return {
    hash: derived.toString('hex'),
    salt,
  };
}

export function verifyPaymentPin(pin: string, expectedHashHex: string, saltHex: string): boolean {
  if (!isValidPaymentPinFormat(pin) || !expectedHashHex || !saltHex) {
    return false;
  }
  const derived = crypto.scryptSync(pin, saltHex, 64);
  const expected = Buffer.from(expectedHashHex, 'hex');
  if (derived.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, expected);
}
