// Mirrors backend/src/main/java/org/Water4425/auth/PasswordPolicy.java: any password is allowed,
// it only may not be empty or longer than bcrypt's 72-byte limit.
export const MAX_BYTES = 72;

export function byteLength(password) {
  return new TextEncoder().encode(password).length;
}

export function isPasswordValid(password) {
  return password.length > 0 && byteLength(password) <= MAX_BYTES;
}
