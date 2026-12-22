/** What the registration form sends. Logging in needs the email and the password. */
export interface Credentials {
  email: string;
  nickname: string;
  password: string;
}

// Printable ASCII without what separates addresses in a list, so that an email goes to one mailbox.
// Only a sent email can prove that an address exists.
const EMAIL = /^(?=[!-~]+$)[^@,;:<>()[\]\\"]+@[a-z0-9.-]+\.[a-z0-9-]{2,}$/i;

export const isEmail = (value: string) => value.length <= 254 && EMAIL.test(value);

/** An admin decides about things that concern everyone. */
export type Role = 'player' | 'admin';

/** What the account window shows. */
export interface AccountInfo {
  email: string;
  emailConfirmed: boolean;
  nickname: string;
  role: Role;
  /** How many other browsers are logged in. */
  otherSessions: number;
  /** Whether this server can send emails. */
  canSendEmail: boolean;
}

// What attackers try first. Digits and signs around a word do not make it any better.
const COMMON_PASSWORDS = new Set(
  `abc abcd abcde abcdef abcdefg abcdefgh admin administrator asdf asdfgh asdfghjk asdfghjkl
  baseball basketball changeme computer damn dragon football haslo iloveyou internet kochamcie
  letmein login master matrix michael minecraft monkey monkeys pass passw passwd password
  passwort pokemon polska princess qazwsx qazwsxedc qwer qwert qwerty qwertyu qwertyui
  qwertyuiop qwertz secret shadow starwars sunshine superman test tester trustno welcome
  welldamn whatever zaq zaqwsx zxcvbn zxcvbnm`.split(/\s+/),
);

/** Explains why a password is not good enough for its account, or returns null. */
export function checkPassword({ email, nickname, password }: Credentials): string | null {
  if (password.length < 8 || password.length > 128) return 'A password has 8 to 128 characters.';
  const word = password.toLowerCase().replace(/^[^a-z]+|[^a-z]+$/g, '');
  const isOwnName = [nickname, email, email.split('@')[0]].some(
    (name) => name?.toLowerCase() === password.toLowerCase(),
  );
  if (
    isOwnName ||
    COMMON_PASSWORDS.has(word) ||
    // Birthdays and phone numbers.
    /^\d{1,11}$/.test(password) ||
    new Set(password).size < 4
  )
    return 'This password is too easy to guess. Try a few random words.';
  return null;
}

/** Explains what is wrong with a new account, or returns null when it can be created. */
export function checkNewAccount(account: Credentials): string | null {
  const { email, nickname } = account;
  if (!isEmail(email)) return 'Enter a valid email address.';
  if (!/^[a-z0-9_-]{3,16}$/i.test(nickname))
    return 'A nickname has 3 to 16 characters: letters, digits, "_" and "-".';
  return checkPassword(account);
}
