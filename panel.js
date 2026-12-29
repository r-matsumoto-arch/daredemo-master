'use strict';
// Right side of the screen: the documents, and what was made. The spreadsheet and the app are the real ones (Google's pages in
// frames); the code is shown as text. One place at the top right opens the same thing in a tab of Chrome.
const real = () => plan()?.auto === true;
const deployed = () => real() && p.system?.v === p.builds.length;
const screenOf = (x) => (x?.files || []).find((f) => f.name.toLowerCase() === 'index.html');
// The file on the コード tab, by name (it stays chosen when a new version comes).
let codeName = '';
const codeFiles = () => currentBuild()?.plan?.files || [];
const codeIndex = () => Math.max(0, codeFiles().findIndex((f) => f.name === codeName));
function currentBuild() {
  return buildIndex < 0 ? p.builds.at(-1) : p.builds[buildIndex];
}
const safeURL = (url) => (/^https:\/\/(?:docs|drive)\.google\.com\//.test(url || '') ? esc(url) : '');
const safeLink = (url) => (/^https:\/\/(?:(?:docs|drive|script)\.google\.com|[a-z0-9-]+\.github\.io)\//.test(url || '') ? esc(url) : '');
const openTab = (url, label = '<span class="where">Chromeのタブで</span>開く') =>
  safeLink(url)
    ? `<a class="btn outline openTab" target="_blank" rel="noopener noreferrer" href="${safeLink(url)}"><span>${label}</span>${ic('external-link', 16)}</a>`
    : '';

// ---------------------------------------------------------------- 資料

// The hearing makes two documents: 要件定義書 and システム説明 (a Google slide deck, TBM template, with one page for the current
// flow). Projects made 2026-12-22 to 12-29 have the current flow as a deck of its own (flowUrl); the oldest have no deck
// (HTML slides drawn here).
const DECKS = { asis: { link: 'flowUrl', kind: 'flow' }, deck: { link: 'slidesUrl', kind: 'slides' } };
const hasDeck = (k = 'deck') => !!safeURL(p.hearing?.[DECKS[k].link]);
const deckName = (k = 'deck') => (k === 'asis' ? '現在の業務フロー' : 'システム説明');
// Only page images from Google's image host go into <img> (the page's CSP allows that host only).
const shotURL = (u) => (/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.googleusercontent\.com\//i.test(String(u || '')) ? esc(u) : '');
const deckKey = (k) => p.id + ' ' + (p.hearing?.[DECKS[k].link] || '');
const deckOf = (k) => {
  const d = decks[deckKey(k)];
  return d && !(d.until < Date.now()) ? d : { state: '', thumbs: [] };
};
// Take the server's answer. The images are fetched here and now, so that the tab opens with them.
function takePages(mine, r) {
  const list = (Array.isArray(r?.thumbs) ? r.thumbs : []).slice(0, 60).map((u) => (shotURL(u) ? String(u) : ''));
  if (list.length) {
    mine.thumbs = list;
    if (r.left > 0) mine.until = Date.now() + r.left;
    mine.images = list.filter(Boolean).map((u) => {
      const img = new Image();
      img.referrerPolicy = 'no-referrer';
      img.src = u;
      return img;
    });
  }
  mine.state = mine.thumbs.length ? 'done' : 'error';
  if (mine.state === 'error') mine.until = Date.now() + 15000; // the tab may be tried again
}
async function loadDeck(k) {
  if (!p.id || !hasDeck(k) || deckOf(k).state) return;
  const id = p.id,
    key = deckKey(k),
    mine = { state: 'loading', thumbs: [], at: Date.now() };
  decks[key] = mine;
  // Google limits page images per minute for everyone together: pages still missing are asked for again.
  for (let n = 0; n < 6; n++) {
    if (n) {
      await sleep(15000);
      if (decks[key] !== mine) return;
      if (p.id !== id) return void delete decks[key];
    }
    let r = null;
    try {
      r = await call('slides.thumbs', { id, deck: DECKS[k].kind });
    } catch {}
    if (decks[key] !== mine) return;
    takePages(mine, r);
    if (view === k && deckOf(k) === mine) renderRight();
    if (!r?.more) return;
  }
}
// Page images stop loading about 30 minutes after they were made: get new ones.
function renewDeck(k) {
  if (!deckOf(k).at || Date.now() - deckOf(k).at < 300000) return;
  delete decks[deckKey(k)];
  loadDeck(k);
}
// Pages of a slides tab: the Google slide images, or the HTML slides of an older project.
const deckPages = (k) => (hasDeck(k) ? (deckOf(k).state === 'done' ? deckOf(k).thumbs : []) : pages());
// Every page, one under the other: the tab scrolls through the deck.
function deckView(k) {
  const list = deckPages(k);
  const pageHTML = hasDeck(k)
    ? (u, i) =>
        `<div class="slidebox shot">${shotURL(u) ? `<img src="${shotURL(u)}" alt="${deckName(k)} ${i + 1}枚目" referrerpolicy="no-referrer">` : ''}</div>`
    : (l, i) => `<div class="slidebox">${sheetHTML(l, i)}</div>`;
  const state = deckOf(k).state;
  const wait = !hasDeck(k)
    ? ''
    : state === 'error'
      ? '<p class="deckwait">画像を読み込めませんでした。<wbr>右上のボタンから、Chromeのタブで開けます。</p>'
      : '<div class="slidebox shot waiting"><p role="status">スライドを読み込んでいます</p></div>' + '<div class="slidebox shot waiting"></div>'.repeat(2);
  return `<div class="scroll slidezone">${list.map(pageHTML).join('') || wait}</div>`;
}
// The page being read (1, 2, …): the first one whose lower half is still on screen.
function slideInView() {
  const zone = $('.slidezone');
  if (!zone) return 1;
  const top = zone.getBoundingClientRect().top;
  const boxes = $$('.slidebox', zone);
  const i = boxes.findIndex((x) => {
    const r = x.getBoundingClientRect();
    return r.top + r.height / 2 > top;
  });
  return i < 0 ? boxes.length || 1 : i + 1;
}

// ---------------------------------------------------------------- 画面のイメージ

// The picture of a screen (GCP, and projects made before 2026-12-29): preview.html (its own CSP blocks all network) in a
// frame sandboxed without allow-same-origin. The page asks for the HTML once it is ready and gets the chosen version only.
const previewFrame = (title) =>
  `<iframe class="previewFrame" title="${esc(title)}" sandbox="allow-scripts allow-forms allow-modals allow-downloads" referrerpolicy="no-referrer"></iframe>`;
const framed = new WeakMap();
function previewSource(b) {
  let code = b.html;
  // The bundled local template may hand typed rows to the studio for CSV (see the listener below).
  if (b.model) code = code.replace(/<head>/i, '<head><script>window.FORMA_LOCAL_FRAME=true;<\/script>');
  return guarded(code);
}
function attachFrame(node) {
  const b = currentBuild();
  if (!node || !b) return;
  framed.set(node, previewSource(b));
  node.src = 'preview.html';
}
const ourFrame = (source) => $$('iframe.previewFrame').find((f) => f.contentWindow === source);
window.addEventListener('message', (event) => {
  if (event.origin !== 'null' || event.data?.__dm !== 'previewReady') return;
  const f = ourFrame(event.source);
  if (!f || !framed.has(f)) return;
  const html = framed.get(f);
  framed.delete(f);
  event.source.postMessage({ __dm: 'preview', html }, '*');
});
// The frame may only request a CSV derived from typed rows. No URLs, filenames or HTML are accepted.
let lastExport = 0;
window.addEventListener('message', (event) => {
  if (event.origin !== 'null' || event.data?.kind !== 'forma-table' || !currentBuild()?.model) return;
  if (!ourFrame(event.source)) return;
  if (Date.now() - lastExport < 650) return;
  const rows = event.data.rows;
  if (
    !Array.isArray(rows) ||
    !rows.length ||
    rows.length > 10001 ||
    rows.some(
      (r) => !Array.isArray(r) || r.length > 120 || r.some((v) => typeof v !== 'string' || v.length > 5000),
    )
  )
    return;
  lastExport = Date.now();
  const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  download('\ufeff' + csv, nameFor('確認一覧.csv'), 'text/csv;charset=utf-8');
  notify(rows.length - 1 + '件をCSVに書き出しました。');
});

// ---------------------------------------------------------------- 作ったもの（スプレッドシートと画面の実物）

// The published page that is known to be visible, by its stamp. Until then the link leads to the page inside the company.
let publicStamp = '';
const publicUrl = () => (p.system?.pagesUrl && publicStamp === p.system.stamp ? p.system.pagesUrl : '');
// GitHub Pages needs about a minute until a new page can be seen.
async function watchPages() {
  const project = p,
    s = p.system;
  if (!s?.pagesUrl || publicStamp === s.stamp) return;
  if (Date.now() - (s.at || 0) > 600000) {
    publicStamp = s.stamp;
    return renderRight();
  }
  for (let n = 0; n < 30; n++) {
    let r = null;
    try {
      r = await call('system.live', { id: project.id });
    } catch {}
    if (p !== project || p.system?.stamp !== s.stamp) return;
    if (r?.live) {
      publicStamp = s.stamp;
      return renderRight();
    }
    await sleep(6000);
    if (p !== project) return;
  }
}
// The real things stay loaded while other tabs are open. They load again for another address, the app also for a new version.
const liveKinds = {
  sheet: { title: 'スプレッドシート', url: () => p.system?.sheetUrl, key: () => p.system?.sheetUrl },
  app: { title: '画面', url: () => p.system?.webUrl, key: () => p.system?.webUrl + ' ' + p.system?.v },
};
const livePane = (kind) => $(`#right .live[data-kind="${kind}"]`);
let allowTimer = 0;
function placeLive(r) {
  const shown = real() && liveKinds[view] && safeLink(liveKinds[view].url()) ? view : '';
  for (const box of $$('.live', r)) {
    const k = liveKinds[box.dataset.kind];
    if (!real() || box.dataset.key !== k.key()) box.remove();
    else box.hidden = box.dataset.kind !== shown;
  }
  if (shown && !livePane(shown)) {
    const k = liveKinds[shown];
    const box = document.createElement('div');
    box.className = 'live';
    box.dataset.kind = shown;
    box.dataset.key = k.key();
    // No way out of its frame for generated code: the page around it cannot be sent elsewhere.
    box.innerHTML = `<div class="switching" role="status" hidden><p>新しい版に切り替えています<wbr>（1分ほど）</p><span class="progress"></span></div><p class="askAllow" hidden><span>はじめに、<wbr>Googleの許可が必要です。</span>${button('allowApp', '許可する', '', 'primary')}<small>開いたタブで「Review Permissions」→「次へ」→<wbr>四角にチェックを入れて「次へ」</small></p><iframe title="${esc(k.title)}" referrerpolicy="no-referrer" allow="clipboard-write" ${shown === 'app' ? 'sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads"' : ''}></iframe>`;
    $('.livePanes', r).append(box);
    $('iframe', box).src = k.url();
    if (shown === 'app') {
      const age = Date.now() - (p.system.at || 0);
      switchUntil = p.system.v > 1 && age < 90000 ? Date.now() + 90000 - Math.max(0, age) : 0;
      $('.switching', box).hidden = !switchUntil;
      askLater(box);
    }
  }
  $('.livePanes', r).hidden = !shown;
  return shown;
}
// The app reports itself when it runs (System.js: say). Nothing heard: Google is waiting for the reader's permission.
function askLater(box) {
  clearTimeout(allowTimer);
  allowTimer = setTimeout(() => {
    if (!box.isConnected || box.dataset.ready) return;
    $('.switching', box).hidden = true;
    $('.askAllow', box).hidden = false;
  }, 9000);
}
// Google serves the version before for up to a minute after a change. It stays covered, and is loaded again until the new one is there.
let switchUntil = 0,
  switchTimer = 0;
function reloadApp() {
  const box = livePane('app');
  if (!box) return;
  delete box.dataset.ready;
  $('.askAllow', box).hidden = true;
  const f = $('iframe', box);
  f.src = p.system.webUrl;
  askLater(box);
}
window.addEventListener('message', (e) => {
  if (e.data?.__dmapp !== 'ready' || !/^https:\/\/[\w-]+\.googleusercontent\.com$/.test(e.origin)) return;
  const box = livePane('app'),
    own = box && $('iframe', box).contentWindow;
  let w = e.source;
  for (let i = 0; own && w && i < 6; i++) {
    if (w === own) {
      box.dataset.ready = '1';
      $('.askAllow', box).hidden = true;
      const old = e.data.v > 0 && e.data.v < p.system.v && Date.now() < switchUntil;
      $('.switching', box).hidden = !old;
      clearTimeout(switchTimer);
      if (old) switchTimer = setTimeout(() => box.isConnected && reloadApp(), 5000);
      return;
    }
    if (w === w.parent) return;
    w = w.parent;
  }
});
// Google's permission page is open in another tab. Whoever comes back, before or after giving it, sees the app
// as soon as it runs: for a few minutes it is tried again on every return and while waiting here.
let allowUntil = 0,
  allowAgain = 0;
function tryAllowed() {
  clearTimeout(allowAgain);
  const box = livePane('app');
  if (Date.now() > allowUntil || document.hidden || !box || box.dataset.ready) return;
  reloadApp();
  allowAgain = setTimeout(tryAllowed, 10000);
}
window.addEventListener('focus', tryAllowed);
document.addEventListener('visibilitychange', tryAllowed);

// ---------------------------------------------------------------- コード

// Changes made by hand in the Apps Script editor. They are never lost (the next version starts from them); here they are only
// offered to be shown.
let edited = { id: '', at: 0, files: null };
async function lookForEdits() {
  const project = p;
  if (!deployed() || working || (edited.id === p.id && Date.now() - edited.at < 60000)) return;
  edited = { id: p.id, at: Date.now(), files: null };
  try {
    const r = await call('system.sync', { id: project.id });
    if (p !== project || !r?.files) return;
    edited.files = r.files;
    renderRight();
  } catch {}
}
function codeView() {
  const f = codeFiles()[codeIndex()];
  if (!f) return '<div class="scroll section"><p class="emptyPane">この版のコードは残っていません。</p></div>';
  const own = edited.id === p.id && edited.files && buildIndex < 0;
  return `${own ? `<p class="askAllow"><span>GASで直接直したところがあります。</span>${button('takeEdits', '取り込む', '', 'primary')}</p>` : ''}<pre class="sourceCode" tabindex="0" aria-label="${esc(f.name)}">${esc(f.content)}</pre>`;
}

// ---------------------------------------------------------------- 組み立て

const defaultView = () => (homeView() ? 'flow' : !p.builds.length ? 'doc' : real() && !screenOf(plan()) ? 'sheet' : 'app');
// The order is the same wherever documents and results are listed: the screen, the spreadsheet, the code, システム説明, 要件定義書.
function rightTabs() {
  const list = [];
  if (p.builds.length) {
    if (!real()) list.push(['app', '画面の<wbr>イメージ', 'app-window']);
    else if (screenOf(plan())) list.push(['app', '画面', 'app-window']);
    if (real()) list.push(['sheet', 'スプレッド<wbr>シート', 'table-2']);
    if (plan()) list.push(['code', 'コード', 'code-xml']);
  }
  list.push(['deck', 'システム<wbr>説明', 'presentation']);
  if (hasDeck('asis')) list.push(['asis', '現在の<wbr>業務フロー', 'workflow']);
  return [...list, ['doc', '要件定義書', 'file-text']];
}
// Which version is on screen, in words (no version number): the latest, one before, two before …
const versionText = (b, back) => (back ? back + 'つ前' : '最新') + '　' + cut(String(b?.changes || '').replace(/\s+/g, ' ').trim(), 40);
function versionPick() {
  if (p.builds.length < 2) return '';
  const current = buildIndex < 0 ? p.builds.length - 1 : buildIndex;
  return `<select id="versions" aria-label="見る版">${p.builds
    .map((b, i) => `<option value="${i}" ${current === i ? 'selected' : ''}>${esc(versionText(b, p.builds.length - 1 - i))}</option>`)
    .reverse()
    .join('')}</select>${buildIndex >= 0 && buildIndex < p.builds.length - 1 && currentBuild().plan ? button('goBack', 'この版に戻す', 'rotate-ccw', 'outline') : ''}`;
}
const copyButton = (action, label) => `<button type="button" class="btn outline copying" data-action="${action}">${ic('copy', 17)}<span>${label}</span></button>`;
// What can be done with the open tab. The way to a tab of Chrome is always the last one, at the top right.
function rightTop() {
  const s = p.system || {};
  const row = (left, right) => (left || right ? `<div class="apptop">${left ? `<div class="picks">${left}</div>` : ''}<div class="row">${right}</div></div>` : '');
  switch (view) {
    case 'sheet':
      return row('', openTab(s.sheetUrl));
    case 'app':
      if (!real())
        return row(versionPick(), tool('device', smallPreview ? 'monitor' : 'smartphone', '表示幅を変更') + tool('showApp', 'maximize-2', '大きく表示') + tool('appDownload', 'download', 'HTMLを保存'));
      if (!s.webUrl) return '';
      return row(
        s.pagesUrl && !publicUrl() ? '<p class="publishing" role="status">公開しています（約1分）</p>' : '',
        tool('device', smallPreview ? 'monitor' : 'smartphone', '表示幅を変更') +
          tool('reloadApp', 'refresh-cw', '読み込み直す') +
          copyButton('copyUrl', 'URLをコピー') +
          openTab(publicUrl() ? publicUrl() + '?v=' + s.stamp : s.webUrl),
      );
    case 'code':
      return row(
        `<select id="codeFile" aria-label="ファイル">${codeFiles()
          .map((f, i) => `<option value="${i}" ${i === codeIndex() ? 'selected' : ''}>${esc(f.name)}</option>`)
          .join('')}</select>${versionPick()}`,
        tool('getCode', 'download', 'このファイルを保存') + copyButton('copyCode', 'コピー') + (real() ? openTab(s.scriptUrl, 'GASで開く') : ''),
      );
    case 'doc':
      return row('', button('doc', 'Wordで保存', 'download', 'outline') + openTab(p.hearing?.docUrl));
    default:
      return row('', button(view === 'asis' ? 'asisPdf' : 'slides', hasDeck(view) ? 'PDFで保存' : 'HTMLで保存', 'download', 'outline') + openTab(p.hearing?.[DECKS[view].link]));
  }
}
function rightBody() {
  if (view === 'doc') return `<div class="scroll docpreview">${docHTML()}</div>`;
  if (DECKS[view]) return deckView(view);
  if (view === 'code') return codeView();
  if (!real()) return `<div class="frame ${smallPreview ? 'mobileframe' : ''}">${previewFrame('画面のイメージ')}</div>`;
  // The real thing is not there yet.
  return `<div class="emptyPane"><p role="status">${working?.kind === 'deploy' ? WORK_TEXT.deploy() : 'まだ作成していません。'}</p>${working?.kind === 'deploy' ? '<span class="progress"></span>' : ''}</div>`;
}
// What the right side shows. Unchanged: it stays as it is, with what was typed into the picture of a screen.
const rightKey = () =>
  JSON.stringify([p.id, view, buildIndex, codeIndex(), p.builds.length, p.hearing?.updatedAt || 0, p.title, p.system?.v, p.system?.sheetUrl, p.system?.webUrl, p.system?.stamp, publicUrl(), working?.kind === 'deploy', !!edited.files]);
function renderRight() {
  const r = $('#right');
  if (!r) return;
  if (homeLayout()) {
    r.className = 'base';
    r.innerHTML = workflow();
    return;
  }
  const tabs = rightTabs();
  if (!tabs.some(([k]) => k === view)) view = tabs.some(([k]) => k === defaultView()) ? defaultView() : tabs[0][0];
  if (r.dataset.id !== p.id || !$('.livePanes', r)) {
    r.innerHTML = '<div class="righthead"></div><div class="rightbody"></div><div class="livePanes" hidden></div>';
    r.dataset.id = p.id;
  }
  // Drawn again on the same tab: stay where the reader was. Another tab starts at its top.
  const spot = view + ' ' + (view === 'code' ? codeName : '');
  const top = r.dataset.spot === spot ? $('.rightbody .scroll, .sourceCode', r)?.scrollTop || 0 : 0;
  r.className = 'activepanel';
  r.dataset.spot = spot;
  r.dataset.key = rightKey();
  // Both decks are fetched as soon as their tabs are there: the open one first.
  for (const k of Object.keys(DECKS).sort((a, b) => (b === view) - (a === view))) loadDeck(k);
  $('.righthead', r).innerHTML =
    `<div class="sheettabs" role="group" aria-label="表示">${tabs.map(([a, t, i]) => `<button type="button" data-action="tab:${a}" class="${view === a ? 'chosen' : ''}" aria-pressed="${view === a}">${ic(i, 20)}<span>${t}</span></button>`).join('')}</div>` + rightTop();
  const live = placeLive(r),
    body = $('.rightbody', r);
  body.hidden = !!live;
  body.innerHTML = live ? '' : rightBody();
  if (live) livePane(live).classList.toggle('mobileframe', live === 'app' && smallPreview);
  $('.suggestEdit', r)?.remove();
  if (p.builds.length) r.insertAdjacentHTML('beforeend', '<div class="suggestEdit">' + button('suggestEdit', 'チャットで直す', 'messages-square') + '</div>');
  attachFrame($('iframe.previewFrame', body));
  // A page image that no longer loads (its link expired) leaves its frame empty until new ones arrive.
  $$('.slidebox.shot img', body).forEach((img) =>
    img.addEventListener(
      'error',
      () => {
        img.remove();
        renewDeck(view);
      },
      { once: true },
    ),
  );
  const area = $('.scroll, .sourceCode', body);
  if (area) area.scrollTop = top;
  if (view === 'code') lookForEdits();
}
function showTab(key) {
  view = key;
  buildIndex = -1;
  renderRight();
}
