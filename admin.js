'use strict';
// Admin tabs of the settings dialog: provider API keys and app settings.
// Key values are sent once to the server and never read back (only "登録済み" and the last 4 characters).
const adminTabs = { keys: 'APIキー', admin: '管理' };
const keyNames = { openai: 'OpenAI', anthropic: 'Claude' };
// Known settings in display order. Lists are one entry per line.
const settingFields = [
  ['admins', '管理者', 'list'],
  ['root_folder_id', 'ルートフォルダ'],
  ['template_id', 'スライドのテンプレート'],
  ['frontend_origins', '画面のURL', 'list'],
  ['final_model', '要件整理'],
  ['draft_model', '下書き'],
  ['draft_effort', '下書きの推論'],
  ['live_model', '音声対話'],
  ['live_voice', '音声'],
  ['delegate_model', '委譲'],
  ['delegate_effort', '委譲の推論'],
  ['auto_effort', '自動整理の推論'],
  ['sync_effort', '同期整理の推論'],
  ['bg_queue_limit_sec', '待ち時間の上限 秒'],
  ['build_model', '試作・修正'],
  ['build_effort', '試作・修正の推論'],
  ['help_model', '相談'],
  ['help_effort', '相談の推論'],
];
// Shown as text, never as fields.
const settingMeta = new Set(['updatedAt', 'updated_at', 'updatedBy', 'updated_by', 'fixed_admins', 'fixedAdmins']);
let adminState = { keys: null, settings: null, fixed: [], check: null };
const when = (t) => (t ? new Date(t > 1e12 ? t : t * 1000).toLocaleString('ja-JP') : '');
function keysPanel() {
  return `<div id="keyRows"><p class="help">読み込み中</p></div>${linkFooter}`;
}
function keyRows() {
  const k = adminState.keys || {};
  return Object.entries(keyNames)
    .map(([id, label]) => {
      const s = k[id] || {};
      return `<div class="keyRow"><div class="linkTop"><h3>${esc(label)}</h3><span class="linked">${s.set ? '登録済み ••••' + esc(s.last4 || '') : '未登録'}</span></div>
 ${s.updatedAt || s.updated_at ? `<small>${esc(when(s.updatedAt || s.updated_at))}　${esc(s.updatedBy || s.updated_by || '')}</small>` : ''}
 <label class="field">${esc(label)}のキー<input id="key-${esc(id)}" type="password" autocomplete="new-password" spellcheck="false" autocapitalize="off" maxlength="8192"></label>
 <div class="linkActions">${s.set ? linkButton('removeKey:' + id, '削除', '', 'ghost') : ''}<span></span>${linkButton('saveKey:' + id, '確認して保存', 'check', 'primary')}</div></div>`;
    })
    .join('');
}
function adminPanel() {
  return `<div id="adminForm"><p class="help">読み込み中</p></div>${linkFooter}`;
}
// The server's check of the root folder: an error text and/or a list of short warnings.
function checkNotes() {
  const c = adminState.check;
  if (!c) return '';
  const list = [
    ...(typeof c === 'string' ? [c] : []),
    ...(c.error ? [c.error] : []),
    ...(Array.isArray(c.warnings) ? c.warnings : []),
    ...(c.members?.length ? ['共有ドライブの不要なメンバー　' + c.members.join('、')] : []),
  ];
  return list.map((t) => `<p class="note" role="alert">${esc(t)}</p>`).join('');
}
function adminForm() {
  const s = adminState.settings || {};
  const fixed = new Set(adminState.fixed || []);
  const known = new Map(settingFields.map((f) => [f[0], f]));
  // Settings the server has but this screen has no label for are still shown, under their own name.
  const extra = Object.keys(s)
    .filter((k) => !known.has(k) && !settingMeta.has(k) && (typeof s[k] !== 'object' || Array.isArray(s[k])))
    .map((k) => [k, k, Array.isArray(s[k]) ? 'list' : '']);
  const field = ([id, label, kind]) => {
    const off = fixed.has(id) ? 'disabled' : '';
    const v = s[id];
    return kind === 'list' || Array.isArray(v)
      ? `<label class="field">${esc(label)}<textarea data-setting="${esc(id)}" data-list="1" rows="1" spellcheck="false" ${off}>${esc((Array.isArray(v) ? v : v ? [v] : []).join('\n'))}</textarea></label>`
      : `<label class="field">${esc(label)}<input data-setting="${esc(id)}" value="${esc(v ?? '')}" maxlength="300" spellcheck="false" ${off}></label>`;
  };
  const fixedAdmins = s.fixed_admins || s.fixedAdmins || [];
  return `${checkNotes()}${field(settingFields[0])}
 ${fixedAdmins.length ? `<small>固定　${esc(fixedAdmins.join('、'))}</small>` : ''}
 ${[...settingFields.slice(1).filter(([id]) => id in s || !Object.keys(s).length), ...extra].map(field).join('')}
 ${s.updatedAt || s.updated_at ? `<small>${esc(when(s.updatedAt || s.updated_at))}　${esc(s.updatedBy || s.updated_by || '')}</small>` : ''}
 <div class="rightend">${linkButton('saveSettings', '保存', 'check', 'primary')}</div>`;
}
function keysFrom(keys) {
  if (!keys) return;
  adminState.keys = keys;
  config.openai = !!keys.openai?.set;
  config.claude = !!keys.anthropic?.set;
  bar();
}
async function loadAdminPanel(tab) {
  if (!config.admin) return;
  if (tab === 'keys') {
    keysFrom(await call('admin.keys'));
    if ($('#keyRows')) $('#keyRows').innerHTML = keyRows();
  } else {
    const r = await call('admin.settings');
    adminState.settings = r.settings || {};
    adminState.fixed = Array.isArray(r.fixed) ? r.fixed : [];
    adminState.check = r.check || null;
    if ($('#adminForm')) {
      $('#adminForm').innerHTML = adminForm();
      growAll(dialog);
    }
  }
}
async function adminLink(cmd, arg) {
  if (!config.admin) throw Error('管理者のみ利用できます。');
  if (cmd === 'saveKey') {
    const node = $('#key-' + arg);
    const key = node.value.trim();
    if (!key) throw Error('キーを入力してください。');
    const r = await call('admin.keys.set', { name: arg, key });
    node.value = '';
    keysFrom(r.keys);
    settings('keys', r.missing?.length ? '保存しました。未提供のモデル　' + r.missing.join('、') : '保存しました。');
    return;
  }
  if (cmd === 'removeKey') {
    pop(
      keyNames[arg] + 'のキーを削除しますか？',
      `<p>登録し直すまで、AIを使えなくなります。</p><div class="rightend">${linkButton('tab:keys', 'キャンセル')}${linkButton('dropKey:' + arg, '削除', '', 'primary')}</div>${linkFooter}`,
      'settings',
    );
    return;
  }
  if (cmd === 'dropKey') {
    const r = await call('admin.keys.delete', { name: arg });
    keysFrom(r.keys);
    settings('keys', '削除しました。');
    return;
  }
  if (cmd === 'saveSettings') {
    // Only what was changed is sent.
    const changes = {};
    const before = adminState.settings || {};
    for (const el of $$('[data-setting]', dialog)) {
      if (el.disabled) continue;
      const id = el.dataset.setting;
      const value = el.dataset.list
        ? el.value
            .split(/[\s,、]+/)
            .map((x) => x.trim())
            .filter(Boolean)
        : el.value.trim();
      const old = el.dataset.list ? (Array.isArray(before[id]) ? before[id] : before[id] ? [before[id]] : []) : String(before[id] ?? '');
      if (JSON.stringify(value) !== JSON.stringify(old))
        changes[id] = typeof before[id] === 'number' && value !== '' && !isNaN(value) ? Number(value) : value;
    }
    if (!Object.keys(changes).length) return linkMessage('変更はありません。');
    const r = await call('admin.settings.set', { settings: changes });
    adminState.settings = r.settings || adminState.settings;
    if (r.check) adminState.check = r.check;
    settings('admin', '保存しました。');
  }
}
