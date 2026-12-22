import type { AccountInfo } from '@damn/shared';
import { request } from './login.js';
import { createButton, el } from './ui/components.js';

interface Field {
  name: 'password' | 'newPassword' | 'email';
  label: string;
  autocomplete: AutoFill;
}
const PASSWORD: Field = {
  name: 'password',
  label: 'Password',
  autocomplete: 'current-password',
};

/** The window where players look after the safety of their account. */
export function createAccountWindow() {
  const content = el('div', 'content');
  const dialog = el('dialog', 'window account', content);
  dialog.ariaLabel = 'Account';
  const title = (text: string) => el('h2', 'title caps', text);
  const alert = () => {
    const error = el('p', 'error');
    error.role = 'alert';
    return error;
  };

  /** `done` tells what has just been changed. */
  async function showInfo(done = '') {
    const close = createButton('Done', () => dialog.close(), 'primary');
    let info: AccountInfo;
    try {
      const response = await fetch('/api/account');
      // The session ended elsewhere, and a fresh page shows the login form.
      if (response.status === 401) return location.reload();
      if (!response.ok) throw new Error(`The server answered ${response.status}`);
      info = (await response.json()) as AccountInfo;
    } catch (problem) {
      console.error(problem);
      const error = alert();
      error.textContent = 'Cannot load the account. Try again later.';
      content.replaceChildren(title('Account'), error, close);
      return;
    }
    const { email, emailConfirmed, nickname, otherSessions, canSendEmail } = info;
    const message = el('p', 'done', done);
    message.role = 'status';
    const error = alert();
    /** A button that needs no form. */
    const act = (text: string, action: 'account/confirm' | 'account/logout-others', ok: string) => {
      const button = createButton(text, () => {
        button.disabled = true;
        void request(action).then((problem) => {
          if (!problem) return showInfo(ok);
          button.disabled = false;
          message.textContent = '';
          error.textContent = problem;
        });
      });
      return button;
    };
    const others = act('Log out other browsers', 'account/logout-others', 'Logged out elsewhere.');
    others.disabled = otherSessions === 0;
    content.replaceChildren(
      title(nickname),
      el(
        'p',
        '',
        email,
        ' ',
        emailConfirmed
          ? el('span', 'muted', '(confirmed)')
          : el('span', 'error', '(not confirmed)'),
      ),
      ...(!emailConfirmed && canSendEmail
        ? [act('Send the link again', 'account/confirm', 'The link is on its way.')]
        : []),
      createButton('Change password', () =>
        showForm(
          'Change password',
          'Other browsers will be logged out.',
          'account/password',
          [
            { ...PASSWORD, label: 'Current' },
            { name: 'newPassword', label: 'New', autocomplete: 'new-password' },
          ],
          () => showInfo('Your password is changed.'),
        ),
      ),
      createButton('Change email', () =>
        showForm(
          'Change email',
          'You will log in with the new address.',
          'account/email',
          [{ name: 'email', label: 'New email', autocomplete: 'email' }, PASSWORD],
          () => showInfo('Your address is changed.'),
        ),
      ),
      others,
      createButton(
        'Delete account',
        () =>
          showForm(
            'Delete account',
            'All your characters and items will be gone for good.',
            'account/delete',
            [PASSWORD],
            () => location.reload(),
          ),
        'link',
      ),
      message,
      error,
      close,
    );
  }

  function showForm(
    text: string,
    explanation: string,
    action: 'account/password' | 'account/email' | 'account/delete',
    fields: Field[],
    onDone: () => unknown,
  ) {
    const error = alert();
    const ok = el('button', 'primary', text);
    const back = createButton('Back', () => void showInfo());
    const inputs = fields.map(({ name, autocomplete }) => {
      const input = el('input');
      const isEmail = name === 'email';
      Object.assign(input, { name, autocomplete, type: isEmail ? 'email' : 'password' });
      input.maxLength = isEmail ? 254 : 128;
      return input;
    });
    const form = el(
      'form',
      '',
      title(text),
      el('p', '', explanation),
      ...inputs.map((input, i) =>
        el('label', 'field', el('span', '', fields[i]?.label ?? ''), input),
      ),
      error,
      el('div', 'actions', back, ok),
    );
    // The server explains what is wrong, so the browser's own messages never appear.
    form.noValidate = true;
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      ok.disabled = back.disabled = true;
      error.textContent = '';
      void request(action, Object.fromEntries(new FormData(form))).then((problem) => {
        ok.disabled = back.disabled = false;
        if (problem) error.textContent = problem;
        else onDone();
      });
    });
    content.replaceChildren(form);
    inputs[0]?.focus();
  }

  // Before everyone else, or the same key press would also open the settings.
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.code !== 'Escape' || !dialog.open) return;
      event.preventDefault();
      dialog.close();
    },
    { capture: true },
  );
  // Nothing typed stays behind.
  dialog.addEventListener('close', () => content.replaceChildren());

  return {
    dialog,
    open() {
      content.replaceChildren(title('Account'), el('p', 'muted', 'Loading…'));
      dialog.showModal();
      void showInfo();
    },
  };
}
