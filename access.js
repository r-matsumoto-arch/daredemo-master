'use strict';
const kinds = {
  web: 'Webアプリ',
  gas: 'Google Apps Script',
  works: 'LINE WORKS Bot',
  both: 'GAS ＋ LINE WORKS Bot',
};
const activeVersion = () => (buildIndex < 0 ? p.builds.length - 1 : buildIndex);
const plan = () => p.builds.at(-1)?.plan;
let ticket = {},
  celebration,
  surveyForm = null,
  loginState = 'wait',
  loginNote = '';
const delivered = () => ['pending', 'sent'].includes(ticket.status);
const readyForAI = () => !!config.claude;
const logo = () => `<div class="brand" aria-label="ダレデモマスター">${mark()}<b>ダレデモ<em>マスター</em></b></div>`;
// Before the bridge answers: wait. No answer (not signed in to Google): open the Apps Script page to
// sign in, then reload. Another account: one line.
function lockedScreen(state = loginState, note = state === loginState ? loginNote : '') {
  loginState = state;
  loginNote = note;
  $('#bar').className = '';
  $('#bar').innerHTML = logo() + '<span class="secureCaption">TBM 社内用</span>';
  const line =
    note ||
    { denied: '@tb-m.com のアカウントでログインしてください。', nourl: '接続先が未設定です。' }[state] ||
    '';
  const actions =
    state === 'wait'
      ? '<div class="connecting" role="status" aria-label="接続中"><i></i><i></i><i></i></div>'
      : state === 'framed' || state === 'nourl' || state === 'origin'
        ? ''
        : `<button type="button" id="login" class="btn primary" data-action="login">
  <svg width="23" height="23" viewBox="0 0 24 24" aria-hidden="true"><path fill="white" d="M22.6 12.2c0-.8-.1-1.6-.2-2.2H12v4.2h6a5.4 5.4 0 0 1-2.3 3.6A6.7 6.7 0 1 1 16.5 7l3.2-3.1a11 11 0 1 0-7.7 19c6.3 0 10.6-4.4 10.6-10.7Z"/></svg>Googleにログイン${ic('arrow-up-right', 18)}</button>
  ${button('reload', '再読み込み', 'refresh-cw', 'outline reload')}`;
  const el = $('#main');
  el.className = 'entry';
  el.innerHTML = `<section class="welcome"><div class="loginCopy">
  <span class="eyebrow"><i></i>業務アプリ作成</span><h1>いつもの資料から、<br>使えるアプリへ。</h1>
  <div class="loginForm">${actions}<p id="loginError" role="alert">${esc(line)}</p></div></div>
  <div class="visual" inert aria-hidden="true"><div class="floatArt">${stack(1)}</div></div></section>`;
}
function autoTarget() {
  let s = [p.title, p.brief, p.spec?.headline || '', ...(p.spec?.sections || [])].join('\n');
  const gas = /\bGAS\b|Apps?\s*Script|アップスクリプト|ガスで/i.test(s);
  const bot = /line[\s　_-]*works|ラインワークス/i.test(s) && /bot|ボット|通知|トーク|配信|送信|応答/i.test(s);
  return gas && bot ? 'both' : bot ? 'works' : gas ? 'gas' : 'web';
}
function targetChoice() {
  return `<div class="targetChoice"><label for="target">作成するもの</label><select id="target">${Object.entries(
    { auto: '自動判定　' + kinds[autoTarget()], ...kinds },
  )
    .map(([key, v]) => `<option value="${key}" ${key === p.target ? 'selected' : ''}>${esc(v)}</option>`)
    .join('')}</select></div>`;
}
// Claude is missing: admins go to the key tab, everyone else is told to ask an admin.
function readySettings() {
  if (config.admin) return settings('keys');
  notify(KEY_MISSING, true);
}
// A request record from the server (team.status, team.submit, project.request) in the screen's terms:
// status sent | pending | withdrawn, progress = the AI team's 対応状況.
function ticketOf(r) {
  if (!r || typeof r !== 'object') return {};
  const s = String(r.status || '');
  const status = ['sent', ...TEAM_STATUSES].includes(s)
    ? 'sent'
    : ['withdrawn', '取り戻し済み'].includes(s)
      ? 'withdrawn'
      : s
        ? 'pending'
        : '';
  const at = r.at || r.createdAt || r.created || 0;
  return {
    status,
    progress: r.progress || (TEAM_STATUSES.includes(s) ? s : ''),
    receipt: r.receipt || '',
    version: r.version || '',
    at: typeof at === 'number' ? at : Date.parse(at) || 0,
    preferences: (r.choices || r.preferences || []).filter((x) => Number.isInteger(x)),
    notes: r.text ?? r.notes ?? '',
  };
}
async function loadReceipt() {
  ticket = p.id ? ticketOf(await call('team.status', { id: p.id })) : {};
  surveyForm = null;
}
// AI team inbox (admins). Items: requests as the server keeps them.
let inboxData = null;
function inboxItem(x) {
  const labels =
    x.labels || x.options || (x.choices || []).map((c) => (Number.isInteger(c) ? TEAM_OPTIONS[c] : c)).filter(Boolean);
  const at = x.at || x.createdAt || x.created || 0;
  return {
    receipt: String(x.receipt || ''),
    title: String(x.title || ''),
    email: String(x.email || x.owner || ''),
    at: typeof at === 'number' ? at : Date.parse(at) || 0,
    options: labels.map(String),
    notes: String(x.text ?? x.notes ?? ''),
    version: x.version ?? '',
    target: x.target || '',
    status: String(x.status || ''),
  };
}
async function openInbox() {
  if (!config.admin) throw Error('管理者のみ利用できます。');
  pop('AIチーム管理', '<div class="deskWait">読み込み中</div>', 'desk', true);
  const node = $('.deskWait');
  inboxData = null;
  try {
    const list = await call('team.inbox');
    inboxData = { items: (Array.isArray(list) ? list : list?.items || []).map(inboxItem) };
  } catch (e) {
    if (node.isConnected) node.innerHTML = '<p class="actionError">' + esc(e.message) + '</p>';
    return;
  }
  if (!node.isConnected) return;
  const { items } = inboxData;
  dialog.classList.add('deskMode');
  $('.modalbody', dialog).innerHTML = `<div class="desk">
 <div class="deskTop"><div><h2>仕上げの依頼<span>${items.length} 件</span></h2></div>
 <div class="row">${button('inbox', '更新', 'refresh-cw', 'outline')}</div></div>
 <div class="deskTools"><input type="search" id="queueSearch" aria-label="依頼を検索" placeholder="案件名・依頼者・受付番号"><select id="queueFilter" aria-label="対応状況"><option value="">すべて</option>${TEAM_STATUSES.map((t) => '<option>' + esc(t) + '</option>').join('')}</select></div>
 <div class="deskList"><div class="deskItems" aria-label="依頼一覧"></div><section id="deskDetail"></section></div></div>`;
  const draw = () => {
    const query = $('#queueSearch').value.toLowerCase(),
      filter = $('#queueFilter').value;
    const data = items
      .map((x, i) => ({ ...x, i }))
      .filter(
        (x) =>
          (!filter || x.status === filter) &&
          [x.title, x.email, x.receipt].join(' ').toLowerCase().includes(query),
      );
    $('.deskItems').innerHTML = data.length
      ? data
          .map(
            (x) =>
              `<button class="queueItem" data-action="queueRow:${x.i}"><span><small>${esc(new Date(x.at).toLocaleDateString('ja-JP'))}　#${esc(x.receipt)}</small><em class="state${TEAM_STATUSES.indexOf(x.status)}">${esc(x.status)}</em></span><strong>${esc(x.title)}</strong><small>${esc(x.email)}</small></button>`,
          )
          .join('')
      : '<p class="emptyList">依頼はありません。</p>';
    if (data.length) detail(data[0].i);
    else $('#deskDetail').innerHTML = '';
  };
  $('#queueSearch').oninput = draw;
  $('#queueFilter').onchange = draw;
  draw();
}
function detail(i) {
  const item = inboxData.items[i];
  $$('.queueItem').forEach((e) => e.classList.toggle('picked', e.dataset.action === 'queueRow:' + i));
  const due = new Date(item.at + 7 * 86400000).toLocaleDateString('ja-JP');
  $('#deskDetail').innerHTML =
    `<small>${esc(kinds[item.target] || item.target || '')}　v${esc(item.version)}　#${esc(item.receipt)}</small>
 <h2>${esc(item.title)}</h2><p>${esc(item.email)}<br>受付　${esc(new Date(item.at).toLocaleString('ja-JP'))}　返信目安　${esc(due)}</p><hr>
 <h3>仕上げの希望</h3><ul>${item.options.map((s) => '<li>' + esc(s) + '</li>').join('')}</ul>
 <p class="noteText">${esc(item.notes || '補足なし')}</p>${button('openFolder:' + i, 'フォルダを開く', 'folder-open', 'outline')}
 <div class="setupRow"><label for="newState">対応状況</label><select id="newState">${TEAM_STATUSES.map((s) => `<option ${s === item.status ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>${button('setState:' + i, '保存', 'check', 'primary')}</div><p role="alert" id="stateNotice"></p>`;
}
const deskCommands = ['inbox', 'queueRow', 'setState', 'openFolder'];
async function deskAction(a, i) {
  if (!config.admin) return;
  if (a === 'inbox') return openInbox();
  if (a === 'queueRow') return detail(i);
  const b = $('[data-action="' + a + ':' + i + '"]', dialog);
  if (b && b.disabled) return;
  // Open the tab synchronously so the browser does not block it; navigate once the URL is known.
  const tab = a === 'openFolder' ? window.open('about:blank', '_blank') : null;
  if (b) b.disabled = true;
  try {
    const { receipt } = inboxData.items[i];
    if (a === 'openFolder') {
      const { folderUrl: url } = await call('team.open', { receipt });
      if (!/^https:\/\/drive\.google\.com\//.test(url || '')) throw Error('フォルダを開けません。');
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else location.assign(url);
      return;
    }
    await call('team.update', { receipt, status: $('#newState').value });
    await openInbox();
    const n = inboxData ? inboxData.items.findIndex((x) => x.receipt === receipt) : -1;
    if (n >= 0 && $('#deskDetail')) detail(n);
    if ($('#stateNotice')) $('#stateNotice').textContent = '保存しました。';
  } catch (e) {
    if (tab) tab.close();
    const msg = $('#stateNotice');
    if (msg) msg.textContent = e.message;
    else notify(e.message, true);
  } finally {
    if (b) b.disabled = false;
  }
}
