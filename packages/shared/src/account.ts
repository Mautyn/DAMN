/** What the registration form sends. Logging in needs the email and the password. */
export interface Credentials {
  email: string;
  nickname: string;
  password: string;
}

// Printable ASCII. The local part may contain almost anything, and only a sent email can prove
// that an address exists.
const EMAIL = /^[!-?A-~]+@[a-z0-9.-]+\.[a-z0-9-]{2,}$/i;

export const isEmail = (value: string) => value.length <= 254 && EMAIL.test(value);

/** Explains what is wrong with a new account, or returns null when it can be created. */
export function checkNewAccount({ email, nickname, password }: Credentials): string | null {
  if (!isEmail(email)) return 'Enter a valid email address.';
  if (!/^[a-z0-9_-]{3,16}$/i.test(nickname))
    return 'A nickname has 3 to 16 characters: letters, digits, "_" and "-".';
  if (password.length < 8 || password.length > 128) return 'A password has 8 to 128 characters.';
  return null;
}
