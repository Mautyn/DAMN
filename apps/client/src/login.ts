import { el } from './ui/components.js';

type Action =
  | 'login'
  | 'register'
  | 'logout'
  | 'forgot'
  | 'reset'
  | 'confirm'
  | `account/${'password' | 'email' | 'confirm' | 'logout-others' | 'delete'}`;

/** Calls the account API. Returns what went wrong, or null on success. */
export async function request(action: Action, fields = {}): Promise<string | null> {
  try {
    const response = await fetch(`/api/${action}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(fields),
    });
    return response.ok ? null : ((await response.json()) as { error: string }).error;
  } catch {
    return 'Cannot reach the server. Try again later.';
  }
}

/**
 * The secret of a link from an email, such as "/#reset=…". It is taken out of the address, so that
 * it stays neither on the screen nor in the history.
 */
function takeLink() {
  const [, purpose, token] = /^#(confirm|reset)=([\w-]+)$/.exec(location.hash) ?? [];
  if (!purpose || !token) return null;
  history.replaceState(null, '', location.pathname);
  return { purpose: purpose as 'confirm' | 'reset', token };
}

/** What the form can be used for: its title, its fields, and where the link below it leads. */
const MODES = {
  login: { title: 'Log in', fields: ['email', 'password'], other: 'Create an account' },
  register: {
    title: 'Create account',
    fields: ['email', 'nickname', 'password'],
    other: 'I already have an account',
  },
  forgot: { title: 'Send me a link', fields: ['email'], other: 'Back to login' },
  reset: { title: 'Set a new password', fields: ['password'], other: 'Back to login' },
} as const;
type Mode = keyof typeof MODES;

/** The form for logging in, registering and setting a new password. */
export function createLogin(onSuccess: () => void) {
  const find = <T extends Element>(selector: string) => {
    const element = document.querySelector<T>(selector);
    if (!element) throw new Error(`Missing ${selector} element`);
    return element;
  };
  const form = find<HTMLFormElement>('#login');
  const title = find('#login h2');
  const rows = (['email', 'nickname', 'password'] as const).map((name) => ({
    name,
    row: find<HTMLElement>(`#${name}`),
    input: find<HTMLInputElement>(`#login [name=${name}]`),
  }));
  const email = find<HTMLInputElement>('#login [name=email]');
  const password = find<HTMLInputElement>('#login [name=password]');
  const error = find('#login [role=alert]');
  const done = find('#login [role=status]');
  const submit = find<HTMLButtonElement>('#login [type=submit]');
  const change = find<HTMLButtonElement>('#switch');
  const forgot = find<HTMLButtonElement>('#forgot');
  const link = takeLink();
  let mode: Mode;

  const setMode = (next: Mode) => {
    mode = next;
    const { title: text, fields, other } = MODES[mode];
    title.textContent = submit.textContent = text;
    change.textContent = other;
    forgot.hidden = mode !== 'login';
    for (const { name, row, input } of rows)
      row.hidden = input.disabled = !(fields as readonly string[]).includes(name);
    // Tells password managers whether to fill in or to suggest a password.
    email.autocomplete = mode === 'register' ? 'email' : 'username';
    password.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
    error.textContent = done.textContent = '';
  };
  const focus = () => (mode === 'reset' ? password : email).focus();
  setMode(link?.purpose === 'reset' ? 'reset' : 'login');
  if (link?.purpose === 'confirm') void showConfirmation(link.token);

  change.addEventListener('click', () => {
    // Perhaps logged in already, which only a fresh page finds out.
    if (mode === 'reset') return location.reload();
    setMode(mode === 'login' ? 'register' : 'login');
    focus();
  });
  forgot.addEventListener('click', () => {
    setMode('forgot');
    focus();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(form));
    const buttons = [submit, change, forgot];
    for (const button of buttons) button.disabled = true;
    error.textContent = done.textContent = '';
    void request(mode, mode === 'reset' ? { ...fields, token: link?.token } : fields).then(
      (problem) => {
        for (const button of buttons) button.disabled = false;
        if (problem) {
          error.textContent = problem;
          return;
        }
        if (mode === 'forgot') {
          done.textContent = 'If this address has an account, the link is on its way.';
          return;
        }
        // This browser may have been in the game with the old password, so start from scratch.
        if (mode === 'reset') return location.reload();
        form.reset();
        setMode('login');
        onSuccess();
      },
    );
  });

  return {
    toggle(visible: boolean) {
      if (form.hidden !== visible) return;
      form.hidden = !visible;
      if (visible) focus();
    },
    /** Whoever follows a link for a new password sees this form even when logged in. */
    isResetting: () => mode === 'reset',
  };
}

/** Tells how confirming an address went. It works logged in or not, so it has a window of its own. */
async function showConfirmation(token: string) {
  const problem = await request('confirm', { token });
  const close = el('button', 'primary', 'Done');
  const dialog = el(
    'dialog',
    'window',
    el('h2', 'title caps', 'Email address'),
    el('p', problem ? 'error' : '', problem ?? 'Your email address is confirmed. Thank you!'),
    close,
  );
  dialog.ariaLabel = 'Email address';
  close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}
