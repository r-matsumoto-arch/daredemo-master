const button = (a, label, icon = '', cls = '', extra = '') =>
  `<button type="button" class="btn ${cls}" data-action="${esc(a)}" ${extra}>${icon ? ic(icon, 17) : ''}${label}</button>`;
const tool = (a, icon, label, cls = '') =>
  button(a, '', icon, 'iconbtn ' + cls, `title="${esc(label)}" aria-label="${esc(label)}"`);
// The one important button of a screen: on to the next stage.
const go = (a, l) => button(a, l + ic('arrow-right', 18), '', 'primary go');
const dialog = $('#dialog');
let inputCache = '',
  smallPreview = false,
  modalKind = '';
// Stages 2–3 are the hearing page, shown inside this one (talk.js). It writes p.hearing and p.spec when done.
const hasHearing = () => !!p.hearing?.spec;
const buildable = () => hasHearing() && !p.builds.length;
const homeView = () => !p.builds.length && !hasHearing();
const hearingNewer = () =>
  hasHearing() && p.builds.length > 0 && (p.hearing.updatedAt || 0) !== (p.builds.at(-1).basis || 0);
const defaultView = () => (homeView() ? 'flow' : p.builds.length ? 'app' : 'doc');
// What each stage needs first. null: its screen can be shown. Otherwise [what to do, action, button].
function prereq(n) {
  if (n <= 1) return null;
  if (!p.id && !p.brief.trim() && !p.files.length) return ['先に、やりたいことを入力してください。', 'stage:1', '01 資料の登録へ'];
  if (n <= 3) return null;
  if (!hasHearing() && !p.builds.length)
    return ['先に、AIとのヒアリングで要件定義書と説明資料をつくってください。', 'hearing', 'AIとのヒアリングへ'];
  if (n === 4) return null;
  if (!p.builds.length) return ['先に、試作品をつくってください。', 'stage:4', '04 試作・修正へ'];
  // Projects of an earlier version have their own screens for 05–07 (p.step without a work plan).
  if (!stepMode() && p.step >= 5)
    return n <= p.step ? null : [`先に、${two(p.step)} ${STEPS[p.step - 1]}を終えてください。`, 'stage:' + p.step, `${two(p.step)} ${STEPS[p.step - 1]}へ`];
  if (!stepMode()) return ['先に、試作品を確かめて「これで完了」を押してください。', 'stage:4', '04 試作・修正へ'];
  const allDone = p.done.length > 0 && p.done.every(Boolean);
  const steps = ['先に、05 手順をすべて確認済みにしてください。', 'stage:5', '05 手順へ'];
  if (n === 6) return allDone ? null : steps;
  if (n === 7 && !['sent', 'pending'].includes(ticket.status))
    return allDone ? ['先に、AIチームに依頼してください。', 'stage:6', '06 仕上げの依頼へ'] : steps;
  return null;
}
// The stage whose screen is shown.
const viewedStage = () => stageView || displayedStage();
const homeLayout = () => homeView() || viewedStage() === 1;
function stageNav() {
  const now = displayedStage(),
    shown = page ? 0 : viewedStage();
  return `<nav class="stepnav" aria-label="工程"><ol>${STEPS.map((s, i) => {
    const n = i + 1;
    const state = (n < now ? 'done' : n > now || page ? 'todo' : 'now') + (n === shown ? ' on' : '');
    // A conversation goes on while other stages are on screen: a microphone in place of the number.
    const live = n === 2 && talk.live;
    return `<li><button type="button" class="stage ${state}" data-action="stage:${n}" ${n === shown ? 'aria-current="step"' : ''} aria-label="${two(n)} ${s}${live ? ' 会話中' : n < now ? ' 完了' : ''}">${live ? ic('mic', 18) : `<span class="no">${two(n)}</span>${ic('check', 18).replace('<svg ', '<svg class="ck" ')}`}<span class="nm">${s}</span></button></li>`;
  }).join('')}</ol></nav>`;
}
// Two rows: brand, project and menu; then the seven stages (where you are, and a way to any of them).
// It stays on screen everywhere: popups, 管理画面 and work in progress never cover it.
// Settings exist only for admins. Everyone sees their own account, compactly.
function bar() {
  $('#bar').className = 'appbar';
  $('#bar').innerHTML = `<div class="barrow">${logo()}
 ${p.id || p.step > 1 ? '<button type="button" data-action="rename" class="pj" title="案件名を変更"><span>' + esc(p.title) + '</span>' + ic('pencil', 16) + '</button>' : ''}
 <nav class="barnav" aria-label="メニュー">${config.admin && keysMissing() ? button('keys', '<span>APIキー</span>', 'key-round', 'primary keysEntry', 'aria-label="APIキー"') : ''}${config.admin ? button('inbox', '<span>管理画面</span>', 'clipboard-list', 'deskOpen', `aria-label="管理画面" ${page === 'desk' ? 'aria-current="page"' : ''}`) + button('settings', '<span>設定</span>', 'settings-2', 'linkEntry', 'aria-label="設定"') : ''}${button('history', '<span>履歴</span>', 'history', 'history', 'aria-label="履歴"')}${button('new', '<span>新規</span>', 'plus', 'outline new', 'aria-label="新規"')}<span class="me" title="${esc(config.email)}">${esc(config.email)}</span></nav></div>
 ${stageNav()}`;
}
// Stage 1 (and stages 2–3 until the hearing has produced its documents).
function startPanel() {
  return `<section id="left" class="intro"><div class="hero">
 <h1><label for="brief">やりたいこと</label></h1>
 <p class="say" id="briefHint">1文で簡潔に入力してください。<wbr>詳しい内容は、<wbr>AIがヒアリングで聞き取ります。</p></div>
 <div class="card start">
 <textarea id="brief" maxlength="6000" placeholder="例　問い合わせ対応を自動化したい" rows="1" aria-describedby="briefHint">${esc(p.brief)}</textarea>
 <div class="materials"><h2>資料</h2>
 <div id="composer" class="dropbox">
 <button class="dropMain" type="button" data-action="attach"><span class="fi">${ic('upload', 24)}</span><span>ここにファイルをドロップ</span></button>
 <div class="fileMethods">${button('attach', 'ファイルを選ぶ', 'paperclip', 'outline')}<div class="driveRow"><input id="driveUrl" type="url" inputmode="url" maxlength="2000" spellcheck="false" autocomplete="off" placeholder="Google ドライブのURL" aria-label="Google ドライブのURL">${tool('driveAdd', 'arrow-right', '追加', 'outline')}</div></div>
 </div>
 <div id="attachments">${filesUI()}</div></div>
 <div class="introGo"><p class="callout">次は、AIと話すだけ</p>${go('begin', 'AIとのヒアリングへ')}<span class="persist" id="saved">${esc(nowStatus)}</span></div>
 </div></section>`;
}
function filesUI() {
  return p.files
    .map(
      (f, i) =>
        `<div class="filerow"><button type="button" data-action="file:${i}">${ic('file-text', 18)}<span>${esc(cut(String(f.name), 40))}</span></button>${tool('unfile:' + i, 'x', '資料を外す')}</div>`,
    )
    .join('');
}
// A stage whose screen needs an earlier step: say what to do first and lead there.
function prereqBody(n, [text, action, label]) {
  return `<div class="hero"><h2 class="stagetitle">${stepIcon(n - 1)}${two(n)}　${STEPS[n - 1]}</h2></div><div class="card start"><p class="lead">${esc(text)}</p><div class="introGo">${go(action, esc(label))}</div></div>`;
}
function workflow() {
  return `<div class="card map" id="map"><h2 class="band">開発の流れ</h2>${flowList(true, displayedStage())}</div>`;
}
// Revision request box of stage 4.
function compose(hint) {
  return `<div class="editor"><textarea maxlength="10000" rows="1" id="chat" aria-label="修正内容" placeholder="${esc(hint)}">${esc(inputCache)}</textarea>${tool('send', 'arrow-up', '送信', 'primary send')}</div>`;
}
// Messages saved before 2026-12-22 start with a version number (v1　…), which the screen no longer shows.
const plainText = (s) => String(s || '').replace(/^v\d+　/, '');
function renderMessages() {
  const box = $('#log');
  if (!box) return;
  const near = box.scrollHeight - box.scrollTop - box.clientHeight < 110 || !box.children.length;
  box.innerHTML = p.messages
    .filter((m) => m.stage === 4)
    .map(
      (m) =>
        `<div class="msg ${m.role === 'user' ? 'user' : ''}">${m.role === 'user' ? '' : '<div class="by">' + mark() + 'ダレデモマスター</div>'}<div class="bubble">${m.role === 'user' ? esc(plainText(m.text)) : proseHTML(plainText(m.text))}</div></div>`,
    )
    .join('');
  if (near) box.scrollTop = box.scrollHeight;
}
// Stage 4 before the first build: the hearing documents are ready.
function buildStart() {
  return `<div class="scroll section buildStart"><div class="card"><p class="callout">要件がまとまりました</p><h2>${esc(p.spec?.headline || p.title)}</h2>
 ${targetChoice()}<div class="introGo">${go('build', '試作品をつくる')}</div></div></div>
 <div class="actions lower">${button('hearing', 'ヒアリングに戻る', 'arrow-left')}</div>`;
}
function leftStage() {
  const count = p.tasks.filter((t) => !t.done).length;
  const shown = viewedStage(),
    need = prereq(shown);
  const out = () => {
    if (need) return `<div class="scroll section prereq">${prereqBody(shown, need)}</div>`;
    if (shown === 4) return buildable() ? buildStart() : panelIntro();
    if (stepMode()) return stepGuide();
    switch (shown) {
      case 5:
        if (stepMode()) return stepGuide();
        return `<div class="scroll section"><h2>残りの作業</h2><p>未完了 ${count}件</p>
 <div class="tasks">${p.tasks.map((t, i) => `<div class="task"><label><input type="checkbox" data-task="${i}" ${t.done ? 'checked' : ''}><span>${esc(t.text)}</span></label><select aria-label="担当" data-owner="${i}">${['事業部', 'AIチーム', '情シス'].map((x) => '<option ' + (x === t.owner ? 'selected' : '') + '>' + x + '</option>').join('')}</select>${tool('delTask:' + i, 'x', '項目を削除')}</div>`).join('')}</div><div class="toolrow"><input id="task" placeholder="新しい作業" aria-label="新しい作業" maxlength="300">${button('addTask', '追加', 'plus', 'outline')}</div>
 <div class="row">${button('request', '情シスへの依頼文', 'mail')}</div><h3><label for="notes">打ち合わせの記録</label></h3><textarea class="field tall" id="notes">${esc(p.notes)}</textarea></div>
 <div class="actions lower">${button('checkBack', '試作に戻る', 'arrow-left')}${go('checks', '管理・安全対策へ')}</div>`;
      case 6:
        return `<div class="scroll section"><h2>納品前の確認</h2>
 <div class="note"><span>最新版${p.builds.at(-1).model?.admin ? '　管理機能あり' : ''}</span>${p.builds.at(-1).model?.admin ? '' : button('admin', '管理画面を追加', 'plus', 'outline')}</div>
 <div class="tasks">${p.checks.map((t, i) => `<div class="task"><label><input type="checkbox" data-check="${i}" ${t.done ? 'checked' : ''}><span>${esc(t.text)}</span></label></div>`).join('')}</div>
 <p>確認 ${p.checks.filter((t) => t.done).length} / ${p.checks.length}　・　未完了の作業 ${count}</p>
 ${count ? button('review', '残作業', 'list-checks', 'outline') : ''}
 <h3><label for="security">管理・安全対策の記録</label></h3><textarea class="field tall" id="security">${esc(p.security || '')}</textarea></div><div class="actions lower">${button('review', '戻る', 'arrow-left')}${go('deliver', '次へ')}</div>`;
      case 7:
        return `<div class="scroll section"><div class="seal">${ic(p.delivered ? 'circle-check' : 'package-check', 32)}</div><h2>${p.delivered ? '納品を記録しました' : '引き渡しの準備ができました'}</h2>${p.delivered ? '<p>' + esc(new Date(p.delivered).toLocaleString('ja-JP')) + '</p>' : ''}
 ${button('pack', '納品一式をダウンロード', 'download', 'primary')}<div class="exports">${exportRows()}${button('appDownload', '<span>試作アプリ<small>HTML</small></span>', 'panels-top-left', 'export') + button('log', '<span>会話ログ<small>CSV</small></span>', 'messages-square', 'export')}</div>${googleLinks()}</div>
 <div class="actions lower">${button('checks', '確認に戻る', 'arrow-left')}${p.delivered ? go('new', '新しい案件へ') : go('complete', '納品を記録')}</div>`;
      default:
        return panelIntro();
    }
  };
  return `<section id="left" class="working"><div class="stagehead"><span id="saved">${esc(nowStatus)}</span>${tool('more', 'ellipsis', '案件メニュー')}</div>${out()}</section>`;
}
function exportRows() {
  const row = (action, name, type, icon) =>
    button(action, `<span>${name}<small>${type}</small></span>` + ic('download'), icon, 'export');
  return (
    row('doc', '要件定義書', 'Word', 'file-text') +
    (hasDeck('asis') ? row('asisPdf', deckName('asis'), 'PDF', 'workflow') : '') +
    (hasDeck() ? row('slides', deckName(), 'PDF', 'presentation') : row('slides', '図解スライド', 'HTML', 'presentation'))
  );
}
function safeURL(url) {
  return /^https:\/\/(?:docs|drive)\.google\.com\//.test(url || '') ? esc(url) : '';
}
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
      ? '<p class="deckwait">画像を読み込めませんでした。<wbr>上のボタンから、Googleスライドで開けます。</p>'
      : '<div class="slidebox shot waiting"><p role="status">スライドを読み込んでいます</p></div>' + '<div class="slidebox shot waiting"></div>'.repeat(2);
  return `<div class="scroll slidezone">${googleLinks([DECKS[k].link, 'Googleスライドを開く'])}${list.map(pageHTML).join('') || wait}</div>${list.length ? button(k === 'asis' ? 'asisPdf' : 'slides', hasDeck(k) ? 'PDFで保存' : 'HTMLで保存', 'download', 'dock') : ''}`;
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
// Google outputs of the hearing (creator-only files in the project's Drive folder): those given, or all in reading order.
function googleLinks(...only) {
  const list = (
    only.length
      ? only
      : [
          ['docUrl', '要件定義書を開く'],
          ['flowUrl', deckName('asis') + 'を開く'],
          ['slidesUrl', deckName() + 'を開く'],
          ['sheetUrl', '会話ログを開く'],
        ]
  ).filter(([k]) => safeURL(p.hearing?.[k]));
  if (!list.length) return '';
  return `<div class="googleLinks">${list.map(([k, t]) => `<a class="btn outline" target="_blank" rel="noopener noreferrer" href="${safeURL(p.hearing[k])}">${t}${ic('external-link', 14)}</a>`).join('')}</div>`;
}
// Which prototype is on screen, in words (no version number): the latest, one before, two before …
// With one version (or after 04, where the latest is fixed) there is nothing to choose, so nothing is shown.
const versionText = (b, back) =>
  (back ? back + 'つ前' : '最新') + '　' + cut(String(b?.changes || '').replace(/\s+/g, ' ').trim(), 40);
function versionPick(current) {
  if (p.builds.length < 2 || stepMode()) return '';
  return `<select id="versions" aria-label="見る試作品">${p.builds
    .map((b, i) => `<option value="${i}" ${current === i ? 'selected' : ''}>${esc(versionText(b, p.builds.length - 1 - i))}</option>`)
    .reverse()
    .join('')}</select>`;
}
function rightStage() {
  if (homeLayout()) return workflow();
  let tabs = [
    ['doc', '要件定義書', 'file-text'],
    ['deck', deckName().replace('システム', 'システム<wbr>'), 'presentation'],
  ];
  if (hasDeck('asis')) tabs.splice(1, 0, ['asis', '現在の<wbr>業務フロー', 'workflow']);
  if (p.builds.length) tabs.unshift(['app', '試作品', 'app-window']);
  if (!tabs.some(([k]) => k === view)) view = tabs[0][0];
  const current = buildIndex < 0 ? p.builds.length - 1 : buildIndex;
  // Both decks are fetched as soon as their tabs are there: the open one first.
  for (const k of Object.keys(DECKS).sort((a, b) => (b === view) - (a === view))) loadDeck(k);
  return `<div class="sheettabs" role="group" aria-label="表示">${tabs.map(([a, t, i]) => `<button type="button" data-action="tab:${a}" class="${view === a ? 'chosen' : ''}" aria-pressed="${view === a}">${ic(i, 20)}<span>${t}</span></button>`).join('')}</div>${
    view === 'doc'
        ? `<div class="scroll docpreview">${googleLinks(['docUrl', 'Googleドキュメントを開く'], ['sheetUrl', '会話ログを開く'])}${docHTML()}</div>${button('doc', 'Wordで保存', 'download', 'dock')}`
        : DECKS[view]
          ? deckView(view)
          : `<div class="apptop">${versionPick(current)}<div class="row">${tool('device', smallPreview ? 'monitor' : 'smartphone', '表示幅を変更')}${tool('showApp', 'maximize-2', '大きく表示')}${tool('appDownload', 'download', 'HTMLを保存')}</div></div><div class="frame ${smallPreview ? 'mobileframe' : ''}">${previewFrame('試作画面')}</div>`
  }`;
}
function currentBuild() {
  return buildIndex < 0 ? p.builds.at(-1) : p.builds[buildIndex];
}
// Prototype preview: preview.html (its own CSP blocks all network) in a frame sandboxed without
// allow-same-origin. The page asks for the HTML once it is ready and gets the chosen version only.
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
// What the right side shows. Unchanged between two stages: the panel stays, with what was typed into the prototype.
const rightKey = () =>
  JSON.stringify([p.id, homeLayout(), view, buildIndex, p.builds.length, p.hearing?.updatedAt || 0, p.title, p.step === 4, stepMode()]);
function renderRight() {
  let r = $('#right');
  if (!r) return;
  // Drawn again on the same tab: stay where the reader was. Another tab starts at its top.
  const top = r.dataset.view === view ? $('.scroll', r)?.scrollTop || 0 : 0;
  r.innerHTML = rightStage();
  r.dataset.view = view;
  r.dataset.key = rightKey();
  r.className = homeLayout() ? 'base' : 'activepanel';
  if (p.step === 4 && p.builds.length && ['app', 'doc', 'asis', 'deck'].includes(view)) {
    r.insertAdjacentHTML(
      'beforeend',
      '<div class="suggestEdit">' + button('suggestEdit', '改善点を伝える', 'pencil') + '</div>',
    );
  }
  attachFrame($('iframe', r));
  // A page image that no longer loads (its link expired) leaves its frame empty until new ones arrive.
  $$('.slidebox.shot img', r).forEach((img) =>
    img.addEventListener(
      'error',
      () => {
        img.remove();
        renewDeck(view);
      },
      { once: true },
    ),
  );
  if ($('.scroll', r)) $('.scroll', r).scrollTop = top;
}
function switchPhone(key) {
  phoneView = key;
  $('#main').className = 'work mobile-' + key;
  $$('.mobiletabs button').forEach((b) => {
    const active = b.dataset.action === 'mobile:' + key;
    b.classList.toggle('chosen', active);
    b.setAttribute('aria-pressed', active);
  });
  if (key === 'chat') renderMessages();
}
function render() {
  if (!config.authenticated) return lockedScreen();
  if (talk.id && talk.id !== p.id) talkClose();
  bar();
  const el = $('#main'),
    home = homeLayout(),
    shown = viewedStage(),
    need = shown === 1 ? null : prereq(shown),
    hearing = !page && !need && (shown === 2 || shown === 3);
  el.hidden = hearing;
  talkPlace(hearing ? shown : 0);
  if (busy) drawBusy();
  if (hearing) return;
  if (page === 'desk') return drawDesk();
  el.className = (home ? 'home' : 'work') + ' mobile-' + phoneView;
  const html =
    (home
      ? ''
      : `<div class="mobiletabs switch" role="group" aria-label="表示"><button type="button" data-action="mobile:chat" class="${phoneView === 'chat' ? 'chosen' : ''}" aria-pressed="${phoneView === 'chat'}">${STEPS[shown - 1]}</button><button type="button" data-action="mobile:panel" class="${phoneView === 'panel' ? 'chosen' : ''}" aria-pressed="${phoneView === 'panel'}">${p.builds.length ? '試作品・資料' : '資料'}</button></div>`) +
    (home ? (need ? `<section id="left" class="intro">${prereqBody(shown, need)}</section>` : startPanel()) : leftStage());
  const kept = $('#right', el);
  if (!home && kept && kept.dataset.key === rightKey()) {
    for (const x of [...el.children]) if (x !== kept) x.remove();
    kept.insertAdjacentHTML('beforebegin', html);
  } else {
    el.innerHTML = html + '<aside id="right"></aside>';
    renderRight();
  }
  growAll(el);
  renderMessages();
  // 05–07 share the work plan's screen: 05 shows its top, 06 and 07 the request part.
  if (!home && stepMode() && !need && (stageView || shown >= 6)) {
    const g = $('#guide');
    if (g && shown === 5) g.scrollTop = 0;
    else if (g && $('#handOff')) g.scrollTop = $('#handOff').offsetTop - g.offsetTop - 8;
  }
}
// Every popup: a white box over the dimmed screen, below the header. The header stays visible and usable.
let popFrom = null;
function pop(title, html, kind = '', wide = false) {
  modalKind = kind;
  dialog.className = wide ? 'wide' : '';
  dialog.innerHTML = `<div class="modalhead"><h2 id="popTitle">${esc(title)}</h2>${tool('close', 'x', '閉じる')}</div><div class="modalbody">${html}</div>`;
  if (!dialog.open) {
    popFrom = document.activeElement;
    dialog.tabIndex = -1;
    dialog.show();
    dialog.focus({ preventScroll: true });
  }
  growAll(dialog);
  shade();
}
function close() {
  clearTimeout(celebration);
  if (dialog.open) dialog.close();
  modalKind = '';
  shade();
  if (popFrom?.isConnected && !busy) popFrom.focus({ preventScroll: true });
  popFrom = null;
}
// The dimmed layer. What lies under it cannot be used.
function shade() {
  const over = dialog.open || !!busy;
  $('#veil').hidden = !over;
  $('#veil').classList.toggle('top', !!busy);
  $('#main').inert = over;
  $('#talk').inert = over || $('#talk').classList.contains('away');
  $('#bar').inert = !!busy;
  dialog.inert = !!busy;
}
function drawBusy() {
  $('#pending')?.remove();
  shade();
  if (!busy) return;
  let x = document.createElement('div');
  x.id = 'pending';
  x.setAttribute('role', 'status');
  x.innerHTML = `<div class="pendingcard">${mark()}<b>${esc(busy)}</b>${busyNote ? `<p>${esc(busyNote)}</p>` : ''}<span class="progress"></span></div>`;
  document.body.append(x);
}
// Text boxes start at one line (CSS min-height) and grow with their text. Browsers without field-sizing: here.
const growsItself = CSS.supports('field-sizing', 'content');
function grow(t) {
  if (growsItself || !t.offsetParent) return;
  t.style.setProperty('height', 'auto');
  t.style.setProperty('height', t.scrollHeight + 2 + 'px');
}
const growAll = (el) => $$('textarea', el).forEach(grow);
async function run(label, fn) {
  if (busy) return;
  busy = label;
  busyNote = '';
  drawBusy();
  try {
    await fn();
  } finally {
    busy = '';
    drawBusy();
  }
}

function backup() {
  download(JSON.stringify(outgoing(p), null, 2), nameFor('プロジェクト.json'), 'application/json');
}
function stageLabel(x) {
  const state = x.requestStatus || ticketOf(x.request).status || (x.receipt ? 'sent' : '');
  if (state === 'sent') return '07 依頼済み';
  if (state === 'pending') return '送信結果を確認中';
  if (state === 'withdrawn' && x.step === 5) return '取り戻し済み';
  if (x.delivered) return '納品済み';
  const n = Number.isInteger(x.step) && x.step >= 1 && x.step <= 7 ? x.step : 1;
  return two(n) + ' ' + STEPS[n - 1];
}
function recents(list) {
  const when = (x) =>
    new Date(x.updatedAt || x.updated || 0).toLocaleString('ja-JP', { dateStyle: 'short', timeStyle: 'short' });
  return (
    list
      .map(
        (x) =>
          `<div class="rec"><button data-action="open:${esc(x.id)}"><b>${esc(x.title)}</b><small>${esc(when(x))}　／　${esc(stageLabel(x))}</small></button>${tool('delete:' + x.id, 'trash-2', '削除')}</div>`,
      )
      .join('') || '<p>案件はありません。</p>'
  );
}
// Shown at once from the last known list, then refreshed.
async function historyList() {
  pop(
    '履歴',
    `<div class="toolrow"><input id="find" placeholder="案件を検索" aria-label="履歴を検索">${button('restore', '復元', 'upload', 'outline')}</div>
 <div id="recents">${recents(projectList)}</div>${p.id ? button('backup', 'JSONで保存', 'download') : ''}`,
    'history',
  );
  const box = $('#recents');
  await saving.catch(() => {});
  const list = await listProjects();
  if (!box.isConnected) return;
  box.innerHTML = recents(list);
  const q = $('#find')?.value.toLowerCase() || '';
  if (q) $$('.rec').forEach((r) => (r.hidden = !r.textContent.toLowerCase().includes(q)));
}
function request() {
  let ts = p.tasks
    .filter((t) => t.owner === '情シス' && !t.done)
    .map((t) => '・' + t.text)
    .join('\n');
  p.requestText ||= `お疲れ様です。\n「${p.title}」の試作を進めています。\n${cut(p.brief, 200)}\n\n下記についてご確認いただけますでしょうか。\n${ts || '・利用するサービスの接続方法と権限の申請手順'}\n\n検証用の環境と、必要な手続きについても教えていただけますと幸いです。\nよろしくお願いいたします。`;
  pop(
    '情シスへの依頼文',
    `<textarea id="letter" maxlength="6000" aria-label="依頼文">${esc(p.requestText)}</textarea><div class="rightend">${button('copyLetter', 'コピー', 'copy', 'primary')}</div>`,
  );
  delaySave();
}
function automaticTitle() {
  if (p.step === 1 && !p.renamed)
    p.title = cut(
      p.brief.trim().split(/[。\n]/)[0] || p.files[0]?.name.replace(/\.[^.]+$/, '') || '新しいプロジェクト',
      22,
    );
}
function confirmBox(title, txt, action, label) {
  pop(
    title,
    (txt ? '<p>' + esc(txt) + '</p>' : '') +
      '<div class="rightend">' +
      button('close', 'キャンセル', '', 'outline') +
      button(action, esc(label), '', 'primary') +
      '</div>',
  );
}
function showFile(i) {
  const f = p.files[i];
  pop(
    String(f.name),
    `${f.limited ? '<p>抜粋</p>' : ''}${(f.sheets || []).map((t) => `<h3>${esc(t.name)}　${esc(t.count)}件</h3><div class="tablewrap"><table>${[t.columns, ...t.sample].map((cols) => '<tr>' + cols.map((x) => '<td>' + esc(x) + '</td>').join('') + '</tr>').join('')}</table></div>`).join('')}${f.text ? '<pre>' + esc(f.text) + '</pre>' : ''}`,
  );
}
// Stage 1 → 2: the hearing needs a saved project. One that has been saved before opens at once.
async function begin() {
  if (uploading) throw Error('資料を読み込んでいます。');
  if (!p.brief.trim() && !p.files.length) {
    $('#brief')?.focus();
    throw Error('やりたいことか資料を入れてください。');
  }
  automaticTitle();
  if (!p.brief.trim()) p.brief = '「' + p.files[0].name + '」をもとに業務を改善したい。';
  const before = p.step;
  p.step = Math.max(p.step, 2);
  if (!p.id) {
    const b = $('#main [data-action="begin"]');
    if (b) {
      b.disabled = true;
      b.textContent = '保存しています';
    }
    try {
      await save();
    } catch (e) {
      p.step = before;
      render();
      throw e;
    }
  } else save().catch((e) => notify(e.message, true));
  if (!p.id) throw Error('案件を保存できません。');
  page = '';
  stageView = displayedStage() === 2 ? 0 : 2;
  render();
  window.scrollTo(0, 0);
}
// The header's 02 and 03, the menu and the build step lead here. n: 2 conversation, 3 documents.
async function openHearing(n = 2) {
  if (uploading) throw Error('資料を読み込んでいます。');
  if (p.step < 2 || !p.id) return begin();
  if (dirty) save().catch((e) => notify(e.message, true));
  page = '';
  stageView = n === displayedStage() ? 0 : n;
  render();
  window.scrollTo(0, 0);
}
// From the finished hearing to the prototype (a newer hearing than the last version: offer to build again).
function toBuild() {
  page = '';
  if (p.step === 5 && hearingNewer() && !delivered()) advance(4, defaultView());
  else {
    stageView = displayedStage() === 4 ? 0 : 4;
    phoneView = 'chat';
  }
  render();
  window.scrollTo(0, 0);
}
function installResult(kind, out, extra = {}) {
  if (['kit', 'rework'].includes(kind)) installBatch(out, extra);
}
// Everything a project's screen needs, in one call. One that is about to be opened (the pointer rests on its
// row in 履歴) is asked for ahead of time and used once, if it is still fresh.
let ahead = { id: '', at: 0, data: null };
const fetchProject = (id) => call('projects.open', { id });
function fetchAhead(id) {
  if (id === p.id || (ahead.id === id && Date.now() - ahead.at < 20000)) return;
  ahead = { id, at: Date.now(), data: fetchProject(id) };
  ahead.data.catch(() => {});
}
function takeAhead(id) {
  const a = ahead;
  ahead = { id: '', at: 0, data: null };
  return a.id === id && Date.now() - a.at < 20000 ? a.data : fetchProject(id);
}
async function openProject(id, wantBuild = false, fetched = null) {
  // A save now would make a copy fetched before it old.
  if (dirty) {
    await save();
    ahead = { id: '', at: 0, data: null };
  }
  const { project: data, request, decks: known } = (await (fetched || takeAhead(id))) || {};
  if (!data) throw Error('案件が見つかりません。');
  p = withChoices({ ...newProject(), ...data, ai: true });
  savedShape = shape(data);
  for (const k of Object.keys(DECKS))
    if (known?.[DECKS[k].kind]?.left > 60000 && hasDeck(k) && !deckOf(k).state) takePages((decks[deckKey(k)] = { thumbs: [], at: Date.now() }), known[DECKS[k].kind]);
  ticket = ticketOf(request);
  inputCache = '';
  nowStatus = '保存済み';
  smallPreview = false;
  close();
  advance(p.step, defaultView());
  putLocal('last', p.id);
  if (wantBuild) toBuild();
  else render();
  talkWarm();
  // A build that was still running when the page closed: wait for it here.
  let old = null;
  try {
    old = JSON.parse(getLocal('job.' + id) || 'null');
  } catch {}
  if (!old || !['kit', 'rework'].includes(old.kind) || old.rev !== p.rev || !old.job) putLocal('job.' + id, '');
  else {
    await run(old.kind === 'kit' ? '試作品をつくっています' : '修正しています', async () => {
      try {
        const r = await waitJob(old.job, old.rev, old);
        installResult(old.kind, r, { request: p.pendingRequest || '', version: old.version });
        delete p.pendingRequest;
        await save();
        render();
      } catch (e) {
        putLocal('job.' + id, '');
        if (p.pendingRequest) {
          inputCache = p.pendingRequest;
          delete p.pendingRequest;
          delaySave();
          render();
        }
        throw e;
      }
    });
  }
}
// A conversation is running: these would end it, so they ask first.
const endsTalk = ['open', 'restore'];
let afterTalk = '';
async function act(command) {
  if (!command || busy) return;
  let [a, key, extra] = command.split(':'),
    i = Number(key),
    value = ($('#chat')?.value ?? inputCache).trim();
  try {
    if (a === 'send' && KEYISH.test(value))
      throw Error('入力からキーらしき文字列を取り除いてください。');
    if (uploading && ['begin', 'new', 'history', 'hearing'].includes(a)) throw Error('資料を読み込んでいます。');
    if (talk.live && endsTalk.includes(a)) {
      afterTalk = command;
      return confirmBox('会話を終えますか？', 'ここまでの会話は保存されます。', 'endTalk', '終える');
    }
    if (deskCommands.includes(a)) return await deskAction(a, i);
    if (studioCommands.includes(a)) return await studioActions(a, i);
    if (delivered() && ['build', 'adminBuild', 'backMock', 'review'].includes(a))
      throw Error('取り戻してから変更してください。');
    switch (a) {
      case 'suggestEdit':
        switchPhone('chat');
        $('#chat')?.focus();
        return;
      case 'close':
        return close();
      case 'endTalk':
        talkClose();
        close();
        if (!afterTalk.startsWith('open')) render();
        return await act(afterTalk);
      case 'more':
        return pop(
          '案件メニュー',
          '<div class="menulist">' +
            button('rename', '名前を変更', 'pencil') +
            button('filelist', '資料', 'files') +
            button('hearing', 'ヒアリング', 'messages-square') +
            (safeURL(p.hearing?.sheetUrl)
              ? `<a class="btn" target="_blank" rel="noopener noreferrer" href="${safeURL(p.hearing.sheetUrl)}">${ic('file-down', 17)}会話ログ</a>`
              : button('log', '会話ログ', 'file-down')) +
            (safeURL(p.folderUrl)
              ? `<a class="btn" target="_blank" rel="noopener noreferrer" href="${safeURL(p.folderUrl)}">${ic('folder-open', 17)}フォルダを開く</a>`
              : '') +
            button('backup', 'バックアップ', 'download') +
            '</div>',
        );
      case 'settings':
        return settings();
      case 'keys':
        return settings('keys');
      case 'login':
        window.open(Bridge.loginUrl(), '_blank', 'noopener,noreferrer');
        return;
      case 'rename':
        return pop(
          '案件名',
          '<input id="rename" maxlength="60" aria-label="案件名" value="' +
            esc(p.title) +
            '"><div class="rightend">' +
            button('renameDone', '保存', 'check', 'primary') +
            '</div>',
        );
      case 'renameDone':
        p.title = $('#rename').value.trim() || p.title;
        p.renamed = true;
        close();
        break;
      case 'history':
        if (dirty) save().catch((e) => notify(e.message, true));
        return await historyList();
      case 'open': {
        const row = $('.rec [data-action="open:' + key + '"] small');
        if (row) row.textContent = '開いています';
        talkConv = extra || '';
        try {
          await openProject(key);
        } finally {
          if (row?.isConnected) row.textContent = '';
        }
        if (extra) await openHearing(2);
        return;
      }
      case 'delete':
        return confirmBox('この案件を削除しますか？', '元に戻せません。', 'remove:' + key, '削除');
      case 'remove': {
        const go = $('.rightend .primary', dialog);
        if (!go || go.disabled) return;
        go.disabled = true;
        go.textContent = '削除しています…';
        try {
          await removeProject(key);
        } catch (e) {
          go.disabled = false;
          go.textContent = '削除';
          throw e;
        }
        notify('削除しました。');
        if (p.id === key) {
          clearTimeout(saveTimer);
          dirty = false;
          nowStatus = '';
          p = newProject();
          savedShape = '';
          inputCache = '';
          putLocal('last', '');
          advance(1);
          render();
        }
        return await historyList();
      }
      case 'new':
        return confirmBox(
          '新しい案件を始めますか？',
          (talk.live ? '会話は終わります。' : '') + (p.id || p.brief.trim() ? 'いまの案件は、履歴から開けます。' : ''),
          'startNew',
          '始める',
        );
      case 'startNew': {
        const b = $('[data-action="startNew"]', dialog);
        if (dirty) {
          if (b) {
            b.disabled = true;
            b.textContent = '保存しています';
          }
          try {
            await save();
          } catch (e) {
            if (b) {
              b.disabled = false;
              b.textContent = '始める';
            }
            throw e;
          }
        }
        ticket = {};
        close();
        p = newProject();
        savedShape = '';
        putLocal('last', '');
        nowStatus = '';
        inputCache = '';
        advance(1);
        render();
        window.scrollTo(0, 0);
        return;
      }
      case 'backup':
        close();
        return backup();
      case 'restore':
        $('#restore').click();
        return;
      case 'filelist':
        return pop('資料', filesUI() + (viewedStage() === 1 ? button('attach', '追加', 'paperclip', 'outline') : ''));
      case 'file':
        return showFile(i);
      case 'unfile':
        p.files.splice(i, 1);
        automaticTitle();
        if (modalKind || dialog.open) close();
        break;
      case 'attach':
        $('#files').click();
        return;
      case 'driveAdd':
        return await takeDrive();
      case 'begin':
        return await begin();
      case 'hearing':
        close();
        return await openHearing();
      case 'stage':
        // The header's stages (and the flow on the first screen). Each shows its screen at once.
        if (!(i >= 1 && i <= 7)) return;
        close();
        if ((i === 2 || i === 3) && !prereq(i)) return await openHearing(i);
        page = '';
        stageView = i === displayedStage() ? 0 : i;
        phoneView = 'chat';
        render();
        window.scrollTo(0, 0);
        return;
      case 'mobile':
        switchPhone(key);
        return;
      case 'tab':
        view = key;
        renderRight();
        return;
      case 'send':
        if (!$('#chat')) return;
        if (!value) throw Error('内容を入力してください。');
        return await createBatch(value);
      case 'build':
        return await createBatch();
      case 'showApp':
        pop(
          '試作プレビュー',
          previewFrame('拡大した試作画面'),
          'app',
          true,
        );
        attachFrame($('iframe', dialog));
        return;
      case 'device':
        smallPreview = !smallPreview;
        $('.frame').classList.toggle('mobileframe', smallPreview);
        return;
      case 'review':
        advance(5, 'app');
        break;
      case 'checkBack':
        p.checks.forEach((t) => (t.done = false));
        p.delivered = false;
        advance(4, 'app');
        break;
      case 'addTask':
        if (!$('#task').value.trim()) throw Error('作業内容を入力してください。');
        addTask($('#task').value);
        break;
      case 'delTask':
        p.tasks.splice(i, 1);
        break;
      case 'request':
        return request();
      case 'copyLetter':
        p.requestText = $('#letter').value;
        await save();
        try {
          await navigator.clipboard.writeText(p.requestText);
          close();
          notify('コピーしました。');
        } catch {
          $('#letter').select();
          notify('選択部分をコピーしてください。');
        }
        return;
      case 'checks':
        advance(6, 'app');
        break;
      case 'admin':
        return confirmBox(
          '管理画面を追加しますか？',
          '新しい版を作り、確認チェックを外します。',
          'adminBuild',
          '新しい版を作る',
        );
      case 'adminBuild':
        close();
        return await createBatch(
          '管理画面を追加。要件に合わせた件数集計と、対象を絞り込んで一括変更・取消できる操作を実装してください。権限の本番実装は残作業に明記してください。',
        );
      case 'deliver':
        if (p.checks.some((t) => !t.done)) throw Error('未確認の項目があります。');
        if (p.tasks.some((t) => !t.done)) throw Error('未完了の作業があります。');
        advance(7, 'app');
        break;
      case 'complete':
        return confirmBox('引き渡しは完了しましたか？', '', 'delivered', '記録する');
      case 'delivered':
        close();
        p.delivered = Date.now();
        break;
      case 'appDownload':
        return download(
          offlineNotes(currentBuild().html, '試作品'),
          nameFor('試作品.html'),
          'text/html;charset=utf-8',
        );
      case 'asisPdf':
      case 'slides': {
        // The hearing's Google slides as PDF (server); older projects: the HTML slides drawn here.
        const k = a === 'slides' ? 'deck' : 'asis';
        if (hasDeck(k))
          return await run('準備しています', async () => {
            await save();
            await exportFile({ kind: DECKS[k].kind, id: p.id }, nameFor(deckName(k) + '.pdf'));
          });
        return download(
          offlineNotes(slideExport(), 'スライド'),
          nameFor('図解スライド.html'),
          'text/html;charset=utf-8',
        );
      }
      case 'log':
        close();
        return download(logCsv(), nameFor('会話ログ.csv'), 'text/csv;charset=utf-8');
      case 'doc':
      case 'pack':
        close();
        return await run('準備しています', async () => {
          await save();
          await exportFile(
            a === 'pack' ? { kind: 'package', ...bundleFields() } : { kind: 'doc', id: p.id },
            nameFor(a === 'pack' ? '納品一式.zip' : '要件定義書.docx'),
          );
        });
      default:
        return;
    }
    await save();
    render();
  } catch (e) {
    if (dialog.open) {
      let warning = $('.actionError', dialog);
      if (!warning) {
        warning = document.createElement('p');
        warning.className = 'actionError';
        warning.role = 'alert';
        $('.modalbody', dialog).append(warning);
      }
      warning.textContent = e.message;
      warning.scrollIntoView({ block: 'nearest' });
    } else notify(e.message, true);
  }
}

const maxFiles = () => Number(config.limits?.files) || 8;
const maxBytes = () => Number(config.limits?.fileBytes) || 10485760;
async function addMaterial(fn) {
  if (!config.authenticated || page || viewedStage() !== 1 || busy || uploading) return false;
  uploading = true;
  status('読み込み中');
  $('#composer')?.classList.add('loading');
  let added = 0;
  try {
    if (!p.id) await save(true);
    added = await fn();
    automaticTitle();
    if (added) {
      await save(true);
      notify('資料を追加しました。');
    }
  } catch (e) {
    notify(e.message, true);
    if (added) delaySave();
    else status(p.id ? '保存済み' : '');
  } finally {
    uploading = false;
    render();
  }
  return added > 0;
}
function takeFiles(files) {
  close();
  return addMaterial(async () => {
    let n = 0;
    for (const f of files) {
      if (p.files.length >= maxFiles()) throw Error('登録は' + maxFiles() + '件までです。');
      if (f.size > maxBytes()) throw Error('1ファイル' + Math.round(maxBytes() / 1048576) + ' MBまでです。');
      const data = await fileTo64(f);
      const r = await call('materials.upload', { id: p.id, name: f.name, mime: f.type || '', data });
      p.files.push(r.file);
      n++;
    }
    return n;
  });
}
async function takeDrive() {
  const box = $('#driveUrl');
  const url = box?.value.trim() || '';
  if (!/^https:\/\/(?:docs|drive)\.google\.com\//.test(url)) {
    box?.focus();
    throw Error('Google ドライブのURLを入れてください。');
  }
  if (p.files.length >= maxFiles()) throw Error('登録は' + maxFiles() + '件までです。');
  const ok = await addMaterial(async () => {
    const r = await call('materials.drive', { id: p.id, url });
    p.files.push(r.file);
    return 1;
  });
  if (!ok && $('#driveUrl')) $('#driveUrl').value = url;
}
document.addEventListener('click', (e) => {
  let a = e.target.closest('[data-action]');
  if (a) {
    act(a.dataset.action);
    return;
  }
});
let restTimer = 0;
document.addEventListener('pointerover', (e) => {
  const row = e.target.closest?.('.rec [data-action^="open:"]');
  clearTimeout(restTimer);
  if (row && !busy) restTimer = setTimeout(() => fetchAhead(row.dataset.action.split(':')[1]), 120);
});
document.addEventListener('input', (e) => {
  let f = e.target;
  if (f.matches?.('textarea')) grow(f);
  if (f.id === 'chat') inputCache = f.value;
  if (f.id === 'brief') {
    p.brief = f.value;
    automaticTitle();
    delaySave();
  }
  if (['notes', 'security', 'letter'].includes(f.id)) {
    p[f.id === 'letter' ? 'requestText' : f.id] = f.value;
    delaySave();
  }
  if (f.id === 'find')
    $$('.rec').forEach((r) => (r.hidden = !r.textContent.toLowerCase().includes(f.value.toLowerCase())));
});
// A backup made by any version of the app. Fields of the former chat hearing are kept but not used.
function validBackup(d) {
  return (
    d &&
    typeof d.title === 'string' &&
    Number.isInteger(d.step) &&
    d.step >= 1 &&
    d.step <= 7 &&
    ['files', 'builds', 'messages', 'tasks', 'checks'].every((k) => Array.isArray(d[k])) &&
    d.checks.length === checkList.length &&
    !d.builds.some((x) => typeof x?.html !== 'string' || typeof x?.engine !== 'string') &&
    !(d.builds.length && (!d.spec || d.spec.sections?.length !== 17)) &&
    !(d.step >= 4 && !d.builds.length)
  );
}
document.addEventListener('change', async (e) => {
  const f = e.target;
  if (f.id === 'files') {
    let files = Array.from(f.files);
    f.value = '';
    await takeFiles(files);
  }
  if (f.id === 'versions') {
    buildIndex = stepMode() ? -1 : Number(f.value);
    renderRight();
  }
  if (f.id === 'restore') {
    try {
      const file = f.files[0];
      if (!file) return;
      if (file.size > 4000000) throw Error();
      const d = JSON.parse(await file.text());
      if (!validBackup(d)) throw Error();
      if (dirty) await save();
      const prev = p;
      try {
        p = withChoices({
          ...newProject(),
          ...outgoing(d),
          id: '',
          rev: 0,
          ai: true,
          delivered: false,
        });
        delete p.sample;
        delete p.pendingRequest;
        delete p.updatedAt;
        delete p.updated;
        savedShape = '';
        if (p.step >= 5 && (!plan() || p.approved !== p.builds.length || p.done.length !== plan().steps.length))
          p.step = 4;
        ticket = {};
        advance(p.step, defaultView());
        inputCache = '';
        await save(true);
        render();
        close();
        notify('復元しました。');
      } catch (e) {
        p = prev;
        render();
        throw e;
      }
    } catch {
      notify('バックアップのJSONを選んでください。', true);
    } finally {
      f.value = '';
    }
  }
  if (f.dataset.task != null) {
    p.tasks[+f.dataset.task].done = f.checked;
    p.delivered = false;
    delaySave();
    rerenderLeft('task', f.dataset.task);
  }
  if (f.dataset.owner != null) {
    p.tasks[+f.dataset.owner].owner = f.value;
    delaySave();
  }
  if (f.dataset.check != null) {
    p.checks[+f.dataset.check].done = f.checked;
    p.delivered = false;
    delaySave();
    rerenderLeft('check', f.dataset.check);
  }
});
function rerenderLeft(kind, num) {
  let e = $('.scroll', $('#left')),
    top = e?.scrollTop || 0;
  $('#left').outerHTML = leftStage();
  growAll($('#left'));
  $('.scroll', $('#left')).scrollTop = top;
  $('[data-' + kind + '="' + num + '"]')?.focus({ preventScroll: true });
}
document.addEventListener('keydown', (e) => {
  if (e.isComposing || !config.authenticated) return;
  let t = e.target;
  if (e.key === 'Escape' && dialog.open && !busy) return close();
  if (e.key === 'Enter' && t.id === 'task') act('addTask');
  if (e.key === 'Enter' && t.id === 'rename') act('renameDone');
  if (e.key === 'Enter' && t.id === 'adminName') act('adminAdd');
  if (e.key === 'Enter' && t.id === 'driveUrl') {
    e.preventDefault();
    act('driveAdd');
  }
  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !dialog.open && !page && !$('#main').hidden) {
    e.preventDefault();
    if (viewedStage() === 1) act('begin');
    else if ($('#chat')) act('send');
  }
});
document.addEventListener('dragover', (e) => {
  e.preventDefault();
  $('#composer')?.classList.add('hover');
});
document.addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) $('#composer')?.classList.remove('hover');
});
document.addEventListener('drop', (e) => {
  e.preventDefault();
  $('#composer')?.classList.remove('hover');
  if (!dialog.open && e.dataTransfer.files.length) takeFiles(e.dataTransfer.files);
});
window.addEventListener('beforeunload', (e) => {
  if (dirty || talk.live) {
    e.preventDefault();
    e.returnValue = '';
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && dirty) save().catch(() => {});
});
// Start-up: connect the bridge (signed-in Google account), then one init call.
const PROJECT_ID = /^p[A-Za-z0-9]{16,32}$/;
// The project opened last in this browser. The account is not known yet, so only if one account has used it.
function onlyLast() {
  try {
    const found = Object.keys(localStorage).filter((k) => /^dm:[a-z0-9]+:last$/.test(k));
    const id = found.length === 1 ? localStorage.getItem(found[0]) : '';
    return PROJECT_ID.test(id || '') ? id : '';
  } catch {
    return '';
  }
}
async function boot() {
  // Never run inside someone else's frame (the bridge answers only to this page's own origin anyway).
  if (window.top !== window.self) return lockedScreen('framed');
  lockedScreen('wait');
  // ?p=<id> opens that project; &stage=<n> shows that stage, &c=<id> a conversation in stage 02, &step=4 the build step.
  const q = new URLSearchParams(location.search);
  const asked = PROJECT_ID.test(q.get('p') || '') ? q.get('p') : '';
  let r,
    id = asked,
    fetched = null;
  try {
    // The start-up data and the project to open come with the connection: the screen appears once, complete.
    const me = await Bridge.connect({ id: id || onlyLast() });
    storePrefix = userPrefix(String(me?.email || ''));
    if (!id && PROJECT_ID.test(getLocal('last'))) id = getLocal('last');
    if (id) {
      fetched = me.boot?.id === id ? Promise.resolve(me.boot.open) : fetchProject(id);
      fetched.catch(() => {});
    }
    r = me.boot?.init || (await call('init'));
  } catch (e) {
    return lockedScreen(
      e.code === 'DENIED' ? 'denied' : e.code === 'NOURL' ? 'nourl' : e.code === 'ORIGIN' ? 'origin' : e.code === 'AUTH' ? 'denied' : 'login',
      e.code === 'TIMEOUT' || e.code === 'DENIED' || e.code === 'NOURL' ? '' : e.message,
    );
  }
  config = {
    ...config,
    ...(r.config || {}),
    email: String(r.me?.email || ''),
    admin: !!r.me?.admin,
    authenticated: true,
  };
  // Request choices and statuses come from the server when it sends them (indices must match).
  const words = (a) => Array.isArray(a) && a.length && a.every((x) => typeof x === 'string');
  if (words(config.team?.options)) TEAM_OPTIONS.splice(0, TEAM_OPTIONS.length, ...config.team.options);
  if (words(config.team?.statuses)) TEAM_STATUSES.splice(0, TEAM_STATUSES.length, ...config.team.statuses);
  storePrefix = userPrefix(config.email);
  remember(r.projects || []);
  // Admins: the settings and the requests are there before their screens are opened.
  if (config.admin && r.desk) {
    takeView(r.desk.view);
    takeInbox(r.desk.requests);
  }
  p = newProject();
  savedShape = '';
  if (!id) render();
  if (location.search) history.replaceState({}, '', location.pathname);
  const pick = Number(q.get('stage'));
  if (asked && /^[a-z0-9_-]{8,40}$/i.test(q.get('c') || '')) talkConv = q.get('c');
  const receipt = /^[A-F0-9]{8}$/.test(q.get('team') || '') ? q.get('team') : ''; // from the mail to the admins
  if (id)
    try {
      await openProject(id, !!asked && q.get('step') === '4', fetched);
      if (asked && pick >= 1 && pick <= 7 && pick !== displayedStage()) {
        stageView = pick;
        render();
      }
    } catch (e) {
      if (!p.id) render();
      if (e.code === 'NOTFOUND') putLocal('last', '');
      if (e.code !== 'NOTFOUND' || asked) notify(e.message, true);
    }
  if (receipt && config.admin) await openInbox(receipt);
}
boot();
