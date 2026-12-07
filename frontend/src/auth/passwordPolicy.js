// Mirrors backend/src/main/java/org/Water4425/auth/PasswordPolicy.java.
export const MIN_LENGTH = 10;
export const MAX_BYTES = 72; // bcrypt ignores everything after 72 bytes

export function byteLength(password) {
  return new TextEncoder().encode(password).length;
}

export function checkPassword(password) {
  const bytes = byteLength(password);
  return [
    { id: 'length', ok: [...password].length >= MIN_LENGTH, key: 'pw.length', vars: { min: MIN_LENGTH } },
    { id: 'maxBytes', ok: bytes <= MAX_BYTES, key: 'pw.maxBytes', vars: { max: MAX_BYTES, n: bytes } },
    { id: 'upper', ok: /\p{Lu}/u.test(password), key: 'pw.upper' },
    { id: 'digit', ok: /\p{Nd}/u.test(password), key: 'pw.digit' },
    { id: 'special', ok: /[^\p{L}\p{N}\s]/u.test(password), key: 'pw.special' },
  ];
}

export function isPasswordValid(password) {
  return checkPassword(password).every((r) => r.ok);
}
