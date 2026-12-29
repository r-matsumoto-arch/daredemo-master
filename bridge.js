'use strict';
// Connection to the Apps Script web app. A hidden frame (?mode=bridge) hands over a MessageChannel port;
// every call goes port → google.script.run.bridgeApi(action, JSON) and comes back as {id, ok, data | error}.
// The server checks the signed-in Google account on every call; nothing here is trusted for identity.
(function () {
  const CONNECT_MS = 15000;
  const DEFAULT_MS = 120000;
  const TIMEOUTS = { 'task.work': 360000, 'system.deploy': 360000 };
  // Changing calls that must not run twice: retried only when the server says nothing was run.
  const STRICT = new Set(['task.run', 'team.submit', 'projects.save']);
  // Read-only calls: also retried after a dropped connection.
  const READS = new Set([
    'init',
    'projects.list',
    'projects.get',
    'projects.open',
    'slides.thumbs',
    'task.status',
    'system.live',
    'system.sync',
    'team.status',
    'team.inbox',
    'admin.keys',
    'admin.settings',
    'admin.check',
    'admin.models',
    'hearing.context',
    'gen.status',
    'gen.mine',
    'conv.list',
    'conv.get',
    'history',
  ]);
  const CODES = /^(AUTH|KEY|LIMIT|BUSY|CONFLICT|NOTFOUND|TOOBIG):\s*/;
  const CROWDED = /too many simultaneous invocations|simultaneous executions|service invoked too many times/i;
  const DROPPED = /networkerror|network error|connection failure|http 0\b|failed to fetch/i;
  const GAS = /^https:\/\/script\.google\.com\/[^\s"'<>]*$/;
  let port = null,
    seq = 0,
    ready = null,
    frame = null;
  const pending = new Map();

  function gasUrl() {
    const url = String((window.APP_CONFIG && window.APP_CONFIG.GAS_URL) || '').trim();
    return GAS.test(url) ? url : '';
  }
  function fail(message, code, extra) {
    const e = new Error(message);
    e.code = code || '';
    return Object.assign(e, extra || {});
  }
  // Server messages may carry a logic prefix (AUTH:, KEY: …). It becomes e.code; the text is shown as is.
  function serverError(raw) {
    let text = String(raw == null ? '' : raw)
      .replace(/^(?:Error|Exception|ScriptError|TypeError):\s*/i, '')
      .trim();
    const m = text.match(CODES);
    const code = m ? m[1] : '';
    if (m) text = text.slice(m[0].length).trim();
    return fail(text || 'エラーが発生しました。もう一度お試しください。', code);
  }
  // Messages from the bridge come from Apps Script's sandbox frames inside our own hidden frame.
  function fromBridge(ev) {
    let host = '';
    try {
      const u = new URL(ev.origin);
      if (u.protocol !== 'https:') return false;
      host = u.hostname;
    } catch {
      return false;
    }
    if (!/(^|\.)googleusercontent\.com$/.test(host)) return false;
    let w = ev.source;
    for (let i = 0; i < 5 && w; i++) {
      if (frame && w === frame.contentWindow) return true;
      if (w === w.parent) break;
      w = w.parent;
    }
    return false;
  }
  function receive(m) {
    const r = m.data || {};
    const job = pending.get(r.id);
    if (!job) return;
    pending.delete(r.id);
    clearTimeout(job.timer);
    if (r.ok) job.resolve(r.data);
    else job.reject(serverError(r.error));
  }
  // boot: also bring what the first screen needs (init, and the project with this id) with the connection,
  // which saves a round trip. {email, admin, boot}; boot is null when the server had nothing to add.
  function connect(boot) {
    if (ready) return ready;
    ready = new Promise((resolve, reject) => {
      const base = gasUrl();
      if (!base) return reject(fail('接続先が未設定です。', 'NOURL'));
      const ifr = document.createElement('iframe');
      frame = ifr;
      ifr.src =
        base +
        (base.includes('?') ? '&' : '?') +
        'mode=bridge&o=' +
        encodeURIComponent(location.origin) +
        (boot ? '&boot=1' + (boot.id ? '&p=' + encodeURIComponent(boot.id) : '') : '');
      ifr.title = 'サーバー接続';
      ifr.className = 'bridgeFrame';
      ifr.tabIndex = -1;
      ifr.width = '1';
      ifr.height = '1';
      ifr.setAttribute('aria-hidden', 'true');
      // CSSOM only (no style attribute): allowed by the page's CSP.
      for (const [k, v] of [
        ['position', 'absolute'],
        ['left', '-9999px'],
        ['top', '0'],
        ['width', '1px'],
        ['height', '1px'],
        ['border', '0'],
      ])
        ifr.style.setProperty(k, v);
      const timer = setTimeout(() => {
        window.removeEventListener('message', onMessage);
        reject(fail('Googleにログインしてください。', 'TIMEOUT'));
      }, CONNECT_MS);
      function onMessage(ev) {
        const d = ev.data;
        if (d && d.__dm === 'origin' && fromBridge(ev)) {
          clearTimeout(timer);
          window.removeEventListener('message', onMessage);
          reject(fail('このURLからは使えません。管理者に連絡してください。', 'ORIGIN'));
          return;
        }
        if (!d || d.__dm !== 'ready' || !ev.ports || !ev.ports[0] || !fromBridge(ev)) return;
        clearTimeout(timer);
        window.removeEventListener('message', onMessage);
        if (!d.allowed) {
          reject(fail('@tb-m.com のアカウントでログインしてください。', 'DENIED', { email: String(d.email || '') }));
          return;
        }
        port = ev.ports[0];
        port.onmessage = receive;
        resolve({ email: String(d.email || ''), admin: !!d.admin, boot: d.boot || null });
      }
      window.addEventListener('message', onMessage);
      (document.body || document.documentElement).appendChild(ifr);
    });
    ready.catch(() => {
      ready = null;
      port = null;
      if (frame) frame.remove();
      frame = null;
    });
    return ready;
  }
  function send(action, payload, ms) {
    return new Promise((resolve, reject) => {
      const id = ++seq;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(fail('サーバーの応答がありません。もう一度お試しください。', 'TIMEOUT'));
      }, ms);
      pending.set(id, { resolve, reject, timer });
      try {
        port.postMessage({ id, action, payload: payload || {} });
      } catch (e) {
        pending.delete(id);
        clearTimeout(timer);
        reject(fail('送信できませんでした。', 'CLIENT'));
      }
    });
  }
  // Busy: the server took no lock and did nothing. Crowded: Apps Script refused the run.
  // A dropped connection may have run the call, so only reads are sent again.
  function retryable(e, action) {
    if (e.code === 'BUSY') return true;
    if (CROWDED.test(e.message)) return true;
    if (STRICT.has(action)) return false;
    return READS.has(action) && DROPPED.test(e.message);
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // 1–2 s, then longer (up to 8–16 s): about 45 s in all, so a rush of people at the same moment gets through.
  const RETRIES = 6;
  const backoff = (n) => Math.min(8000, 1000 * 2 ** n) * (1 + Math.random());
  async function call(action, payload, opts) {
    const ms = (opts && opts.timeout) || TIMEOUTS[action] || DEFAULT_MS;
    await connect();
    for (let n = 0; ; n++) {
      try {
        return await send(action, payload, ms);
      } catch (e) {
        if (n >= RETRIES || !retryable(e, action)) throw e;
        await sleep(backoff(n));
      }
    }
  }
  function loginUrl() {
    return gasUrl();
  }
  window.Bridge = Object.freeze({ connect, call, loginUrl });
})();
