(function () {
  'use strict';

  const SALT_HEX = '45eb47cfd983db44f0bb3098e9d99bc8';
  const EXPECTED_HEX = 'fe82adc52fd2c68ce78048e968c8aa3b66a3a16448f02a86a1be72206477eb9b';
  const ITERATIONS = 200000;
  const SESSION_KEY = 'accounting-app-unlocked-v1';
  const LOCK_CLASS = 'app-password-locked';

  function isUnlocked() {
    try {
      return sessionStorage.getItem(SESSION_KEY) === '1';
    } catch (_) {
      return false;
    }
  }

  const style = document.createElement('style');
  style.textContent = `
    html.${LOCK_CLASS} body > :not(#app-password-lock) { display: none !important; }
    #app-password-lock {
      box-sizing: border-box; min-height: 100vh; display: grid; place-items: center;
      padding: 24px; background: #f3f6f5; color: #17221f;
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    #app-password-lock, #app-password-lock * { box-sizing: border-box; }
    #app-password-lock .password-card {
      width: min(100%, 360px); padding: 24px; border: 1px solid #dce5e2;
      border-radius: 14px; background: #fff; box-shadow: 0 8px 28px rgba(20, 50, 42, .08);
    }
    #app-password-lock h1 { margin: 0 0 18px; font-size: 19px; font-weight: 700; }
    #app-password-lock label { display: block; margin-bottom: 7px; font-size: 14px; }
    #app-password-lock input {
      width: 100%; min-height: 44px; padding: 9px 12px; border: 1px solid #aebdb8;
      border-radius: 8px; font: inherit; direction: ltr; text-align: left;
    }
    #app-password-lock input:focus { outline: 2px solid #16836c; outline-offset: 1px; }
    #app-password-lock button {
      width: 100%; min-height: 42px; margin-top: 14px; border: 0; border-radius: 8px;
      background: #0f5c4d; color: white; font: inherit; font-weight: 650; cursor: pointer;
    }
    #app-password-lock button:disabled { opacity: .65; cursor: wait; }
    #app-password-lock .password-error { margin: 12px 0 0; color: #a52828; font-size: 13px; }
  `;
  document.head.appendChild(style);
  if (!isUnlocked()) document.documentElement.classList.add(LOCK_CLASS);

  function fromHex(hex) {
    const out = new Uint8Array(hex.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    return out;
  }

  async function matchesPassword(value) {
    const key = await crypto.subtle.importKey(
      'raw', new TextEncoder().encode(value), 'PBKDF2', false, ['deriveBits']
    );
    const bits = await crypto.subtle.deriveBits({
      name: 'PBKDF2',
      salt: fromHex(SALT_HEX),
      iterations: ITERATIONS,
      hash: 'SHA-256'
    }, key, 256);
    const actual = new Uint8Array(bits);
    const expected = fromHex(EXPECTED_HEX);
    let difference = 0;
    for (let i = 0; i < expected.length; i++) difference |= actual[i] ^ expected[i];
    return difference === 0;
  }

  function start(onUnlock) {
    if (isUnlocked()) {
      document.documentElement.classList.remove(LOCK_CLASS);
      onUnlock();
      return;
    }

    const screen = document.createElement('main');
    screen.id = 'app-password-lock';
    screen.dir = 'rtl';
    screen.lang = 'ar';
    screen.innerHTML = `
      <section class="password-card" aria-labelledby="app-password-title">
        <h1 id="app-password-title">أدخل كلمة المرور</h1>
        <form id="app-password-form">
          <label for="app-password-input">كلمة المرور</label>
          <input id="app-password-input" name="password" type="password" autocomplete="current-password" required>
          <button id="app-password-submit" type="submit">دخول</button>
          <p id="app-password-error" class="password-error" role="alert" hidden></p>
        </form>
      </section>
    `;
    document.body.prepend(screen);

    const form = screen.querySelector('#app-password-form');
    const input = screen.querySelector('#app-password-input');
    const button = screen.querySelector('#app-password-submit');
    const error = screen.querySelector('#app-password-error');

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      button.disabled = true;
      error.hidden = true;
      try {
        if (await matchesPassword(input.value)) {
          try {
            sessionStorage.setItem(SESSION_KEY, '1');
          } catch (_) {
            throw new Error('session storage unavailable');
          }
          document.documentElement.classList.remove(LOCK_CLASS);
          screen.remove();
          onUnlock();
          return;
        }
        error.textContent = 'كلمة المرور غير صحيحة';
        error.hidden = false;
        input.select();
      } catch (_) {
        error.textContent = 'تعذر التحقق، حاول مرة أخرى';
        error.hidden = false;
      } finally {
        button.disabled = false;
      }
    });

    input.focus();
  }

  window.PasswordLock = { start: start };
})();
