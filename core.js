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
// A full stop ends a sentence, but not inside brackets.
function sentences(line) {
  const out = [''];
  let depth = 0;
  const chars = Array.from(line);
  chars.forEach((c, i) => {
    out[out.length - 1] += c;
    if ('「『（('.includes(c)) depth++;
    else if ('」』）)'.includes(c)) depth = Math.max(0, depth - 1);
    else if ('。！？'.includes(c) && !depth && i < chars.length - 1 && !'。！？'.includes(chars[i + 1])) out.push('');
  });
  return out.map((x) => x.trim()).filter(Boolean);
}
// Text written by the AI: one sentence per line. Points that start with ①, 1. or ・ become a list, with
// the words before "：" in bold. Everything is escaped here.
function proseHTML(text) {
  const POINT = /^([①-⑳]|\d{1,2}[.．)）](?!\d)|[・•]|[-*](?=\s))\s*/;
  const para = (line) =>
    sentences(line)
      .map((x) => '<p>' + esc(x) + '</p>')
      .join('');
  let html = '',
    open = false;
  for (const raw of String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/([。！？])\s*(?=[①-⑳])/g, '$1\n')
    .split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const m = line.match(POINT);
    if (!!m !== open) {
      html += open ? '</ul>' : '<ul class="points">';
      open = !open;
    }
    if (!m) {
      html += para(line);
      continue;
    }
    const rest = line.slice(m[0].length);
    const name = rest.match(/^([^：:。、]{1,24})[：:](?!\/\/)\s*(.+)$/);
    html += `<li><span class="n">${esc(/[-*•]/.test(m[1]) ? '・' : m[1])}</span><div>${name ? '<b>' + esc(name[1]) + '</b>' + para(name[2]) : para(rest)}</div></li>`;
  }
  return html + (open ? '</ul>' : '');
}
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
const checkList = [
  '利用者・管理者の範囲と権限を確認した',
  'APIキーや個人情報が画面とコードに含まれていない',
  '必要な管理画面と外部連携の対応範囲を確認した',
  '通常時と例外時の動作を確認した',
  '事業部が受け入れ条件と未対応項目を確認した',
];
// Session: filled by the one init call at start-up (ui.js boot).
let config = { authenticated: false, email: '', admin: false, openai: false, claude: false, limits: {} };
// Fields the server keeps for itself; never sent back on save.
const SERVER_FIELDS = ['hearing', 'system', 'request', 'folderId', 'folderUrl', 'owner', 'createdAt'];
const TEAM_OPTIONS = [
  'AIチームに細かいデザイン要件を伝えて、もっといい感じにしてほしい',
  '自分以外のメンバーも使えるアプリにしてほしい',
  'セキュリティを強化してほしい',
  'GoogleやLINE WORKSなど、外部サービスと連携したい',
  'その他',
];
const TEAM_STATUSES = ['未対応', '対応中', '回答済み'];
// Names in generated code such as task-list-… are not keys: a bare sk- counts only at the start of a word.
const KEYISH = /(?:(?:^|[^A-Za-z0-9]|\\[nrt])sk-|sk-(?:ant|proj)-|ya29\.|AIza|github_pat_|ghp_)[\w.-]{18,}/;
const newProject = () => ({
  id: '',
  rev: 0,
  title: '新しいプロジェクト',
  step: 1,
  target: 'auto',
  bot: 'auto',
  done: [],
  brief: '',
  files: [],
  messages: [],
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
  busy = '',
  phoneView = 'chat',
  dirty = false,
  saving = Promise.resolve(),
  saveTimer,
  buildIndex = -1,
  nowStatus = '',
  uploading = false,
  projectList = [],
  savedShape = '',
  // The stage whose screen is shown when the user picks one in the header (0: the project's own stage).
  stageView = 0,
  // A screen outside the stages: 'desk' (管理画面). Empty: the stages.
  page = '',
  // Page images of the hearing's Google slides, by project + slides URL. In memory only, for about 25 minutes.
  decks = {};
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
// A hearing that finished meanwhile also wrote the spec. Anything else means another tab changed the project.
async function reconcile(current) {
  const server = await readProject(current.id);
  const heard = (server.hearing?.updatedAt || 0) !== (current.hearing?.updatedAt || 0);
  const bare = (x) => shape({ ...x, spec: null });
  if (heard ? bare(server) !== bare(JSON.parse(savedShape || '{}')) : shape(server) !== savedShape)
    throw Error('別の画面で更新されました。履歴から開き直してください。');
  if (heard) current.spec = server.spec ?? null;
  if (p === current) adopt(server);
  else current.rev = server.rev;
}
// Each save sends the whole project (4 MB at most) and the code is the largest part: when it gets heavy, the
// oldest versions keep their screen and give up their code. The latest five keep both.
function lighten(project) {
  const bytes = (x) => new Blob([JSON.stringify(x) || '']).size;
  let total = bytes(project);
  for (const b of project.builds.slice(0, -5)) {
    if (total < 2500000) return;
    total -= bytes(b.plan);
    delete b.plan;
  }
}
const maxFiles = () => Number(config.limits?.files) || 8;
const maxBytes = () => Number(config.limits?.fileBytes) || 10485760;
const MATERIAL = /\.(?:pdf|docx|xlsx|pptx|txt|md|json|log|csv|tsv|png|jpe?g|webp|gif)$/i; // as DM_KINDS in gas/Materials.js
// One material, a File or a Google Drive address: read on the server and put in the project's list.
async function readMaterial(x) {
  const id = p.id;
  const room = () => {
    if (p.files.length >= maxFiles()) throw Error('登録は' + maxFiles() + '件までです。');
  };
  room();
  let r;
  if (typeof x === 'string') r = await call('materials.drive', { id, url: x });
  else {
    if (!MATERIAL.test(x.name)) throw Error('未対応の形式です。PDF・Office・画像・CSV・TXTを選んでください。');
    if (x.size > maxBytes()) throw Error('1ファイル' + Math.round(maxBytes() / 1048576) + ' MBまでです。');
    const data = await fileTo64(x);
    r = await call('materials.upload', { id, name: x.name, mime: x.type || '', data });
  }
  if (p.id !== id) throw Error('別の案件に移ったため、追加できませんでした。');
  room();
  p.files.push(r.file);
  return r.file;
}
// A picture on the clipboard (a screenshot): files named by the time. Cells copied from a sheet also carry a
// picture of themselves; with text beside it, the text is what is wanted.
function pastedFiles(e) {
  const d = e.clipboardData;
  if (!d?.files?.length || Array.from(d.types).includes('text/plain')) return [];
  const at = new Date().toTimeString().slice(0, 8).replace(/:/g, '');
  return Array.from(d.files, (f, i) =>
    /^image\.\w+$/i.test(f.name) ? new File([f], '画像_' + at + (i ? '_' + (i + 1) : '') + f.name.slice(5), { type: f.type }) : f,
  );
}
// Several materials. The first goes alone (it may make the project's folder), the rest at the same time.
// One that cannot be read does not stop the others; each(i, {file} or {error}) reports them one by one.
async function readMaterials(items, each) {
  const added = [];
  const one = async (x, i) => {
    try {
      const file = await readMaterial(x);
      added.push(file);
      each(i, { file });
    } catch (e) {
      each(i, { error: e.message });
    }
  };
  if (items.length) await one(items[0], 0);
  await Promise.all(items.slice(1).map((x, i) => one(x, i + 1)));
  return added;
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
// Another project was opened while a job was running: the waiting ends here, the job goes on at the server.
const goneAway = () => Object.assign(Error('別の案件を開きました。'), { left: true });
// The person pressed 停止.
const wasStopped = () => Object.assign(Error('停止しました。'), { stopped: true });
// Making a system costs minutes and money: a press by mistake can be taken back this long before anything is sent.
const HOLD_MS = 5000;
// The job of a project is remembered in this browser (its id only), so that the project can be closed and opened again.
const keepJob = (project, note) => putLocal('job.' + project.id, note ? JSON.stringify(note) : '');
function keptJob(project) {
  try {
    return JSON.parse(getLocal('job.' + project.id) || 'null');
  } catch {
    return null;
  }
}
// Jobs run on the server: task.work runs it now while this screen is open, the 1-minute trigger otherwise.
// tell: called at every look, to show how long it has been.
// stop: {asked, wake, until}. asked: the person wants it stopped; wake() ends the current pause; until: nothing is sent before.
async function waitJob(jobId, project, tell = () => {}, stop = {}) {
  const start = Date.now();
  let kick = null;
  const pause = (ms) => Promise.race([sleep(ms), new Promise((r) => (stop.wake = r)), ...(kick ? [kick] : [])]);
  // Asked to stop: the server drops the job, even when another project was opened meanwhile. Not reached: it goes on, and says so.
  const checkStop = async () => {
    if (!stop.asked) return;
    try {
      await call('task.stop', { job: jobId });
    } catch (e) {
      if (e.code !== 'NOTFOUND') {
        stop.asked = false;
        tell();
        return notify('停止できませんでした。もう一度お試しください。', true);
      }
    }
    keepJob(project, null);
    throw wasStopped();
  };
  const work = () => {
    kick = call('task.work', { job: jobId })
      .catch(() => {})
      .then(() => {
        kick = null;
      });
  };
  const hold = (stop.until || 0) - start;
  if (hold > 0 && !stop.asked) await pause(hold);
  await checkStop();
  work();
  for (;;) {
    tell();
    await pause(Date.now() - start < 30000 ? 3000 : 5000);
    await checkStop();
    if (p !== project) throw goneAway();
    let s;
    try {
      s = await call('task.status', { job: jobId });
    } catch (e) {
      if (e.code === 'NOTFOUND') keepJob(project, null);
      throw e;
    }
    await checkStop();
    if (p !== project) throw goneAway();
    if (s.status === 'stopped') {
      keepJob(project, null);
      throw wasStopped();
    }
    if (s.status === 'error') {
      keepJob(project, null);
      throw Error(s.error || 'エラーが発生しました。もう一度お試しください。');
    }
    if (s.status === 'done') {
      keepJob(project, null);
      return s.result;
    }
    if (Date.now() - start > 3600000) throw Error('処理時間の上限を超えました。');
    // Waiting for its turn, or for a second try: ask again instead of leaving it to the trigger.
    if (s.status === 'queued' && !kick) work();
  }
}
// kind: kit (a new system), rework (the next version), chat (an answer).
async function job(kind, extra, tell, stop = {}) {
  const project = p;
  if (kind === 'kit') stop.until = Date.now() + HOLD_MS;
  await save(true);
  if (stop.asked) throw wasStopped();
  if (p !== project) throw goneAway();
  const { job: id } = await call('task.run', { id: p.id, kind, rev: p.rev, extra });
  keepJob(project, { job: id, kind, count: project.builds.length, heard: project.hearing?.updatedAt || 0, at: Date.now() });
  if (p !== project && !stop.asked) throw goneAway();
  return waitJob(id, project, tell, stop);
}
// v: the version this message reports on.
function msg(role, text, method = '入力', at = p.step, v = 0) {
  p.messages.push({ role, text: String(text), method, time: Date.now(), stage: at, ...(v ? { v } : {}) });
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
  stageView = 0;
  page = '';
  view = tab;
  phoneView = 'chat';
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
    '　図解スライド</title><style>body{margin:0;background:#f8f8fb;font-family:Arial,"Hiragino Sans",sans-serif}article{container-type:inline-size;max-width:1280px;margin:1em auto}' +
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
