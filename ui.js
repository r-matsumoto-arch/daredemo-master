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
// What each stage needs first. null: its screen can be shown. Otherwise [what to do, action, button].
function prereq(n) {
  if (n <= 1) return null;
  if (!p.id && !p.brief.trim() && !p.files.length) return ['先に、やりたいことを入力してください。', 'stage:1', '01 資料の登録へ'];
  if (n <= 3) return null;
  if (!hasHearing() && !p.builds.length)
    return ['先に、AIとのヒアリングで要件定義書と説明資料をつくってください。', 'hearing', 'AIとのヒアリングへ'];
  if (n === 4) return null;
  if (!plan()) return ['先に、システムを作成してください。', 'stage:4', '04 ' + STEPS[3] + 'へ'];
  if (n === 6 && !delivered()) return ['まだ依頼していません。', 'stage:5', '05 ' + STEPS[4] + 'へ'];
  return null;
}
// The stage whose screen is shown.
const viewedStage = () => stageView || displayedStage();
const homeLayout = () => homeView() || viewedStage() === 1;
function stageNav() {
  const now = displayedStage(),
    shown = page ? 0 : viewedStage(),
    asked = delivered();
  const item = (s, i) => {
    const n = i + 1;
    const over = n <= MAIN_STEPS ? n < now : asked;
    const state = (over ? 'done' : n !== now || page ? 'todo' : 'now') + (n === shown ? ' on' : '');
    // A conversation goes on while other stages are on screen: a microphone in place of the number (a check only comes in front of it).
    const live = n === 2 && talk.live;
    return `<li><button type="button" class="stage ${state}" data-action="stage:${n}" ${n === shown ? 'aria-current="step"' : ''} aria-label="${two(n)} ${s}${n > MAIN_STEPS ? '（任意）' : ''}${live ? ' 会話中' : over ? ' 完了' : ''}">${live ? ic('mic', 18) : `${ic('check', 18).replace('<svg ', '<svg class="ck" ')}<span class="no">${two(n)}</span>`}<span class="nm">${s}</span></button></li>`;
  };
  const items = STEPS.map(item);
  return `<nav class="stepnav" aria-label="工程"><ol>${items.slice(0, MAIN_STEPS).join('')}</ol><div class="extra"><small>任意</small><ol>${items.slice(MAIN_STEPS).join('')}</ol></div></nav>`;
}
// Two rows: brand, project and menu; then the stages (where you are, and a way to any of them).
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
 ${materialsUI()}</div>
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
// Where materials are put in: stage 01 has it on the screen, the chat of stage 04 in a small window.
function materialsUI() {
  return `<div id="composer" class="dropbox">
 <button class="dropMain" type="button" data-action="attach"><span class="fi">${ic('upload', 24)}</span><span>ここにファイルをドロップ</span></button>
 <div class="fileMethods">${button('attach', 'ファイルを選ぶ', 'paperclip', 'outline')}<div class="driveRow"><input id="driveUrl" type="url" inputmode="url" maxlength="2000" spellcheck="false" autocomplete="off" placeholder="Google ドライブのURL" aria-label="Google ドライブのURL">${tool('driveAdd', 'arrow-right', '追加', 'outline')}</div></div>
 </div>
 <div id="attachments">${filesUI()}</div>`;
}
// The box of the chat in stage 4. Enter sends, Shift+Enter starts a new line.
function compose(hint) {
  return `<ul class="along" id="along" ${along.length ? '' : 'hidden'}>${alongHTML()}</ul><div class="editor">${tool('chatFiles', 'paperclip', '資料を添付', 'outline')}<textarea maxlength="10000" rows="1" id="chat" aria-label="直したいことや質問" placeholder="${esc(hint)}">${esc(inputCache)}</textarea>${tool('send', 'arrow-up', '送信', 'primary send')}</div>`;
}
function leftStage() {
  const shown = viewedStage(),
    need = prereq(shown);
  const inner = need
    ? `<div class="scroll section prereq">${prereqBody(shown, need)}</div>`
    : shown > MAIN_STEPS
      ? shown === 6
        ? receiptPanel()
        : requestPanel()
      : buildable()
        ? buildStart()
        : chatPanel();
  // The AI team can always be asked, and never has to be.
  const ask = !need && shown === MAIN_STEPS && plan() ? (delivered() ? button('stage:6', '依頼状況', 'circle-check', 'text') : button('survey', 'AIチームに依頼<small class="optional">任意</small>', 'send', 'text')) : '';
  return `<section id="left" class="working" aria-label="${STEPS[shown - 1]}"><div class="stagehead">${ask}<span id="saved">${esc(nowStatus)}</span>${tool('more', 'ellipsis', '案件メニュー')}</div>${inner}</section>`;
}
function switchPhone(key) {
  phoneView = key;
  $('#main').className = 'work mobile-' + key;
  $$('.mobiletabs button').forEach((b) => {
    const active = b.dataset.action === 'mobile:' + key;
    b.classList.toggle('chosen', active);
    b.setAttribute('aria-pressed', active);
  });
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
      : `<div class="mobiletabs switch" role="group" aria-label="表示"><button type="button" data-action="mobile:chat" class="${phoneView === 'chat' ? 'chosen' : ''}" aria-pressed="${phoneView === 'chat'}">${STEPS[shown - 1]}</button><button type="button" data-action="mobile:panel" class="${phoneView === 'panel' ? 'chosen' : ''}" aria-pressed="${phoneView === 'panel'}">${p.builds.length ? 'システム・資料' : '資料'}</button></div>`) +
    (home ? (need ? `<section id="left" class="intro">${prereqBody(shown, need)}</section>` : startPanel()) : leftStage());
  const kept = $('#right', el);
  if (!home && kept && kept.dataset.id === p.id && $('.livePanes', kept)) {
    // The right side stays in place: a loaded spreadsheet or app would start again if it were moved.
    for (const x of [...el.children]) if (x !== kept) x.remove();
    kept.insertAdjacentHTML('beforebegin', html);
    if (kept.dataset.key !== rightKey()) renderRight();
  } else {
    el.innerHTML = html + '<aside id="right"></aside>';
    renderRight();
  }
  growAll(el);
  if (!$('#log')) return;
  // A new report is read from its top, a conversation from its end.
  const list = p.messages.filter((m) => m.stage === MAIN_STEPS);
  const last = list.at(-1);
  drawChat(!last || madeByAI(last) ? 'report' : 'end');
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
  x.innerHTML = `<div class="pendingcard">${mark()}<b>${esc(busy)}</b><span class="progress"></span></div>`;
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
  if (state === 'sent') return '06 依頼済み';
  if (state === 'pending') return '送信結果を確認中';
  // Projects saved before 2026-12-29 may stand at a stage that no longer exists (05–07): all of them are in 04 now.
  const n = Number.isInteger(x.step) && x.step >= 1 ? Math.min(x.step, MAIN_STEPS) : 1;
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
// From the finished hearing to the system.
function toBuild() {
  page = '';
  stageView = displayedStage() === MAIN_STEPS ? 0 : MAIN_STEPS;
  phoneView = 'chat';
  render();
  window.scrollTo(0, 0);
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
  p = tidyProject({ ...newProject(), ...data, ai: true });
  savedShape = shape(data);
  for (const k of Object.keys(DECKS))
    if (known?.[DECKS[k].kind]?.left > 60000 && hasDeck(k) && !deckOf(k).state) takePages((decks[deckKey(k)] = { thumbs: [], at: Date.now() }), known[DECKS[k].kind]);
  ticket = ticketOf(request);
  startOver();
  nowStatus = '保存済み';
  close();
  advance(p.step, defaultView());
  putLocal('last', p.id);
  if (wantBuild) toBuild();
  else render();
  talkWarm();
  // What was still running when the page closed goes on here; a version that is not in place yet is put there.
  attempt(goOn);
}
// Another project is on screen: nothing of the one before is left over.
function startOver() {
  inputCache = '';
  clearAlong();
  smallPreview = false;
  working = null;
  trouble = null;
  stepOpen = null;
  stepsShown = null;
  codeName = '';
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
    if (studioCommands.includes(a)) return await studioActions(a, i, key);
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
            (plan() ? button('planZip', '手順書とコードを保存', 'file-down') + button('importFeedback', '改善点のファイルを読み込む', 'upload') : '') +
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
          startOver();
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
        startOver();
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
        dropAlong(p.files.splice(i, 1)[0]?.name);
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
        if (!(i >= 1 && i <= STEPS.length)) return;
        close();
        if ((i === 2 || i === 3) && !prereq(i)) return await openHearing(i);
        page = '';
        stageView = i === displayedStage() ? 0 : i;
        phoneView = 'chat';
        render();
        window.scrollTo(0, 0);
        if (i === 6 && delivered()) loadReceipt().catch(() => {});
        return;
      case 'mobile':
        switchPhone(key);
        return;
      case 'tab':
        return showTab(key);
      case 'send':
        if (!$('#chat')) return;
        return await sendChat(value);
      case 'chatFiles':
        return pop('資料を添付', materialsUI(), 'materials');
      case 'unsend':
        return await unsend(i);
      case 'showApp':
        pop('画面のイメージ', previewFrame('拡大した画面のイメージ'), 'app', true);
        attachFrame($('iframe', dialog));
        return;
      case 'device':
        smallPreview = !smallPreview;
        $('.frame')?.classList.toggle('mobileframe', smallPreview);
        livePane('app')?.classList.toggle('mobileframe', smallPreview);
        return;
      case 'appDownload':
        return download(
          offlineNotes(currentBuild().html, '画面のイメージ'),
          nameFor('画面のイメージ.html'),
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
        return await run('準備しています', async () => {
          await save();
          await exportFile({ kind: 'doc', id: p.id }, nameFor('要件定義書.docx'));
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
  if (chatHere()) return attachAlong(files);
  return addMaterial(async () => {
    let n = 0;
    for (const f of files) {
      await readMaterial(f);
      n++;
    }
    return n;
  });
}
// Stage 01's list, when it is on screen while the conversation adds or removes a material.
function paintMaterials() {
  const list = $('#attachments');
  if (list) list.innerHTML = filesUI();
}
async function takeDrive() {
  const box = $('#driveUrl');
  const url = box?.value.trim() || '';
  if (!/^https:\/\/(?:docs|drive)\.google\.com\//.test(url)) {
    box?.focus();
    throw Error('Google ドライブのURLを入れてください。');
  }
  if (chatHere()) {
    close();
    return attachAlong([url]);
  }
  const ok = await addMaterial(async () => {
    await readMaterial(url);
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
        p = tidyProject({
          ...newProject(),
          ...outgoing(d),
          id: '',
          rev: 0,
          ai: true,
          delivered: false,
        });
        delete p.sample;
        delete p.updatedAt;
        delete p.updated;
        savedShape = '';
        ticket = {};
        startOver();
        advance(p.step, defaultView());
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
});
document.addEventListener('keydown', (e) => {
  if (e.isComposing || !config.authenticated) return;
  let t = e.target;
  if (e.key === 'Escape' && dialog.open && !busy) return close();
  // As in other chats: Enter sends. With a keyboard on the screen, Enter stays a new line.
  if (e.key === 'Enter' && t.id === 'chat' && !e.shiftKey && !e.ctrlKey && !e.metaKey && e.keyCode !== 229 && matchMedia('(pointer: fine)').matches) {
    e.preventDefault();
    if (t.value.trim()) act('send');
    return;
  }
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
// Files can be put on stage 01 and on the chat of stage 04.
const dropSpot = () => $('#composer') || $('.editor');
document.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropSpot()?.classList.add('hover');
});
document.addEventListener('dragleave', (e) => {
  if (!e.relatedTarget) dropSpot()?.classList.remove('hover');
});
document.addEventListener('drop', (e) => {
  e.preventDefault();
  dropSpot()?.classList.remove('hover');
  if ((!dialog.open || modalKind === 'materials') && e.dataTransfer.files.length) takeFiles(e.dataTransfer.files);
});
document.addEventListener('paste', (e) => {
  const files = dialog.open || page || (viewedStage() !== 1 && !chatHere()) ? [] : pastedFiles(e);
  if (!files.length) return;
  e.preventDefault();
  takeFiles(files);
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
      if (asked && pick >= 1 && pick <= STEPS.length && pick !== displayedStage()) {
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
