'use strict';
const $ = (q, el = document) => el.querySelector(q),
  $$ = (q, el = document) => Array.from(el.querySelectorAll(q));
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const ic = (name, px = 18) =>
  `<svg width="${px}" height="${px}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.75" aria-hidden="true">${ICONS[name] || ''}</svg>`;
const two = (n) => String(n).padStart(2, '0'),
  cut = (s, len) => (s.length > len ? s.slice(0, len - 1) + '…' : s);
const CHAPTERS = [
  '概要と背景',
  '目的・ゴール',
  '現状の課題',
  '関係者・利用者',
  '現状の業務フロー',
  'あるべき業務フロー',
  '解決策とシステム全体像',
  '機能要件と受け入れ基準',
  '非機能要件',
  'データ要件',
  '画面と操作',
  '前提・制約',
  'リスクと対策',
  '実装ロードマップ',
  '未決事項・確認事項',
  '次のアクション',
  '実装担当者・AIへの引き継ぎ',
];
const samples = [
  {
    title: '未対応案件の通知',
    icon: 'bell',
    brief: '営業の案件表から未対応の案件を抽出し、担当者ごとにLINE WORKSの通知文をまとめたい。',
    cols: typeof SALES_EXAMPLE_ROWS!=='undefined' ? ['案件名','取引先','担当','フェーズ','見込金額（円）','期限','ステータス','対応メモ'] : ['案件名', '担当', '期限', 'ステータス'],
    rows: typeof SALES_EXAMPLE_ROWS!=='undefined' ? SALES_EXAMPLE_ROWS : [
      ['見積の確認', '営業A', '月曜', '未対応'],
      ['サンプルの発送', '営業B', '水曜', '完了'],
      ['商談後の連絡', '営業A', '金曜', '未対応'],
    ],
  },
  {
    title: '経費申請のチェック',
    icon: 'clipboard-check',
    brief: '経費申請を一覧で確認して、領収書がない申請と差し戻しが必要なものを見つけたい。',
    cols: ['申請内容', '申請者', '金額', '領収書', 'ステータス'],
    rows: [
      ['交通費', '申請者A', '1,280', 'なし', '未対応'],
      ['備品購入', '申請者B', '3,420', 'あり', '完了'],
      ['出張費', '申請者C', '15,000', 'なし', '未対応'],
    ],
  },
  {
    title: '商談記録の整理',
    icon: 'messages-square',
    brief: '商談メモから次のアクションを整理して、担当者や対応期限を一覧で確認したい。',
    cols: ['顧客', 'アクション', '担当', '期限', 'ステータス'],
    rows: [
      ['企業A', '仕様書の送付', '担当者A', '水曜', '未対応'],
      ['企業B', '次回日程の調整', '担当者B', '今週', '未対応'],
      ['企業C', '見積を回答', '担当者A', '本日', '完了'],
    ],
  },
];
const checkList = [
  '利用者・管理者の範囲と権限を確認した',
  'APIキーや個人情報が試作品に含まれていない',
  '必要な管理画面と外部連携の対応範囲を確認した',
  '通常時と例外時の動作を確認した',
  '事業部が受け入れ条件と未対応項目を確認した',
];
// Session: filled by the one init call at start-up (ui.js boot).
let config = { authenticated: false, email: '', admin: false, openai: false, claude: false, limits: {} };
// Fields the server keeps for itself; never sent back on save.
const SERVER_FIELDS = ['hearing', 'request', 'folderId', 'folderUrl', 'owner', 'createdAt'];
const TEAM_OPTIONS = [
  'AIチームに細かいデザイン要件を伝えて、もっといい感じにしてほしい',
  '自分以外のメンバーも使えるアプリにしてほしい',
  'セキュリティを強化してほしい',
  'GoogleやLINE WORKSなど、外部サービスと連携したい',
  'その他',
];
const TEAM_STATUSES = ['未対応', '対応中', '回答済み'];
const KEYISH = /(?:sk-|ya29\.|AIza)[\w.-]{18,}/;
const newProject = () => ({
  id: '',
  rev: 0,
  title: '新しいプロジェクト',
  step: 1,
  target: 'auto',
  approved: 0,
  done: [],
  advice: [],
  brief: '',
  files: [],
  messages: [],
  sample: -1,
  builds: [],
  spec: null,
  tasks: [],
  checks: checkList.map((text) => ({ text, done: false })),
  notes: '',
  requestText: '',
  ai: true,
  delivered: false,
});
let p = newProject(),
  view = 'flow',
  selected = 1,
  page = 0,
  busy = '',
  phoneView = 'chat',
  dirty = false,
  saving = Promise.resolve(),
  saveTimer,
  buildIndex = -1,
  nowStatus = '',
  uploading = false,
  projectList = [],
  savedShape = '';
// The browser keeps only small screen state (last project id, running job id), per account.
// Project content is never written to the device (shared PCs).
let storePrefix = 'dm:';
const mem = {};
function userPrefix(email) {
  let h = 2166136261;
  for (const c of String(email).toLowerCase()) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  return 'dm:' + h.toString(36) + ':';
}
const getLocal = (k) => {
  if (Object.hasOwn(mem, k)) return mem[k];
  try {
    return localStorage.getItem(storePrefix + k) || '';
  } catch {
    return '';
  }
};
function putLocal(k, v) {
  try {
    delete mem[k];
    v ? localStorage.setItem(storePrefix + k, v) : localStorage.removeItem(storePrefix + k);
  } catch {
    mem[k] = v;
  }
}
function toastclose(el) {
  el?.remove();
}
function notify(text, error = false) {
  const n = document.createElement('button');
  n.className = 'toast' + (error ? ' error' : '');
  n.innerHTML = ic(error ? 'circle-alert' : 'circle-check') + '<span>' + esc(text) + '</span>' + ic('x', 15);
  n.onclick = () => n.remove();
  $('#notices').append(n);
  setTimeout(() => toastclose(n), error ? 10500 : 3600);
}
// All server calls go through the Apps Script bridge (bridge.js). Action names: design §4.
async function call(action, payload = {}, opts) {
  try {
    return await Bridge.call(action, payload, opts);
  } catch (e) {
    if (e.code === 'AUTH' && config.authenticated) {
      dirty = false;
      clearTimeout(saveTimer);
      config.authenticated = false;
      if ($('#dialog').open) $('#dialog').close();
      lockedScreen('login');
    }
    throw e;
  }
}
function remember(list) {
  if (Array.isArray(list)) projectList = list;
  return projectList;
}
async function listProjects() {
  return remember(await call('projects.list'));
}
async function readProject(id) {
  return call('projects.get', { id });
}
async function removeProject(id) {
  await call('projects.delete', { id });
  remember(projectList.filter((x) => x.id !== id));
  putLocal('job.' + id, '');
}
function status(s) {
  nowStatus = s;
  let e = $('#saved');
  if (e) e.textContent = s;
}
function delaySave() {
  dirty = true;
  clearTimeout(saveTimer);
  status('保存待ち');
  saveTimer = setTimeout(() => save().catch((e) => notify(e.message, true)), 1500);
}
// What this screen owns: everything but the server fields and the revision stamps.
function shape(x) {
  const sorted = (v) =>
    Array.isArray(v)
      ? v.map(sorted)
      : v && typeof v === 'object'
        ? Object.fromEntries(
            Object.keys(v)
              .sort()
              .map((k) => [k, sorted(v[k])]),
          )
        : v;
  const o = { ...x };
  for (const k of [...SERVER_FIELDS, 'rev', 'updatedAt', 'updated', 'id']) delete o[k];
  return JSON.stringify(sorted(o));
}
function outgoing(x) {
  const o = { ...x };
  for (const k of SERVER_FIELDS) delete o[k];
  return o;
}
// Take a fresh copy from the server: revision and server fields only (the screen keeps its own edits).
function adopt(server) {
  p.rev = server.rev;
  for (const k of SERVER_FIELDS) {
    if (k in server) p[k] = server[k];
    else delete p[k];
  }
}
// The server changed only its own fields (hearing, request, folder): take its revision and save again.
// Anything else means another tab changed the project.
async function reconcile(current) {
  const server = await readProject(current.id);
  if (shape(server) !== savedShape) throw Error('別の画面で更新されました。履歴から開き直してください。');
  if (p === current) adopt(server);
  else current.rev = server.rev;
}
// force: also save an empty new project, and send even when nothing changed (brings the revision
// up to date before calls that check it: task.run, team.submit).
async function save(force = false) {
  clearTimeout(saveTimer);
  const current = p;
  if (!force && !p.id && !p.brief.trim() && !p.files.length && p.step === 1) return;
  if (!force && p.id && shape(p) === savedShape) {
    dirty = false;
    status('保存済み');
    return saving;
  }
  saving = saving
    .catch(() => {})
    .then(async () => {
      // Queued behind a save that already sent this content.
      if (!force && current.id && p === current && shape(current) === savedShape) return;
      status('保存中');
      dirty = false;
      if (KEYISH.test(JSON.stringify(current))) throw Error('入力からキーらしき文字列を取り除いてください。');
      // The shape is taken when sending: edits made while the call runs are saved next time.
      let sentShape = '';
      const send = () => {
        sentShape = shape(current);
        return call('projects.save', { project: outgoing(current), baseRev: current.rev || 0 });
      };
      let r;
      try {
        r = await send();
      } catch (e) {
        if (e.code !== 'CONFLICT' || !current.id) throw e;
        await reconcile(current);
        r = await send();
      }
      current.id = r.id;
      current.rev = r.rev;
      if (r.updatedAt) current.updatedAt = r.updatedAt;
      if (r.folderUrl) current.folderUrl = r.folderUrl;
      if (p === current) {
        savedShape = sentShape;
        putLocal('last', p.id);
        const { id, title, step, rev, updatedAt, delivered } = current;
        remember([{ ...(projectList.find((x) => x.id === id) || {}), id, title, step, rev, updatedAt, delivered }, ...projectList.filter((x) => x.id !== id)]);
        if (!dirty) status('保存済み');
      }
    })
    .catch((e) => {
      dirty = true;
      status('保存エラー');
      throw e;
    });
  return saving;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Jobs run on the server: task.work runs it now while this screen is open, the 1-minute trigger otherwise.
async function waitJob(jobId, rev) {
  const start = Date.now();
  let kick = call('task.work', { job: jobId })
    .catch(() => {})
    .then(() => {
      kick = null;
    });
  for (;;) {
    const wait = sleep(Date.now() - start < 30000 ? 3000 : 5000);
    await (kick ? Promise.race([wait, kick]) : wait);
    const s = await call('task.status', { job: jobId });
    if (s.status === 'error') {
      putLocal('job.' + p.id, '');
      throw Error(s.error || 'エラーが発生しました。もう一度お試しください。');
    }
    if (s.status === 'done') {
      putLocal('job.' + p.id, '');
      if (rev != null && p.rev !== rev) throw Error('作成中に内容が変わりました。再試行してください。');
      return s.result;
    }
    if (Date.now() - start > 900000) throw Error('処理時間の上限を超えました。');
  }
}
async function job(kind, extra = {}) {
  await save(true);
  const { job: id } = await call('task.run', { id: p.id, kind, rev: p.rev, extra });
  if (['kit', 'rework'].includes(kind))
    putLocal('job.' + p.id, JSON.stringify({ job: id, kind, rev: p.rev, version: extra.version }));
  return waitJob(id, p.rev);
}
function msg(role, text, method = '入力', at = p.step) {
  p.messages.push({ role, text: String(text), method, time: Date.now(), stage: at });
}
const columns = () =>
  p.files
    .flatMap((f) => f.sheets || [])
    .find((t) => t.columns.length)
    ?.columns.filter(Boolean)
    .slice(0, 10) || [];
function pages() {
  const s = p.spec,
    a = s?.sections;
  if (!a) return [];
  const rows = [
    ['要件の全体像', [s.headline, a[2], a[5], a[1]].map((x) => cut(String(x || '').split('\n')[0], 76)).join('\n')],
    ['現状の課題と影響', a[2]],
    ['現在の業務フロー', a[4], s.flows?.[0]],
    ['改善後の業務フロー', a[5], s.flows?.[1]],
    ['システムの構成', a[6], s.flows?.[2]],
    ['必要な機能と受け入れ基準', a[7]],
    ['前提と安全対策', a[8] + '\n' + a[11]],
    ['期待する効果とKPI', a[1]],
    ['導入の進め方', a[13]],
    ['未決事項と次のアクション', a[14] + '\n' + a[15]],
  ];
  const list = [{ title: cut(p.title, 46), text: cut(String(s.headline || ''), 110), cover: true }];
  for (let [title, t, flow] of rows) {
    const chunk = (v, limit = 51) => {
      const chars = Array.from(v.trim()),
        lines = [];
      while (chars.length > limit) {
        const mid = Math.ceil(chars.length / Math.ceil(chars.length / limit));
        let stop = mid;
        for (let j = limit - 1; j >= Math.floor(mid * 0.6); j--) {
          if (/[。、！？」）\s]/u.test(chars[j]) && chars.length - j > 9) {
            stop = j + 1;
            break;
          }
        }
        lines.push(chars.splice(0, stop).join('').trim());
      }
      if (chars.length) lines.push(chars.join('').trim());
      return lines;
    };
    let lines = t
      .split('\n')
      .filter(Boolean)
      .flatMap((x) => chunk(x));
    if (flow?.length && t.replace(/\s/g, '') === flow.join('→').replace(/\s/g, ''))
      lines = ['現行の手順　／　' + flow.length + '工程'];
    let n = 0;
    do {
      list.push({
        title: title + (n ? '　続き ' + (n + 1) : ''),
        text: lines.splice(0, flow?.length ? 2 : 4).join('\n'),
        flow: flow || [],
      });
      flow = [];
      n++;
    } while (lines.length);
  }
  return [...list, { title: '次のステップ', text: cut(String(s.todos?.[0] || a[15]), 85), cover: true }];
}
function addTask(text, owner = 'AIチーム') {
  text = text.trim();
  if (text && !p.tasks.some((t) => t.text === text)) p.tasks.push({ text, owner, done: false });
}
function assignTasks(list) {
  list.forEach((t) =>
    addTask(t, /情シス|API|権限/.test(t) ? '情シス' : /確認|担当者/.test(t) ? '事業部' : 'AIチーム'),
  );
}
function advance(n, tab = 'flow') {
  p.step = n;
  selected = n;
  view = tab;
  phoneView = 'chat';
  page = 0;
  buildIndex = -1;
}
function nameFor(suffix) {
  return p.title.replace(/[\\/:*?"<>|\n\r]/g, '_').slice(0, 56) + '_' + suffix;
}
function download(content, name, mime = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content], { type: mime }));
  const a = document.createElement('a');
  a.download = name;
  a.href = url;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
// Files cross the bridge as base64 (export results and uploads).
function blobFrom64(data, mime = 'application/octet-stream') {
  const bin = atob(String(data || ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}
async function exportFile(payload, fallbackName) {
  const r = await call('export', payload);
  download(blobFrom64(r.data, r.mime || 'application/octet-stream'), r.name || fallbackName);
}
function fileTo64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ''));
    r.onerror = () => reject(Error('ファイルを読み込めません。'));
    r.readAsDataURL(file);
  });
}
function csvCell(s) {
  return (
    '"' +
    String(s)
      .replace(/^(\s*[=+\-@])/, "'$1")
      .replaceAll('"', '""') +
    '"'
  );
}
// Inert data only is injected in the local example. No external services.
function trialApp(model) {
  const { columns, rows, title, accent, notify, limit } = model,
    root = document.querySelector('#trial');
  const $ = (q) => root.querySelector(q),
    el = (t, txt) => {
      let v = document.createElement(t);
      v.textContent = txt;
      return v;
    };
  const idx = columns.findIndex((c) => /対応状況|ステータス|状態/.test(c));
  const person = columns.findIndex((c) => /担当|申請者/.test(c));
  root.style.setProperty('--accent', accent);
  $('h1').textContent = title;
  let selected = -1,
    match = [],
    filter = model.initial || 'all';
  if (idx < 0) $('select').hidden = true;
  $('select').value = filter;
  function list() {
    const q = $('#q').value.trim().toLowerCase();
    match = rows
      .map((r, i) => ({ r, i }))
      .filter(
        ({ r }) =>
          (filter === 'all' || (filter === 'done') === /^(完了|対応済|済|承認)$/.test(r[idx])) &&
          r.join(' ').toLowerCase().includes(q),
      );
    $('tbody').replaceChildren();
    $('thead').replaceChildren();
    let tr = el('tr', '');
    for (let c of [...columns, '操作']) tr.append(el('th', c));
    $('thead').append(tr);
    for (let { r, i } of match) {
      tr = el('tr', '');
      r.forEach((t, j) => {
        let td = el('td', '');
        td.dataset.label = columns[j];
        if (j === idx) {
          const b = el('button', t || '未対応');
          b.className = /^(完了|対応済|済|承認)$/.test(t) ? 'done' : 'pending';
          b.onclick = () => {
            r[j] = b.className === 'done' ? '未対応' : '完了';
            list();
          };
          td.append(b);
        } else td.textContent = t;
        tr.append(td);
      });
      let b = el('button', '編集');
      b.onclick = () => edit(i);
      let td = el('td', '');
      td.dataset.label = '操作';
      td.append(b);
      tr.append(td);
      $('tbody').append(tr);
    }
    if (model.admin) {
      const pending = rows.filter((r) => !/^(完了|対応済|済|承認)$/.test(r[idx]));
      $('#stats').textContent =
        '全 ' +
        rows.length +
        ' 件　／　未対応 ' +
        pending.length +
        ' 件' +
        (person < 0 ? '' : '　／　担当未定 ' + pending.filter((r) => !r[person]).length + ' 件');
      $('#bulk').hidden = person < 0;
      $('#update').textContent = '表示中の ' + match.length + ' 件を変更';
      $('#update').disabled = !match.length;
      $('#result').textContent = '';
    }
    $('#count').textContent = match.length + ' 件 / 全' + rows.length + '件';
    $('#none').hidden = match.length > 0;
    $('#letter').hidden = true;
  }
  function edit(i) {
    selected = i;
    $('#fields').replaceChildren();
    columns.forEach((c, j) => {
      let l = el('label', c),
        f = el('input', '');
      f.maxLength = 250;
      f.value = rows[i]?.[j] ?? (j === idx ? '未対応' : '');
      f.required = j === 0;
      l.append(f);
      $('#fields').append(l);
    });
    $('#delete').hidden = i < 0;
    $('#editor').showModal();
  }
  $('#form').onsubmit = (e) => e.preventDefault();
  $('#form').onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing && e.target.tagName === 'INPUT') {
      e.preventDefault();
      $('#commit').click();
    }
  };
  $('#commit').onclick = () => {
    if (!$('#form').reportValidity()) return;
    let x = [...$('#fields').querySelectorAll('input')].map((f) => f.value.trim());
    if (!x[0]) return;
    if (selected < 0) rows.unshift(x);
    else rows[selected] = x;
    $('#editor').close();
    $('#q').value = '';
    $('select').value = filter = 'all';
    list();
  };
  $('#delete').onclick = () => {
    rows.splice(selected, 1);
    $('#editor').close();
    list();
  };
  $('#cancel').onclick = () => $('#editor').close();
  $('#q').oninput = list;
  $('select').onchange = (e) => {
    filter = e.target.value;
    list();
  };
  $('#new').onclick = () => edit(-1);
  if (model.admin) {
    $('#admin').hidden = false;
    $('#bulk').onsubmit = (e) => e.preventDefault();
    $('#assign').onkeydown = (e) => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault();
        $('#update').click();
      }
    };
    $('#update').onclick = () => {
      if (!$('#bulk').reportValidity()) return;
      const name = $('#assign').value.trim();
      if (!name || person < 0 || !match.length) return;
      const targets = match.map(({ r }) => [r, r[person]]);
      for (const [r] of targets) r[person] = name;
      list();
      $('#result').textContent = targets.length + '件を変更しました。';
      $('#undo').hidden = false;
      $('#undo').onclick = () => {
        for (const [r, v] of targets) if (rows.includes(r) && r[person] === name) r[person] = v;
        $('#undo').hidden = true;
        list();
        $('#result').textContent = '直前の一括変更を取り消しました。';
      };
    };
  }
  $('#notify').hidden = !notify;
  $('#notify').onclick = () => {
    const groups = new Map();
    for (let { r } of match) {
      if (/^(完了|対応済|済|承認)$/.test(r[idx])) continue;
      let owner = r[person] || '担当未定';
      if (!groups.has(owner)) groups.set(owner, []);
      groups.get(owner).push('・' + r.filter((x, i) => i !== idx && i !== person && x).join(' ／ '));
    }
    $('textarea').value =
      [...groups].map(([k, v]) => k + 'さん\n以下のご確認をお願いします。\n' + v.join('\n')).join('\n\n') ||
      '未対応の項目はありません。';
    $('#letter').hidden = false;
    $('textarea').select();
  };
  $('#csv').onclick = () => {
    const quote = (v) =>
      '"' +
      String(v)
        .replace(/^(\s*[+\-=@])/, "'$1")
        .replaceAll('"', '""') +
      '"';
    // A listener is enabled only inside the studio's own srcdoc preview.
    if (window.FORMA_LOCAL_FRAME === true && window.parent !== window) {
      window.parent.postMessage({ kind: 'forma-table', rows: [columns, ...match.map((x) => x.r)] }, '*');
      return;
    }
    const csv = [columns, ...match.map((x) => x.r)].map((r) => r.map(quote).join(',')).join('\r\n');
    const a = el('a', '');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
    a.download = '確認一覧.csv';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  list();
}
function localBuild(req = '') {
  const previous = p.builds.at(-1),
    demo = samples[p.sample],
    hasLW =
      ['works', 'both'].includes(p.target) ||
      /通知|配信|LINE\s*WORKS|メール|差し戻し/i.test([p.brief, p.spec?.headline, p.spec?.sections?.[7]].join(' '));
  let fields = columns().slice(0, demo && p.sample === 0 && p.files.length === 1 && p.files[0].example ? 8 : 6);
  if (!fields.length) {
    let words = (p.spec?.sections?.[9] || '').split(/[。、,・／｜\s]/).filter((x) => x.length >= 2 && x.length <= 9);
    if (words.length >= 2) fields = words.slice(0, 5);
  }
  if (fields.length < 2) fields = demo?.cols || ['項目', '担当', '期限', 'ステータス'];
  if (!fields.some((c) => /ステータス|状態|対応状況/.test(c))) fields = [...fields, 'ステータス'];
  if (req && previous && !previous.model)
    throw Error('AIが作った版の修正にはClaudeが必要です。');
  let model =
    req && previous?.model
      ? structuredClone(previous.model)
      : {
          title: p.title,
          columns: fields,
          rows:
            demo?.rows && demo.cols.join() == fields.join()
              ? structuredClone(demo.rows)
              : [1, 2, 3].map((j) =>
                  fields.map((c, i) =>
                    /ステータス|状態|対応状況/.test(c)
                      ? j === 2
                        ? '完了'
                        : '未対応'
                      : /期限|日付/.test(c)
                        ? '今週'
                        : /担当/.test(c)
                          ? '担当' + j
                          : /額/.test(c)
                            ? '1,000'
                            : i === 0
                              ? cut(p.title, 9) + ' ' + j
                              : cut(c, 8) + ' ' + j,
                  ),
                ),
          accent: '#204ce5',
          notify: hasLW,
          initial: hasLW ? 'pending' : 'all',
        };
  let edits = [];
  if (req) {
    if (/管理画面|管理機能/.test(req)) {
      model.admin = true;
      edits.push(
        model.columns.some((c) => /担当|申請者/.test(c))
          ? '管理画面を追加。件数確認と一括変更・取り消しができます。'
          : '管理画面に全件数・未対応件数を追加。',
      );
    }
    let color = [
      ['青', '#244fee'],
      ['赤', '#bc4335'],
      ['黒', '#232629'],
      ['緑', '#007c64'],
      ['紫', '#7542ad'],
      ['オレンジ', '#bc511c'],
      ['ピンク', '#ba3976'],
      ['紺', '#173768'],
    ].find(([n]) => req.includes(n));
    if (color) {
      model.accent = color[1];
      edits.push(color[0] + 'をアクセント色に変更');
    }
    if (/未対応だけ|未対応のみ|未対応を先/.test(req)) {
      model.initial = 'pending';
      edits.push('初期表示を未対応に変更');
    }
    if (/全件|すべて表示/.test(req)) {
      model.initial = 'all';
      edits.push('初期表示を全件に変更');
    }
    if (/通知|文面/.test(req)) {
      model.notify = !/不要|削除|消し/.test(req);
      edits.push('通知文機能を' + (model.notify ? '追加' : '非表示'));
    }
    const name =
      req.match(/[「『"“](.{1,25}?)[」』"”]/)?.[1] ||
      req.match(/^([^\s、。]{1,10}?)(?:の列|列|欄|の項目|を追加)/)?.[1];
    if (!/管理画面|管理機能/.test(req) && name && /題名|タイトル|アプリ名/.test(req)) {
      model.title = name;
      edits.push('タイトルを変更');
    } else if (
      !/管理画面|管理機能/.test(req) &&
      name &&
      /追加|増や/.test(req) &&
      !model.columns.includes(name)
    ) {
      model.columns.splice(1, 0, name);
      model.rows.forEach((r) => r.splice(1, 0, ''));
      edits.push('「' + name + '」列を追加');
    } else if (
      name &&
      /削除|消し|外し/.test(req) &&
      model.columns.includes(name) &&
      !/ステータス|状態|対応状況/.test(name) &&
      model.columns.length > 2
    ) {
      let i = model.columns.indexOf(name);
      model.columns.splice(i, 1);
      model.rows.forEach((r) => r.splice(i, 1));
      edits.push('「' + name + '」列を削除');
    }
    if (!edits.length)
      throw Error('この修正にはClaudeが必要です。');
  }
  const json = JSON.stringify(model).replaceAll('<', '\\u003c');
  let html = `<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(model.title)}</title><style>
 *{box-sizing:border-box}body{font:14px/1.55 "Hiragino Sans",Meiryo,sans-serif;margin:0;color:#173045;background:#f5f7fc}
 #trial{padding:clamp(14px,4vw,50px);max-width:1200px;margin:auto}h1{font-size:clamp(20px,4.5vw,34px);margin:12px 0 22px;overflow-wrap:anywhere}small{color:#567083}
 .bar{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0;align-items:center}button,select,input,textarea{border:1px solid #d1dceb;background:white;padding:9px 11px;border-radius:8px;color:inherit;font:inherit;min-width:0}button{cursor:pointer;font-weight:600}button:hover{filter:brightness(.95)}.primary{color:white;background:var(--accent);border-color:transparent}
 #q{flex:1;min-width:120px}section{overflow:auto;background:white;border:1px solid #dbe4ef;border-radius:13px}table{border-collapse:collapse;width:100%;font-size:13px}th,td{white-space:nowrap;max-width:320px;text-overflow:ellipsis;overflow:hidden;text-align:left;padding:13px 11px;border-bottom:1px solid #edf0f6}th{background:#eef3fa;color:#435872}td button{padding:5px 8px;font-size:12px}.done,.pending{border:0;font-weight:bold}.done{background:#e6f6ef;color:#166744}.pending{background:#fff0da;color:#99560c}#count{margin-right:auto}#none{padding:22px}textarea{width:100%;margin:9px 0}dialog{border:0;border-radius:14px;max-width:min(460px,95vw);padding:22px}dialog::backdrop{background:#101f4280}label{display:block;margin-bottom:9px;font-size:13px}label input{display:block;width:100%}#delete{color:#b1362a}#letter{padding:14px}
 details{border:1px solid #d1dceb;background:white;border-radius:11px;padding:12px 15px;margin:0 0 18px}summary{font-weight:bold;color:var(--accent);cursor:pointer}p{font-size:13px}.bar input{flex:1;min-width:105px}button:disabled{opacity:.54}
 @media(max-width:448px){
  table,tbody,tr,td{display:block}thead{display:none}table{width:100%}
  tr{padding:12px 14px;display:grid;grid-template-columns:1fr 1fr;gap:9px 12px;align-items:start}tr+tr{border-top:1px solid #d9e1ec}
  td{display:flex;align-items:flex-start;flex-direction:column;gap:2px;min-width:0;border:0;padding:0;white-space:normal;overflow-wrap:anywhere;font-size:13px}
  td:before{content:attr(data-label);font-size:10.5px;color:#586b82}
  td:first-child{grid-row:1;grid-column:1/-1;font-size:15px;font-weight:650}
  td:last-child{grid-column:2;grid-row:1;justify-self:end}td:last-child:before{display:none}td:first-child{padding-right:60px}
  td button{padding:6px 10px}#trial{padding:13px}#q{min-width:94px}
  .bar{gap:6px}.bar button,.bar select{padding:9px 8px;font-size:13px}
  dialog{max-width:94vw;width:94vw;padding:18px}label input{font-size:16px}
 }
 </style></head><body><div id="trial"><small>試作品　／　架空データ・外部送信なし</small><h1></h1><p style="color:#536480;margin:-9px 0 20px">例えば、「未対応」を選んで「CSV出力」を押すと、対応が必要な行だけを保存できます。</p><details id="admin" hidden><summary>管理画面</summary><p id="stats"></p><small>表示中の行が対象です。試作のため権限認証はありません。</small><form id="bulk"><div class="bar"><input id="assign" aria-label="新しい担当者" required maxlength="64" placeholder="新しい担当者"><button type="button" id="update" class="primary"></button></div><small id="result" role="status"></small> <button type="button" id="undo" hidden>一括変更を取り消す</button></form></details><div class="bar"><input id="q" aria-label="検索" placeholder="キーワードで検索"><select aria-label="状態"><option value="all">全件</option><option value="pending">未対応</option><option value="done">完了</option></select><button id="new" class="primary">＋ 追加</button></div>
 <section><table><thead></thead><tbody></tbody></table><div hidden id="none">条件に合うデータがありません。</div></section>
 <div class="bar"><span id="count"></span><button id="csv">CSV出力</button><button id="notify" class="primary">通知文を作る</button></div><section id="letter" hidden>通知案　／　内容を確認してコピーしてください<textarea aria-label="通知案" rows="8"></textarea></section><small>操作結果はこの画面を開いている間のみ保持します。必要なデータはCSVで保存してください。</small>
 <dialog id="editor"><form id="form"><div id="fields"></div><div class="bar"><button type="button" id="delete">削除</button><button type="button" id="cancel">キャンセル</button><button type="button" id="commit" class="primary">保存</button></div></form></dialog></div><script>(${trialApp.toString()})(${json})<\/script></body></html>`;
  return {
    html,
    model,
    engine: 'ローカル試作',
    changes:
      edits.join('、') ||
      '一覧の検索・追加・編集・完了切替・CSV出力' + (model.notify ? 'と通知案の作成' : '') + 'を試せます。',
    todos: [],
  };
}
function guarded(code) {
  const csp = `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; font-src data:; connect-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; frame-src 'none'"><meta name="referrer" content="no-referrer">`;
  return '<!DOCTYPE html>' + csp + code.replace(/<!doctype[^>]*>/i, '');
}
function sheetHTML(t, i) {
  return `<section class="board ${t.cover ? 'cover' : ''}"><div class="folio">TBM　 /　${t.cover ? '要件定義' : two(i)}</div><h2>${esc(t.title)}</h2>${t.flow?.length ? '<div class="diagram">' + t.flow.map((s, i) => '<div><small>' + two(i + 1) + '</small>' + esc(s) + '</div>').join('<em>→</em>') + '</div>' : ''}<div class="lines">${t.text
    .split('\n')
    .map((x) => '<p>' + esc(x) + '</p>')
    .join('')}</div></section>`;
}
// The slide styles live in slides.css (no inline styles on the studio page); the export embeds them.
function slideCss() {
  const el = $('#slidecss');
  try {
    return [...el.sheet.cssRules].map((r) => r.cssText).join('\n');
  } catch {
    return el?.textContent || '';
  }
}
function slideExport() {
  return (
    '<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    esc(p.title) +
    '　図解スライド</title><style>body{margin:0;background:#e7edf4;font-family:Arial,"Hiragino Sans",sans-serif}article{container-type:inline-size;max-width:1280px;margin:1em auto}' +
    slideCss() +
    '@page{size: 13.333in 7.5in;margin:0}@media print{article{margin:0;break-after:page;print-color-adjust:exact;-webkit-print-color-adjust:exact}}</style></head><body>' +
    pages()
      .map((t, i) => '<article>' + sheetHTML(t, i) + '</article>')
      .join('') +
    '</body></html>'
  );
}
function docHTML() {
  const s = p.spec;
  if (!s?.sections) return '';
  return `<article class="paper"><div class="kicker">TBM　 /　要件定義書</div><h2>${esc(p.title)}</h2><p>${esc(s.headline)}</p>${CHAPTERS.map((c, i) => `<h3>${two(i + 1)}　${c}</h3><p>${esc(s.sections[i]).replaceAll('\n', '<br>')}</p>`).join('')}${oldLog()}</article>`;
}
// Projects made before the hearing tool kept their chat in p.messages (stage <= 2).
function oldLog() {
  const list = p.messages.filter((m) => m.stage <= 2);
  if (!list.length) return '';
  const who = { ai: '聞き手', peer: '会議の参加者', user: '回答', note: 'メモ' };
  return (
    '<h3>付録　会話の記録</h3>' +
    list.map((m) => '<p><b>' + esc(who[m.role] || '回答') + '</b>　' + esc(m.text) + '</p>').join('')
  );
}
// 会話ログ (CSV) of projects whose chat lives in p.messages. The hearing keeps its own log in a Google sheet.
function logCsv() {
  const who = (m) =>
    ({ ai: '聞き手（AI）', peer: '参加者', note: 'メモ' })[m.role] || (m.method === 'Meet' ? '主催者' : '回答');
  const at = (ms) => new Date(ms || 0).toLocaleString('sv-SE', { timeZone: 'Asia/Tokyo' });
  const rows = [
    ['No', '日時（日本時間）', '話者', '発言', '入力方法'],
    ...p.messages.map((m, i) => [i + 1, at(m.time), who(m), m.text, m.method]),
  ];
  return '\ufeff' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
}
