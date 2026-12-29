'use strict';
// Admins only: the settings dialog (API keys, AI, 自動作成, 保存先) and the 管理者 card of 管理画面.
// Key values are sent once to the server and never read back (only "登録済み" and the last 4 characters).
const adminTabs = {
  keys: ['APIキー', 'key-round'],
  ai: ['AI', 'sparkles'],
  auto: ['自動作成', 'wand-sparkles'],
  storage: ['保存先', 'hard-drive'],
};
const keyNames = { openai: 'OpenAI', anthropic: 'Claude', github: 'GitHubのトークン' };
const KEY_USES = { openai: 'ヒアリングと資料作成', anthropic: 'システムの作成・修正とチャット', github: 'GitHub Pagesでの公開' };
const EFFORT_NAMES = { none: 'なし', minimal: '最小', low: '低', medium: '標準', high: '高', xhigh: '最高', max: '最大' };
const LABELS = { model: 'モデル', effort: '推論', voice: '声', wait: '待つ時間' };
const WAITS = [60, 120, 180, 300, 600, 900, 1800];
// The AI settings in the order of the work: [stage icon, heading, rows]. A row: [name, what it does, setting names].
const AI_GROUPS = [
  [
    1,
    'ヒアリング',
    [
      ['会話の相手', '声で話しかけて、業務を聞き取ります。', ['live_model', 'live_voice']],
      ['会話中のメモ', '聞いた内容を、その場で下書きにします。', ['draft_model', 'draft_effort']],
      ['じっくり考える質問', '「どうすれば実現できる？」のような質問に、よく考えて答えます。', ['delegate_model', 'delegate_effort']],
    ],
  ],
  [
    2,
    '資料作成',
    [
      ['要件定義書と説明資料', '会話の全体から、2つの資料を作ります。推論は、会話を始める画面で選びます。', ['final_model']],
      ['画面を閉じたとき', '会話のあとに画面を閉じても、資料を自動で作ります。', ['auto_effort']],
      ['AIが混み合っているとき', '待つ時間を過ぎたら、順番待ちをやめて、すぐに作り始めます。', ['bg_queue_limit_sec', 'sync_effort']],
    ],
  ],
  [
    3,
    'システム作成・修正',
    [
      ['作成と修正', 'コードと画面を作り、要望に合わせて直します。', ['build_model', 'build_effort']],
      ['チャットの返事', '質問に答え、直す内容を整理します。', ['help_model', 'help_effort']],
    ],
  ],
];
const aiKeys = () => AI_GROUPS.flatMap(([, , rows]) => rows.flatMap((r) => r[2]));
const settingKind = (k) => (k === 'live_voice' ? 'voice' : k === 'bg_queue_limit_sec' ? 'wait' : /_effort$/.test(k) ? 'effort' : 'model');
// Which model an effort belongs to: some models cannot answer without reasoning.
const modelOf = (k) => ({ auto_effort: 'final_model', sync_effort: 'final_model' })[k] || k.replace('_effort', '_model');
// What the server knows (init, admin.settings), when it was read, and what was picked but not saved yet.
let adminView = null,
  viewAt = 0,
  draft = {},
  editing = '',
  modelsAsked = false;
const when = (t) => (t ? new Date(t).toLocaleString('ja-JP', { dateStyle: 'medium', timeStyle: 'short' }) : '');

function takeView(v) {
  if (!v?.settings) return;
  adminView = { ...adminView, ...v, check: v.check || adminView?.check || null };
  viewAt = Date.now();
  takeKeys(v.keys);
}
function takeKeys(keys) {
  if (!keys) return;
  if (adminView) adminView.keys = keys;
  const before = config.openai + ' ' + config.claude;
  config.openai = !!keys.openai?.set;
  config.claude = !!keys.anthropic?.set;
  if (before !== config.openai + ' ' + config.claude) bar();
}

// ---------------------------------------------------------------- APIキー

// One key: the field, 登録 or 変更, 削除. The value itself is never shown again.
function keyLine(id, label) {
  const s = adminView.keys?.[id] || {};
  return `<div class="keyLine"><div class="keyField ${s.set ? 'set' : ''}">${ic(s.set ? 'circle-check' : 'key-round', 20)}<input id="key-${id}" type="password" autocomplete="new-password" spellcheck="false" autocapitalize="off" maxlength="8192" aria-label="${esc(label)}" placeholder="${s.set ? '登録済み　••••••••••••' + esc(s.last4 || '') : '未登録'}"></div>${linkButton('saveKey:' + id, s.set ? '変更' : '登録', '', s.set ? 'outline' : 'primary')}${s.set ? linkButton('removeKey:' + id, '削除') : ''}</div>
 ${s.updatedAt ? `<small>${esc(when(s.updatedAt))}　${esc(s.updatedBy || '')}</small>` : ''}`;
}
function keysPanel() {
  return ['openai', 'anthropic']
    .map((id) => `<section class="setGroup keyRow"><h3>${esc(keyNames[id])}</h3><p class="what">${KEY_USES[id]}に使います。</p>${keyLine(id, keyNames[id] + 'のAPIキー')}</section>`)
    .join('');
}

// ---------------------------------------------------------------- 自動作成（スプレッドシート・GAS・GitHub Pages）

function autoPanel() {
  const ready = !!adminView.auto,
    repo = adminView.settings.github_repo || '';
  return `<section class="setGroup"><h3><span class="fi make">${ic('table-2', 22)}</span>スプレッドシートとGAS</h3>
 <div class="setRow place"><div><b>${ready ? '使えます' : '準備がまだです'}</b><p class="what">作ったシステムを、担当者のドライブに自動で置きます。${ready ? '' : '<br>Google Cloudのプロジェクトをつなぎ、Apps Script APIをオンにすると使えます。'}</p></div>
 <div class="placeNow">${ready ? '' : `<a class="btn outline" target="_blank" rel="noopener noreferrer" href="https://script.google.com/home/usersettings"><span>Apps Script API</span>${ic('external-link', 14)}</a>${linkButton('checkAuto', '確かめる', '', 'primary')}`}</div></div></section>
 <section class="setGroup keyRow"><h3><span class="fi make">${ic('app-window', 22)}</span>GitHub Pages</h3>
 <p class="what">画面だけを、公開のページに置きます。データとプログラムは置きません。</p>
 <label class="field" for="repo">リポジトリ<input id="repo" maxlength="140" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="組織名/リポジトリ名" value="${esc(repo)}"></label>
 <label class="field" for="key-github">トークン</label>${keyLine('github', 'GitHubのトークン')}</section>`;
}

// ---------------------------------------------------------------- AI

const savedValue = (k) => adminView.settings[k];
const pickedValue = (k) => (k in draft ? draft[k] : savedValue(k));
const isDefault = (k) => String(pickedValue(k)) === String(adminView.defaults[k]);
const isFixed = (k) => (adminView.fixed || []).includes(k);
const waitName = (n) => (n % 60 ? n + '秒' : n / 60 + '分');
// The choices of one setting: [value, words]. What is in use is always among them.
function choicesOf(k) {
  const c = adminView.choices || {};
  const kind = settingKind(k);
  let list;
  if (kind === 'wait') list = WAITS.map((n) => [n, waitName(n)]);
  else if (kind === 'voice') list = (c.voices || []).map((v) => [v.id, v.name]);
  else if (kind === 'model')
    list = (c[k === 'live_model' ? 'live' : /^(?:build|help)_/.test(k) ? 'claude' : 'text'] || []).map((m) => [m.id, m.name + (m.hint ? '　' + m.hint : '')]);
  else {
    const model = modelOf(k);
    const claude = /^(?:build|help)_/.test(k);
    const none = !claude && (c.text || []).find((m) => m.id === pickedValue(model))?.none;
    list = [...(none ? ['none'] : []), 'low', 'medium', 'high', 'xhigh'].map((e) => [e, EFFORT_NAMES[e]]);
  }
  for (const v of [pickedValue(k), adminView.defaults[k]])
    if (v !== undefined && v !== '' && !list.some(([x]) => String(x) === String(v)) && !(kind === 'effort' && v === 'none'))
      list.push([v, kind === 'effort' ? EFFORT_NAMES[v] || v : kind === 'wait' ? waitName(Number(v)) : v]);
  return kind === 'wait' ? list.sort((a, b) => a[0] - b[0]) : list;
}
function settingSelect(k) {
  const kind = settingKind(k);
  return `<label class="pick ${kind === 'model' || kind === 'wait' ? 'wide' : ''}"><span>${LABELS[kind]}</span><select data-setting="${k}" ${isFixed(k) ? 'disabled' : ''}>${choicesOf(k)
    .map(
      ([v, words]) =>
        `<option value="${esc(v)}" ${String(v) === String(pickedValue(k)) ? 'selected' : ''}>${esc(words)}${String(v) === String(adminView.defaults[k]) ? '（初期設定）' : ''}</option>`,
    )
    .join('')}</select></label>`;
}
function aiPanel() {
  return `<p class="what">推論は、深いほど答えが丁寧になり、時間と料金が増えます。</p>${AI_GROUPS.map(
    ([icon, title, rows]) =>
      `<section class="setGroup"><h3>${stepIcon(icon, 22)}${title}</h3>${rows
        .map(
          ([name, what, keys]) =>
            `<div class="setRow"><div><b>${name}</b><p class="what">${what}${keys.some(isFixed) ? '<br>スクリプトのプロパティで固定されています。' : ''}</p></div>${keys.map(settingSelect).join('')}</div>`,
        )
        .join('')}</section>`,
  ).join('')}`;
}
const changedAI = () => aiKeys().filter((k) => k in draft && String(draft[k]) !== String(savedValue(k)));
const ownAI = () => aiKeys().filter((k) => !isDefault(k) && !isFixed(k)).length;
const aiWords = () =>
  changedAI().length ? '変更は、まだ保存していません。' : ownAI() ? `初期設定から、${ownAI()}項目を変えています。` : 'すべて初期設定です。';
// The foot of the dialog: messages, and on the AI tab how the settings stand and 保存.
function footHTML() {
  const ai = linkPage === 'ai' && adminView;
  return `<div class="linkFeedback" role="status" aria-live="polite">${ai ? aiWords() : ''}</div>${
    ai
      ? `${ownAI() ? linkButton('defaultsAI', '初期設定に戻す') : ''}<button type="button" class="btn primary" data-link="saveAI" ${changedAI().length ? '' : 'disabled'}>保存</button>`
      : ''
  }`;
}
// A pick is kept until 保存. A model that cannot skip reasoning takes the lightest one instead.
function pickSetting(el) {
  const k = el.dataset.setting;
  draft[k] = settingKind(k) === 'wait' ? Number(el.value) : el.value;
  if (settingKind(k) === 'model')
    for (const e of aiKeys().filter((x) => /_effort$/.test(x) && modelOf(x) === k))
      if (pickedValue(e) === 'none' && !choicesOf(e).some(([v]) => v === 'none')) draft[e] = 'low';
  drawPanel(k);
}

// ---------------------------------------------------------------- 保存先

function storageRow(k, name, what, icon, url, label) {
  const own = String(savedValue(k) || '') !== String(adminView.defaults[k] || '');
  const fixed = isFixed(k);
  const open = editing === k;
  return `<div class="setRow place"><div><b>${name}</b><p class="what">${what}${fixed ? '<br>スクリプトのプロパティで固定されています。' : ''}</p></div>
 <div class="placeNow">${safeURL(url) ? `<a class="btn outline" target="_blank" rel="noopener noreferrer" href="${safeURL(url)}">${ic(icon, 18)}<span>${esc(label)}</span>${ic('external-link', 14)}</a>` : `<span class="what">まだありません</span>`}${fixed || open ? '' : linkButton('edit:' + k, '変更')}</div>
 ${
   open
     ? `<div class="placeEdit"><label for="place">新しい${name}のURL</label><div class="toolrow"><input id="place" type="url" inputmode="url" maxlength="300" spellcheck="false" autocomplete="off">${linkButton('savePlace:' + k, '保存', '', 'primary')}${linkButton('edit:', 'やめる')}</div>${own ? linkButton('resetPlace:' + k, '初期設定に戻す', 'rotate-ccw', 'text') : ''}</div>`
     : ''
 }</div>`;
}
// The server's check of the folder: an error text and/or short warnings.
function checkNotes() {
  const c = adminView.check;
  if (!c) return '';
  return [
    ...(c.error ? [c.error] : []),
    ...(c.warnings || []),
    ...(c.members?.length ? ['共有ドライブの不要なメンバー　' + c.members.join('、')] : []),
  ]
    .map((t) => `<p class="note" role="alert">${esc(t)}</p>`)
    .join('');
}
function storagePanel() {
  const c = adminView.check || {};
  const origins = adminView.settings.frontend_origins || [];
  return `${checkNotes()}<section class="setGroup"><h3><span class="fi">${ic('hard-drive', 22)}</span>Google ドライブ</h3>
 ${storageRow('root_folder_id', '保存先のフォルダ', '全員の案件、会話、資料、依頼のファイルを、すべてこの中に保存します。', 'folder-open', adminView.rootUrl, c.root || 'フォルダを開く')}
 ${storageRow('template_id', 'スライドのテンプレート', 'システム説明は、このスライドの形で作ります。', 'presentation', adminView.templateUrl, c.template || 'テンプレートを開く')}</section>
 ${
   origins.length
     ? `<section class="setGroup"><h3><span class="fi">${ic('monitor', 22)}</span>開発用</h3><div class="setRow place"><div><b>開発用のURL</b><p class="what">公開前の画面を、開発者のパソコンで試すためのURLです。ふだんの利用には要りません。</p></div><div class="placeNow"><span>${origins.map(esc).join('<br>')}</span>${isFixed('frontend_origins') ? '' : linkButton('dropOrigins', '外す')}</div></div></section>`
     : ''
 }`;
}

// ---------------------------------------------------------------- 表示と保存

const panelHTML = () =>
  !adminView ? '<p class="help" role="status">読み込んでいます</p>' : ({ keys: keysPanel, ai: aiPanel, auto: autoPanel, storage: storagePanel })[linkPage]();
// focus: the setting whose select keeps the keyboard.
function drawPanel(focus = '') {
  const box = $('.linkPanel', dialog);
  if (!box) return;
  box.innerHTML = panelHTML();
  if ($('.modalfoot', dialog)) $('.modalfoot', dialog).innerHTML = footHTML();
  if (focus) $(`[data-setting="${focus}"]`, box)?.focus({ preventScroll: true });
}
// Something is being typed: the panel is not drawn again under the reader's hands.
const panelInUse = () => $$('.linkPanel input', dialog).some((x) => x.value !== x.defaultValue || x === document.activeElement) || $('.linkPanel select:focus', dialog);
// The dialog opens with what is known; the server is asked behind it.
async function refreshAdmin(tab) {
  const draw = () => {
    if (modalKind === 'settings' && linkPage === tab && !panelInUse()) drawPanel();
  };
  if (!adminView || Date.now() - viewAt > 60000) {
    takeView(await call('admin.settings'));
    draw();
  }
  if (tab === 'storage') {
    const r = await call('admin.check');
    takeCheck(r);
    draw();
  }
  // New models of the providers: looked for once a day.
  if (tab === 'ai' && !modelsAsked && (config.openai || config.claude) && Date.now() - (adminView.choices?.at || 0) > 86400000) {
    modelsAsked = true;
    const r = await call('admin.models');
    if (r?.choices) adminView.choices = r.choices;
    draw();
  }
}
function takeCheck(r) {
  if (r?.check) adminView.check = r.check;
  if (r && 'auto' in r) config.auto = adminView.auto = !!r.auto;
}
const adminCommands = ['checkAuto', 'saveKey', 'removeKey', 'dropKey', 'saveAI', 'defaultsAI', 'edit', 'savePlace', 'resetPlace', 'movePlace', 'dropOrigins'];
const saveSettings = async (settings) => takeView(await call('admin.settings.set', { settings }));
const tabOfKey = (id) => (id === 'github' ? 'auto' : 'keys');
let nextPlace = '';
async function adminLink(cmd, arg) {
  if (!config.admin) throw Error('管理者のみ利用できます。');
  if (cmd === 'checkAuto') {
    takeCheck(await call('admin.check'));
    settings('auto', adminView.auto ? '使えるようになりました。' : 'まだ使えません。');
  }
  if (cmd === 'saveKey') {
    const node = $('#key-' + arg);
    const key = node.value.trim();
    if (!key) {
      node.focus();
      throw Error(keyNames[arg] + 'の新しいキーを入力してください。');
    }
    const repo = $('#repo')?.value.trim();
    if (arg === 'github' && !repo) {
      $('#repo').focus();
      throw Error('リポジトリを入力してください。');
    }
    const r = await call('admin.keys.set', { name: arg, key, ...(arg === 'github' ? { repo } : {}) });
    node.value = '';
    if (r.choices && adminView) adminView.choices = r.choices;
    if (r.settings && adminView) adminView.settings = r.settings;
    takeKeys(r.keys);
    settings(tabOfKey(arg), r.missing?.length ? '登録しました。このキーで使えないモデル　' + r.missing.join('、') : '登録しました。');
  }
  if (cmd === 'removeKey')
    pop(
      keyNames[arg] + (arg === 'github' ? '' : 'のキー') + 'を削除しますか？',
      `<p>登録し直すまで、${KEY_USES[arg]}を使えなくなります。</p><div class="rightend">${linkButton('tab:' + tabOfKey(arg), 'キャンセル')}${linkButton('dropKey:' + arg, '削除', '', 'primary')}</div>${linkFooter}`,
      'settings',
    );
  if (cmd === 'dropKey') {
    takeKeys((await call('admin.keys.delete', { name: arg })).keys);
    settings(tabOfKey(arg), '削除しました。');
  }
  if (cmd === 'defaultsAI') {
    draft = Object.fromEntries(aiKeys().filter((k) => !isFixed(k)).map((k) => [k, adminView.defaults[k]]));
    drawPanel();
  }
  if (cmd === 'saveAI') {
    // Only what was changed is sent.
    await saveSettings(Object.fromEntries(changedAI().map((k) => [k, draft[k]])));
    draft = {};
    drawPanel();
    linkMessage('保存しました。');
  }
  if (cmd === 'edit') {
    editing = arg;
    drawPanel();
    $('#place')?.focus();
  }
  if (cmd === 'savePlace' || cmd === 'resetPlace') {
    const value = cmd === 'savePlace' ? $('#place').value.trim() : adminView.defaults[arg] || '';
    if (cmd === 'savePlace' && !value) {
      $('#place').focus();
      throw Error('Google ドライブのURLを入れてください。');
    }
    if (arg === 'root_folder_id') {
      nextPlace = value;
      return pop(
        '保存先を変えますか？',
        `<p>いまの案件は、新しい保存先に移りません。全員の履歴から、いまの案件が見えなくなります。</p><p>元の保存先に戻すと、また見えます。</p><div class="rightend">${linkButton('tab:storage', 'キャンセル')}${linkButton('movePlace', '変える', '', 'primary')}</div>${linkFooter}`,
        'settings',
      );
    }
    await saveSettings({ [arg]: value });
    settings('storage', '保存しました。');
  }
  if (cmd === 'movePlace') {
    // The project on screen belongs to the old folder: save it there, then start again.
    if (dirty) await save();
    await saveSettings({ root_folder_id: nextPlace });
    location.reload();
  }
  if (cmd === 'dropOrigins') {
    await saveSettings({ frontend_origins: [] });
    settings('storage', '外しました。');
  }
}
document.addEventListener('change', (e) => {
  if (e.target.matches('[data-setting]') && adminView) pickSetting(e.target);
});

// ---------------------------------------------------------------- 管理者（管理画面の右側）

const addedAdmins = () => adminView?.settings.admins || [];
function adminsCard() {
  const fixed = adminView?.settings.fixed_admins || [];
  const row = (email, right) => `<li><span title="${esc(email)}">${esc(email)}</span>${right}</li>`;
  return `<section class="card admins"><h2 class="band">管理者</h2>
 <p>依頼のメールが届き、管理画面と設定を使えます。</p>
 <ul>${fixed.map((x) => row(x, '<small>固定</small>')).join('')}${addedAdmins()
   .filter((x) => !fixed.includes(x))
   .map((x) => row(x, x === config.email ? '<small>自分</small>' : button('adminAsk:' + addedAdmins().indexOf(x), '外す', '', 'text', `aria-label="${esc(x)}を外す"`)))
   .join('')}</ul>
 <div class="toolrow"><div class="suffixed"><input id="adminName" value="${esc(desk.name)}" maxlength="120" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="追加する人のメールアドレス" placeholder="メールアドレス"><span>@tb-m.com</span></div>${button('adminAdd', '追加', '', 'outline')}</div></section>`;
}
async function adminsAction(a, i) {
  if (a === 'adminAdd') {
    const name = desk.name.trim().replace(/@tb-m\.com$/i, '');
    if (!name) {
      $('#adminName')?.focus();
      throw Error('追加する人のメールアドレスを入力してください。');
    }
    const b = $('[data-action="adminAdd"]');
    if (b) b.disabled = true;
    try {
      const r = await call('admin.members.add', { email: name });
      if (adminView) adminView.settings = r.settings;
      desk.name = '';
      notify('管理者に追加しました。');
    } finally {
      if (page === 'desk') drawDesk();
    }
    return;
  }
  const email = addedAdmins()[i];
  if (!email) return;
  if (a === 'adminAsk') {
    confirmBox('管理者から外しますか？', email, 'adminDrop:' + i, '外す');
    return;
  }
  const b = $('.rightend .primary', dialog);
  if (b) b.disabled = true;
  try {
    adminView.settings = (await call('admin.members.remove', { email })).settings;
  } finally {
    if (b) b.disabled = false;
  }
  close();
  if (page === 'desk') drawDesk();
  notify('管理者から外しました。');
}
