type Action = 'login' | 'register' | 'logout';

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

/** The form for logging in and registering. */
export function createLogin(onSuccess: () => void) {
  const find = <T extends Element>(selector: string) => {
    const element = document.querySelector<T>(selector);
    if (!element) throw new Error(`Missing ${selector} element`);
    return element;
  };
  const form = find<HTMLFormElement>('#login');
  const title = find('#login h2');
  const nickname = find<HTMLElement>('#nickname');
  const nicknameInput = find<HTMLInputElement>('#login [name=nickname]');
  const email = find<HTMLInputElement>('#login [name=email]');
  const password = find<HTMLInputElement>('#login [name=password]');
  const error = find('#login [role=alert]');
  const submit = find<HTMLButtonElement>('#login [type=submit]');
  const change = find<HTMLButtonElement>('#switch');
  let action: 'login' | 'register';

  const setAction = (next: typeof action) => {
    action = next;
    const registering = action === 'register';
    title.textContent = submit.textContent = registering ? 'Create account' : 'Log in';
    change.textContent = registering ? 'I already have an account' : 'Create an account';
    nickname.hidden = nicknameInput.disabled = !registering;
    // Tells password managers whether to fill in or to suggest a password.
    email.autocomplete = registering ? 'email' : 'username';
    password.autocomplete = registering ? 'new-password' : 'current-password';
    error.textContent = '';
  };
  setAction('login');

  change.addEventListener('click', () => {
    setAction(action === 'login' ? 'register' : 'login');
    email.focus();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(form));
    submit.disabled = change.disabled = true;
    error.textContent = '';
    void request(action, fields).then((problem) => {
      submit.disabled = change.disabled = false;
      if (problem) {
        error.textContent = problem;
        return;
      }
      form.reset();
      setAction('login');
      onSuccess();
    });
  });

  return {
    toggle(visible: boolean) {
      if (form.hidden !== visible) return;
      form.hidden = !visible;
      if (visible) email.focus();
    },
  };
}
