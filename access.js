'use strict';
const kinds = {
  auto: '自動判定',
  gas: 'GASのみ',
  pages: 'チーム内展開できる無料Webアプリ（GitHub Pages＋GAS）',
  gcp: '全社展開できる有料Webアプリ（GCP）',
};
const plan = () => p.builds.at(-1)?.plan;
let ticket = {},
  celebration,
  loginState = 'wait',
  loginNote = '';
const delivered = () => ['pending', 'sent'].includes(ticket.status);
const readyForAI = () => !!config.claude;
const logo = () => `<div class="brand" aria-label="ダレデモマスター">${mark()}<b>ダレデモマスター</b></div>`;
const FEATURES = [
  ['AIが業務をヒアリング', 1],
  ['資料もシステムも自動で作成', 3],
  ['仕上げはAIチームへ依頼可能', 4],
];
// Before the bridge answers: wait. No answer (not signed in to Google): open the Apps Script page to
// sign in, then use the browser's reload. Another account: one line.
function lockedScreen(state = loginState, note = state === loginState ? loginNote : '') {
  loginState = state;
  loginNote = note;
  page = '';
  talkClose();
  $('#talk').classList.add('away');
  $('#main').hidden = false;
  shade();
  $('#bar').className = 'appbar';
  $('#bar').innerHTML = '<div class="barrow">' + logo() + '</div>';
  const line =
    note ||
    { denied: '@tb-m.com のアカウントでログインしてください。', nourl: '接続先が未設定です。' }[state] ||
    '';
  const actions =
    state === 'wait'
      ? '<div class="connecting" role="status"><span>確認しています</span><span class="progress"></span></div>'
      : state === 'framed' || state === 'nourl' || state === 'origin'
        ? ''
        : `<p class="callout">@tb-m.com のアカウントで使えます</p><button type="button" id="login" class="btn primary go" data-action="login">Googleにログイン${ic('arrow-up-right', 20)}</button>`;
  const el = $('#main');
  el.className = 'entry';
  el.innerHTML = `<section class="welcome"><div class="loginCopy">
  <h1>業務効率化システムを、<wbr>誰でも簡単に開発。</h1>
  <ul class="features">${FEATURES.map(([f, i]) => '<li>' + stepIcon(i) + '<span>' + f + '</span></li>').join('')}</ul>
  <div class="loginForm">${actions}<p id="loginError" role="alert">${esc(line)}</p></div></div>
  <div class="card visual" inert aria-hidden="true"><h2 class="band">開発の流れ</h2>${flowList(false)}</div></section>`;
}
// Choices saved before 2026-12-28 (web, works, both) in today's terms.
function withChoices(x) {
  if (['works', 'both'].includes(x.target)) Object.assign(x, { target: 'gas', bot: 'on' });
  if (!kinds[x.target]) x.target = 'auto';
  return x;
}
// A saved project in today's form. Until 2026-12-29 there were seven stages, and the steps had a screen of their own.
function tidyProject(x) {
  withChoices(x);
  x.step = Math.min(x.step, MAIN_STEPS);
  delete x.approved;
  delete x.advice;
  const steps = x.builds.at(-1)?.plan?.steps || [];
  x.done = steps.map((_, i) => !!x.done?.[i]);
  return x;
}
// 作成するもの, and LINE WORKS Bot (p.bot: auto | on | off). 自動判定 greys out the slider.
function targetChoice() {
  const auto = !['on', 'off'].includes(p.bot);
  return `<div class="targetChoice"><label for="target">作成するもの</label><select id="target">${Object.entries(kinds)
    .map(([key, v]) => `<option value="${key}" ${key === p.target ? 'selected' : ''}>${esc(v)}</option>`)
    .join('')}</select>
 <div class="botChoice"><b>LINE WORKS Bot</b><span class="slide"><span>使わない</span><input type="checkbox" role="switch" id="bot" aria-label="LINE WORKS Botを使う" ${p.bot === 'on' ? 'checked' : ''} ${auto ? 'disabled' : ''}><span>使う</span></span></div>
 <label class="botAuto"><input type="checkbox" id="botAuto" ${auto ? 'checked' : ''}>自動判定</label></div>`;
}
function botChanged() {
  const auto = $('#botAuto').checked;
  $('#bot').disabled = auto;
  p.bot = auto ? 'auto' : $('#bot').checked ? 'on' : 'off';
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
  };
}
// How far the AI team is, asked each time 06 is opened.
async function loadReceipt() {
  const project = p;
  const r = ticketOf(await call('team.status', { id: p.id }));
  if (p !== project || JSON.stringify(r) === JSON.stringify(ticket)) return;
  ticket = r;
  if (viewedStage() === 6 && !page) render();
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
const REPLY_DAYS = 7;
const dueOf = (x) => x.at + REPLY_DAYS * 86400000;
const late = (x) => x.status !== TEAM_STATUSES.at(-1) && Date.now() > dueOf(x);
const day = (t) => new Date(t).toLocaleDateString('ja-JP');
// Filters of the list, by number: 0 all, 1–3 the statuses, 4 past the reply date.
let desk = { filter: 0, query: '', name: '', wait: false, error: '' };
const deskFilters = () => [
  ['すべて', () => true],
  ...TEAM_STATUSES.map((t) => [t, (x) => x.status === t]),
  ['返信目安を過ぎた', late],
];
// Short names of the choices on the request form, in the order of TEAM_OPTIONS.
const OPTION_SHORT = ['デザイン', 'ほかの人と使う', 'セキュリティ', '外部サービス連携', 'その他'];
const TILE_ICONS = ['', 'mail', 'wrench', 'circle-check', 'calendar-days'];
const statusTag = (s) => `<span class="tag s${Math.max(0, TEAM_STATUSES.indexOf(s))}">${esc(s)}</span>`;
// 管理画面 (admins): the requests to the AI team at a glance. A screen of its own under the usual header.
async function openInbox(receipt) {
  if (!config.admin) throw Error('管理者のみ利用できます。');
  close();
  page = 'desk';
  desk = { filter: 0, query: '', name: '', wait: true, error: '' };
  render();
  window.scrollTo(0, 0);
  // The last known list is on screen at once; the server is asked behind it.
  const show = () => {
    const at = receipt && inboxData ? inboxData.items.findIndex((x) => x.receipt === receipt) : -1;
    if (at < 0) return;
    receipt = '';
    detail(at);
  };
  show();
  const before = JSON.stringify(inboxData);
  try {
    await Promise.all([
      call('team.inbox').then(takeInbox),
      adminView && Date.now() - viewAt < 60000 ? null : call('admin.settings').then(takeView),
    ]);
  } catch (e) {
    desk.error = e.message;
    if (inboxData) notify(e.message, true);
  }
  desk.wait = false;
  if (page !== 'desk') return;
  // A request that is open keeps its place in the list it was opened from.
  if (!dialog.open || before === JSON.stringify(inboxData)) drawDesk();
  show();
}
function takeInbox(list) {
  inboxData = { items: (Array.isArray(list) ? list : list?.items || []).map(inboxItem) };
}
function drawDesk() {
  const el = $('#main');
  const items = inboxData?.items || [];
  const filters = deskFilters();
  const count = (n) => items.filter(filters[n][1]).length;
  el.className = 'desk';
  const typing = ['queueSearch', 'adminName'].find((id) => document.activeElement?.id === id);
  el.innerHTML = `<h1>管理画面</h1>
 <div class="tiles">${[1, 2, 3, 4]
   .map(
     (n) =>
       `<button type="button" class="tile ${n === 4 && count(4) ? 'late' : ''}" data-action="deskFilter:${n}" aria-pressed="${desk.filter === n}"><span>${ic(TILE_ICONS[n], 20)}${esc(filters[n][0])}</span><b>${inboxData ? count(n) : '–'}<small>件</small></b></button>`,
   )
   .join('')}</div>
 <section class="card requests" aria-label="仕上げの依頼"><h2 class="band">仕上げの依頼</h2>
 <div class="toolrow deskTools"><div class="switch" role="group" aria-label="対応状況">${filters
   .slice(0, 4)
   .map(
     ([name], n) =>
       `<button type="button" data-action="deskFilter:${n}" class="${desk.filter === n ? 'on' : ''}" aria-pressed="${desk.filter === n}">${esc(name)}</button>`,
   )
   .join('')}</div><input type="search" id="queueSearch" value="${esc(desk.query)}" aria-label="依頼を検索" placeholder="案件名・依頼者・受付番号"></div>
 <div class="deskItems"></div></section>
 <div class="deskSide">${adminsCard()}
 <section class="card"><h2 class="band">週ごとの依頼</h2>${weekChart(items)}</section>
 <section class="card"><h2 class="band">仕上げの希望</h2>${wishChart(items)}</section>
 <section class="card"><h2 class="band">AIのキー</h2><div class="rows">${[
   ['OpenAI', config.openai],
   ['Claude', config.claude],
 ]
   .map(
     ([name, ok]) =>
       `<button type="button" class="rowlink" data-action="keys"><span>${name}</span><small class="${ok ? '' : 'late'}">${ok ? '登録済み' : '未登録'}</small>${ic('chevron-right', 18)}</button>`,
   )
   .join('')}</div></section></div>`;
  // Bar sizes go through CSSOM: the page allows no inline style attributes (CSP).
  $$('[data-size]', el).forEach((x) => x.style.setProperty('--size', x.dataset.size + '%'));
  $('#queueSearch').oninput = (e) => {
    desk.query = e.target.value;
    drawRequests();
  };
  $('#adminName').oninput = (e) => (desk.name = e.target.value);
  if (typing) {
    const box = $('#' + typing);
    box.focus({ preventScroll: true });
    box.setSelectionRange(box.value.length, box.value.length);
  }
  drawRequests();
}
function drawRequests() {
  const box = $('.deskItems');
  if (!box) return;
  const query = desk.query.toLowerCase(),
    [, fits] = deskFilters()[desk.filter];
  const list = (inboxData?.items || [])
    .map((x, i) => ({ ...x, i }))
    .filter((x) => fits(x) && [x.title, x.email, x.receipt].join(' ').toLowerCase().includes(query));
  box.innerHTML = list.length
    ? `<div class="queueHead" aria-hidden="true"><span>案件</span><span>受付</span><span>返信目安</span><span>状況</span></div>` +
      list
        .map(
          (x) =>
            `<button type="button" class="queueItem" data-action="queueRow:${x.i}"><span class="what"><strong>${esc(x.title)}</strong><small>${esc(x.email)}</small></span><span class="when"><i>受付</i>${esc(day(x.at))}</span><span class="when ${late(x) ? 'late' : ''}"><i>返信目安</i>${esc(day(dueOf(x)))}</span>${statusTag(x.status)}${ic('chevron-right', 18)}</button>`,
        )
        .join('')
    : `<p class="emptyList">${desk.error ? esc(desk.error) : desk.wait && !inboxData ? '読み込んでいます' : '依頼はありません。'}</p>`;
}
// Requests received in each of the last eight weeks (Monday to Sunday).
function weekChart(items) {
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const from = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - 7 * (7 - i));
    const to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 7);
    return { from, n: items.filter((x) => x.at >= +from && x.at < +to).length };
  });
  const top = Math.max(1, ...weeks.map((w) => w.n));
  return `<ol class="weeks">${weeks
    .map((w) => {
      const name = w.from.getMonth() + 1 + '/' + w.from.getDate();
      return `<li title="${name}の週　${w.n}件"><b>${w.n || ''}</b><span class="col" data-size="${Math.round((w.n / top) * 100)}"></span><small>${name}</small></li>`;
    })
    .join('')}</ol>`;
}
// How often each choice of the request form was picked.
function wishChart(items) {
  const rows = TEAM_OPTIONS.map((full, i) => ({ full, name: OPTION_SHORT[i] || full, n: items.filter((x) => x.options.includes(full)).length }));
  const top = Math.max(1, ...rows.map((r) => r.n));
  return `<ul class="wishes">${rows
    .map(
      (r) =>
        `<li title="${esc(r.full)}　${r.n}件"><span>${esc(r.name)}</span><span class="bar" data-size="${Math.round((r.n / top) * 100)}"></span><b>${r.n}</b></li>`,
    )
    .join('')}</ul>`;
}
function detail(i) {
  const item = inboxData.items[i];
  pop(
    '依頼の内容',
    `<h3 class="reqTitle">${esc(item.title)}</h3>
 <dl class="facts"><dt>依頼者</dt><dd>${esc(item.email)}</dd><dt>受付</dt><dd>${esc(new Date(item.at).toLocaleString('ja-JP', { dateStyle: 'medium', timeStyle: 'short' }))}</dd><dt>返信目安</dt><dd class="${late(item) ? 'late' : ''}">${esc(day(dueOf(item)))}</dd><dt>受付番号</dt><dd>${esc(item.receipt)}</dd>
 <dt>仕上げの希望</dt><dd><ul>${item.options.map((s) => '<li>' + esc(s) + '</li>').join('')}</ul></dd>${item.notes ? `<dt>補足</dt><dd class="noteText">${esc(item.notes)}</dd>` : ''}</dl>
 ${button('openFolder:' + i, 'フォルダを開く', 'folder-open', 'outline')}
 <div class="setupRow"><label for="newState">対応状況</label><select id="newState">${TEAM_STATUSES.map((s) => `<option ${s === item.status ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>${button('setState:' + i, '保存', 'check', 'primary')}</div><p class="linkFeedback" role="status" id="stateNotice"></p>`,
    'desk',
  );
}
const deskCommands = ['inbox', 'deskFilter', 'queueRow', 'setState', 'openFolder', 'adminAdd', 'adminAsk', 'adminDrop'];
async function deskAction(a, i) {
  if (!config.admin) return;
  if (a === 'inbox') return openInbox();
  if (a.startsWith('admin')) return adminsAction(a, i);
  if (a === 'deskFilter') {
    // A tile pressed again shows everything.
    desk.filter = desk.filter === i && i ? 0 : i;
    drawDesk();
    $(`[data-action="deskFilter:${i}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (a === 'queueRow') return detail(i);
  const b = $('[data-action="' + a + ':' + i + '"]', dialog);
  if (b && b.disabled) return;
  // Open the tab synchronously so the browser does not block it; navigate once the URL is known.
  const tab = a === 'openFolder' ? window.open('about:blank', '_blank') : null;
  if (b) b.disabled = true;
  try {
    const item = inboxData.items[i];
    if (a === 'openFolder') {
      const { folderUrl: url } = await call('team.open', { receipt: item.receipt });
      if (!/^https:\/\/drive\.google\.com\//.test(url || '')) throw Error('フォルダを開けません。');
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else location.assign(url);
      return;
    }
    const status = $('#newState').value;
    await call('team.update', { receipt: item.receipt, status });
    item.status = status;
    if (page === 'desk') drawDesk();
    const note = $('#stateNotice');
    if (note) {
      note.classList.remove('invalid');
      note.textContent = '保存しました。';
    }
  } catch (e) {
    if (tab) tab.close();
    const msg = $('#stateNotice');
    if (msg) {
      msg.textContent = e.message;
      msg.classList.add('invalid');
    } else notify(e.message, true);
  } finally {
    if (b) b.disabled = false;
  }
}
