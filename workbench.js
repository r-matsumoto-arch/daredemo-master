'use strict';
// Left side of stages 04–06: the chat in which a system is made and changed, and the request to the AI team.
// ---------------------------------------------------------------- 04 チャット

// What is going on, in the chat itself. The right side can be used meanwhile.
const WORK_TEXT = {
  chat: () => '考えています',
  kit: () => 'システムを作成しています',
  rework: () => '直しています',
  deploy: () => {
    const parts = plan()?.target === 'pages' ? '画面・スプレッドシート・GAS' : 'スプレッドシートとGAS';
    return p.system?.v ? parts + 'を更新しています' : parts + 'を作成しています';
  },
};
function workNote() {
  const min = Math.floor((Date.now() - working.at) / 60000);
  const past = min ? `（${min}分経過）` : '';
  if (working.kind === 'kit') return `5〜12分ほどかかります${past}\n画面を閉じても続きます`;
  if (working.kind === 'rework') return `数分かかります${past}\n画面を閉じても続きます`;
  return working.kind === 'deploy' ? '1分ほどかかります' : '';
}
const aiName = () => `<div class="by">${mark()}ダレデモマスター</div>`;
function workBubble() {
  const { kind, stop } = working;
  return `<div class="msg working-now">${aiName()}<div class="bubble wait" role="status"><b>${stop.asked ? '停止しています' : WORK_TEXT[kind]()}</b><span id="workNote">${esc(workNote())}</span><span class="progress"></span>${kind === 'deploy' ? '' : button('stopWork', '停止', 'square', 'outline', stop.asked ? 'disabled' : '')}</div></div>`;
}
// What did not finish, with the one button that goes on from there.
function troubleBubble({ text, action, label }) {
  return `<div class="msg">${aiName()}<div class="bubble trouble" role="alert"><p>${esc(text)}</p>${action ? button(action, label, '', 'outline') : ''}</div></div>`;
}
// Text of one message. Those saved before 2026-12-22 start with a version number (v1　…), which the screen no longer shows.
const plainText = (s) => String(s || '').replace(/^v\d+　/, '');
const madeByAI = (m) => m.role !== 'user' && (m.v || m.method === '開発');
// The things that were made, as links: each opens on the right.
function madeLinks() {
  const link = (action, label, icon) => `<button type="button" class="madeLink" data-action="${action}">${ic(icon, 18)}<span>${label}</span></button>`;
  const out = [];
  if (real()) {
    if (p.system?.webUrl) out.push(link('show:app', '画面', 'app-window'));
    if (p.system?.sheetUrl) out.push(link('show:sheet', 'スプレッドシート', 'table-2'));
  } else out.push(link('show:app', '画面のイメージ', 'app-window'));
  (plan()?.files || []).forEach((f, i) => out.push(link('openCode:' + i, esc(f.name), 'code-xml')));
  return `<div class="madeLinks">${out.join('')}</div>`;
}
// The report on the newest version: what was made.
function reportHTML(m) {
  return `<div class="msg report" id="report">${aiName()}<div class="bubble">${m ? proseHTML(plainText(m.text)) : ''}${madeLinks()}</div>
 ${p.system?.note && deployed() ? `<p class="note">${esc(p.system.note)}</p>` : ''}</div>`;
}
// The steps until the system is in use. They come before the talk, the first one that is not done open; checked, the
// next one opens. The place to write stays below them all the time. stepOpen: the step the reader opened (null: the first not done).
// stepsShown: what the reader chose with the bar (null: open until every step is done).
let stepOpen = null,
  stepsShown = null;
const stepsOpen = () => stepsShown ?? stepNow() >= 0;
const hasSteps = () => !!plan()?.steps?.length && !(real() && !p.system?.v);
const stepNow = () => (plan()?.steps || []).findIndex((_, i) => !p.done[i]);
function stepButton(file) {
  if (file === 'sheet') return p.system?.sheetUrl ? button('show:sheet', 'スプレッドシートを開く', 'table-2', 'outline') : '';
  if (file === 'app') return p.system?.webUrl ? button('show:app', '画面を開く', 'app-window', 'outline') : '';
  const i = plan().files.findIndex((f) => f.name === file);
  return i < 0 ? '' : button('openCode:' + i, esc(file) + 'を開く', 'code-xml', 'outline');
}
// Google's permission: systems made before 2026-12-30 have it in the AI's words, which are not what Google shows.
const stepText = (s, i) => (!i && config.allow && p.system?.webUrl && /許可/.test(s.title) ? { ...s, ...config.allow, title: s.title } : s);
// One operation per line, numbered. Older steps are running text: one sentence per line.
function actsHTML(text) {
  const lines = String(text || '').split('\n').map((x) => x.replace(/^\s*(?:[①-⑳]|\d{1,2}[.．)）](?!\d)|[・•])?\s*/, '').trim()).filter(Boolean);
  const list = lines.length > 1 ? lines : sentences(lines[0] || ''),
    tag = lines.length > 1 ? 'ol' : 'ul';
  return `<${tag} class="acts">${list.map((x) => `<li><span>${esc(x)}</span></li>`).join('')}</${tag}>`;
}
function stepsHTML() {
  const steps = plan().steps.map(stepText),
    now = stepNow(),
    done = steps.filter((_, i) => p.done[i]).length,
    open = stepOpen ?? now;
  return `<button type="button" class="guideBar" data-action="foldSteps" aria-controls="steps"><b>${real() ? '<span class="wide">使い始める</span>手順' : isGcp() ? '依頼までの手順' : '作業手順'}</b><span class="guideCount">${now < 0 ? ic('check', 16) + '確認済み' : `${now + 1} / ${steps.length}`}</span>${ic('chevron-down', 18)}<progress value="${done}" max="${steps.length}" aria-hidden="true"></progress></button>
 <div class="guideFold"><div class="guideBody" id="steps">${workLinks()}${steps
   .map(
     (s, i) => `<article class="guideStep ${p.done[i] ? 'ok' : i === now ? 'next' : ''}">
  <details name="step" data-step="${i}" ${i === open ? 'open' : ''}><summary><span class="stepCircle">${p.done[i] ? ic('check', 16) : two(i + 1)}</span><b>${esc(s.title)}</b>${ic('chevron-right', 15)}</summary>
  <div class="stepBody">${s.why ? `<p class="why">${esc(s.why)}</p>` : ''}${actsHTML(s.action)}<div class="stepTools">${stepButton(s.file)}${button('askStep:' + i, 'チャットで聞く', 'message-circle', 'text')}</div>
  <div class="stepCheck"><b>こうなれば成功です</b>${proseHTML(s.check)}</div>
  <label class="doneLine"><input type="checkbox" data-done="${i}" ${p.done[i] ? 'checked' : ''}>確認済み</label></div></details></article>`,
   )
   .join('')}${now < 0 ? readyHTML() : ''}</div></div>`;
}
function drawSteps() {
  const box = $('#guide');
  if (!box) return;
  box.hidden = !hasSteps();
  const html = box.hidden ? '' : stepsHTML();
  if (box.drawn === html) return;
  const first = !box.drawn;
  box.drawn = html;
  box.innerHTML = html;
  if (box.hidden) return;
  markSteps(box);
  if (first && stepsOpen()) toStep();
}
// The steps and the talk scroll together, under the bar. This brings the step one is at right below it.
function toStep(behavior = 'auto') {
  const log = $('#log'),
    at = $('.guideStep.next', log) || $('.inUse', log);
  if (at) log.scrollTo({ top: log.scrollTop + at.getBoundingClientRect().top - log.getBoundingClientRect().top - $('.guideBar', log).offsetHeight, behavior });
}
function markSteps(box) {
  const open = stepsOpen();
  box.classList.toggle('open', open);
  $('.guideBar', box).setAttribute('aria-expanded', open);
  $('#steps').inert = !open;
}
// Opens or folds the steps. From further down in the talk, the bar leads back to them instead.
function foldSteps(show) {
  const box = $('#guide');
  if (!box || box.hidden) return;
  const open = stepsOpen(),
    away = open && $('.guideFold', box).getBoundingClientRect().bottom < $('#log').getBoundingClientRect().top + 130;
  if (show === undefined && away) return toStep('smooth');
  stepsShown = show ?? !open;
  markSteps(box);
  if (stepsShown) toStep(open ? 'smooth' : 'auto');
}
// Every step is done. A system of one's own goes into use as it is; one for GCP is handed to the AI team.
function readyHTML() {
  return isGcp()
    ? `<div class="inUse"><p class="callout">AIチームに公開を頼めます</p>${delivered() ? '' : button('survey', 'AIチームに依頼' + ic('arrow-right', 18), '', 'primary go')}</div>`
    : `<div class="inUse"><p class="callout">実際の業務で使ってみましょう</p><p>直したいことは、<wbr>いつでもこのチャットに書けます。</p></div>`;
}
const isGcp = () => plan()?.target === 'gcp';
// Places outside that a step may need.
function workLinks() {
  const { target, bot, files, auto } = plan();
  const list = [
    ...(!auto && files.some((f) => f.name.endsWith('.gs'))
      ? [
          ['スプレッドシート', 'https://docs.google.com/spreadsheets/'],
          ['Apps Script', 'https://script.google.com/home'],
        ]
      : []),
    ...(!auto && target === 'pages' ? [['GitHub', 'https://github.com/']] : []),
    ...(bot || ['works', 'both'].includes(target) ? [['LINE WORKS Developers', 'https://developers.worksmobile.com/jp/']] : []),
  ];
  return list.length
    ? `<div class="guideLinks">${list.map(([title, url]) => `<a href="${url}" rel="noreferrer" target="_blank">${title} ${ic('external-link', 13)}</a>`).join('')}</div>`
    : '';
}
// What the chat ends with: work in progress, something that did not finish, or the next thing that can be done.
function chatEnd() {
  if (working) return workBubble();
  if (trouble) return troubleBubble(trouble);
  if (inFlow === p) return ''; // between two parts of the same work, while it is being saved
  if (p.pendingRequest) return troubleBubble({ text: '修正が終わっていません。', action: 'retry', label: 'もう一度' });
  if (real() && !deployed()) return troubleBubble({ text: 'スプレッドシートとGASは、まだ作成していません。', action: 'retry', label: '作成する' });
  if (!real() && !isGcp()) return troubleBubble({ text: '以前の形のものです。作り直すと、スプレッドシートとGASが自動でできます。', action: 'renew', label: '作り直す' });
  return '';
}
function chatHTML() {
  const list = p.messages.filter((m) => m.stage === MAIN_STEPS);
  const last = list.findLastIndex(madeByAI);
  const bubble = (m) =>
    m.file
      ? `<div class="msg user file"><div class="bubble">${pictures[m.file] ? `<img alt="" src="${pictures[m.file]}">` : ic('file-text', 18)}<span>${esc(m.file)}</span></div></div>`
      : m.role === 'user'
      ? `<div class="msg user"><div class="bubble">${esc(plainText(m.text))}</div></div>`
      : `<div class="msg">${aiName()}<div class="bubble">${proseHTML(plainText(m.text))}</div></div>`;
  return (last < 0 && p.builds.length ? reportHTML(null) : '') + list.map((m, i) => (i === last && p.builds.length ? reportHTML(m) : bubble(m))).join('') + chatEnd();
}
// Materials that go out with the next message, above the box until then: {name, wait, picture}. Each is read as soon as
// it is put here and joins the project's list, so every later change reads it too.
let along = [];
// Pictures that were attached, by name. They are shown while the project is open; what is kept is the name.
let pictures = {};
const chatHere = () => !page && !$('#main').hidden && viewedStage() === MAIN_STEPS && !!$('#chat');
function clearAlong() {
  Object.values(pictures).forEach((x) => URL.revokeObjectURL(x));
  along = [];
  pictures = {};
}
function alongHTML() {
  return along
    .map(
      (x, i) =>
        `<li>${x.picture ? `<img alt="" src="${x.picture}">` : ic('file-text', 18)}<span>${esc(x.name)}</span>${x.wait ? '<small>読み込んでいます</small>' : tool('unsend:' + i, 'x', '添付をやめる')}</li>`,
    )
    .join('');
}
function drawAlong() {
  const box = $('#along');
  if (!box) return;
  box.innerHTML = alongHTML();
  box.hidden = !along.length;
}
function dropAlong(name) {
  along = along.filter((x) => x.wait || x.name !== name);
  drawAlong();
}
// items: File objects or Google Drive addresses. One that cannot be read says why; the others stay.
async function attachAlong(items) {
  const project = p,
    list = Array.from(items);
  if (!list.length) return;
  const rows = list.map((x) => ({
    name: typeof x === 'string' ? 'Google ドライブの資料' : x.name,
    wait: true,
    picture: /^image\//.test(x.type || '') ? URL.createObjectURL(x) : '',
  }));
  const bad = [];
  along.push(...rows);
  drawAlong();
  $('#chat')?.focus();
  try {
    await addMaterials(list, (i, r) => {
      const row = rows[i];
      if (r.error) {
        bad.push('「' + row.name + '」を添付できませんでした。' + r.error);
        along = along.filter((x) => x !== row);
      } else {
        row.wait = false;
        row.name = r.file.name;
        if (row.picture) pictures[row.name] = row.picture;
      }
      if (p === project) drawAlong();
    });
  } catch (e) {
    bad.push('添付した資料を保存できませんでした。' + e.message);
  }
  if (bad.length && p === project) notify(bad.join('\n'), true);
}
async function unsend(i) {
  const x = along[i];
  if (!x || x.wait) return;
  dropAlong(x.name);
  const at = p.files.findLastIndex((f) => f.name === x.name);
  if (at < 0) return;
  p.files.splice(at, 1);
  await save(true);
}
// Draws the chat again and keeps the place. to: 'end' (something was said), 'report' (a new version is there).
function drawChat(to = '') {
  const box = $('#log');
  if (!box) return;
  const near = box.scrollHeight - box.scrollTop - box.clientHeight < 110;
  const top = box.scrollTop;
  $('#said').innerHTML = p.builds.length ? chatHTML() : chatEnd();
  const send = $('.editor .send');
  if (send) send.disabled = !!working;
  box.scrollTop = to === 'end' || (!to && near && working) ? box.scrollHeight : top;
  if (to === 'report' && $('#report')) box.scrollTop += $('#report').getBoundingClientRect().top - box.getBoundingClientRect().top - ($('.guideBar')?.offsetHeight || 0);
  drawSteps();
}
document.addEventListener(
  'toggle',
  (e) => {
    const i = e.target.dataset?.step;
    if (i == null || !e.target.isConnected) return;
    if (e.target.open) stepOpen = +i;
    else if (stepOpen === +i || (stepOpen === null && +i === stepNow())) stepOpen = -1;
  },
  true,
);
// 04 with nothing made yet: what to make, and the button.
function buildStart() {
  if (working) return `<div class="chatlog" id="log"><div id="said" role="log"></div></div>`;
  return `<div class="scroll section buildStart"><div class="card"><p class="callout">要件がまとまりました</p><h2>${esc(p.spec?.headline || p.title)}</h2>
 ${targetChoice()}${trouble ? `<p role="alert">${esc(trouble.text)}</p>` : ''}<div class="introGo">${go('build', trouble ? 'もう一度作成' : 'システムを作成')}</div></div></div>
 <div class="actions lower">${button('hearing', 'ヒアリングに戻る', 'arrow-left')}</div>`;
}
function chatPanel() {
  return `${hearingNewer() && !working ? '<div class="note"><span>ヒアリングが更新されました</span>' + button('rebuildAsk', '作り直す', 'refresh-cw', 'outline') + '</div>' : ''}
 <div class="chatlog" id="log"><section class="guide" id="guide" aria-label="手順" hidden></section><div id="said" role="log"></div></div>
 <div class="lower">${readyForAI() ? '' : '<div class="modelRow">' + button('enableClaude', 'Claudeを設定', 'settings-2', 'outline') + '</div>'}
 ${compose('直したいことや質問（例　今日が期限の案件を赤く）')}</div>`;
}

// ---------------------------------------------------------------- 05・06 仕上げの依頼（任意）

function requestPanel() {
  if (delivered()) return receiptPanel();
  return `<div class="scroll section prereq"><div class="hero"><h2 class="stagetitle">${stepIcon(4)}05　${STEPS[4]}<small class="optional">任意</small></h2></div>
 <div class="card start">${ticket.status === 'withdrawn' ? '<p>依頼を取り戻しました。</p>' : ''}${isGcp() ? '<p class="lead">全社への公開は、<wbr>AIチームが進めます。</p>' : ''}
 <ul class="canAsk">${OPTION_SHORT.slice(0, -1)
   .map((s, i) => `<li>${ic(OPTION_ICONS[i], 26)}<span>${esc(s)}</span></li>`)
   .join('')}</ul>
 <div class="introGo">${button('survey', 'AIチームに依頼' + ic('arrow-right', 18), '', 'primary go')}</div></div></div>${backToChat()}`;
}
const backToChat = () => `<div class="actions lower">${button('stage:4', `04 ${STEPS[3]}に戻る`, 'arrow-left')}</div>`;
function receiptPanel() {
  return `<div class="scroll section prereq"><div class="hero"><h2 class="stagetitle">${stepIcon(5)}06　${STEPS[5]}</h2></div>
 ${receiptBlock()}<p class="after">1週間以内に、AIチームから連絡します。<br>待つ間も、チャットで直しながら使えます。</p></div>${backToChat()}`;
}
function receiptBlock() {
  const ok = ticket.status === 'sent';
  return `<div class="ticketInfo"><strong>${ic(ok ? 'circle-check' : 'circle-alert', 26)}${ok ? '依頼済み' : '受付を確認できません'}</strong>
 <small>受付番号　${esc(ticket.receipt)}</small>
 <p>${esc(ticket.progress || '確認中')}　${esc(new Date(ticket.at).toLocaleString('ja-JP'))}</p>
 ${button('undo', '取り戻す', 'arrow-left', 'outline')}</div>`;
}
// One icon per choice, in the order of TEAM_OPTIONS.
const OPTION_ICONS = ['wand-sparkles', 'users', 'shield-check', 'cable', 'ellipsis'];
// Always opens empty: what was typed before closing, or sent in an earlier request, does not come back.
function askTeam() {
  pop(
    'AIチームに依頼',
    `<div class="requestForm">
 <h3 class="rqLead">仕上げたいところ</h3>
 <div class="rqOptions">${TEAM_OPTIONS.map((s, i) => `<label>${ic(OPTION_ICONS[i] || 'ellipsis', 24)}<input type="checkbox" value="${i}"><span>${esc(s)}</span></label>`).join('')}</div>
 <label class="field">ご希望<textarea id="wishes" rows="1" maxlength="3000" placeholder="例　営業部の5人で共有し、他人の案件は編集不可"></textarea></label>
 ${p.files.length ? `<p class="rqFiles">${ic('paperclip', 18)}添付した資料　${p.files.length}件も一緒に送ります</p>` : ''}<p id="surveyError" role="alert"></p><div class="actions">${button('close', '戻る', 'arrow-left')}${button('submitRequest', '送信', 'arrow-up', 'primary')}</div></div>`,
    'survey',
  );
}
function offlineNotes(source, label) {
  const src = esc(guarded(source));
  const artifact = label === '画面のイメージ' ? '画面のイメージ' : 'スライド';
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none';frame-src 'self' data: blob:;script-src 'unsafe-inline';style-src 'unsafe-inline';font-src data:;img-src data: blob:;base-uri 'none';form-action 'none'">
 <title>${esc(p.title)}　${artifact}｜ダレデモマスター</title>
 <style>
 *{box-sizing:border-box}body{margin:0;color:#000;font:14px/1.75 system-ui,'Noto Sans CJK JP',sans-serif;display:flex;flex-direction:column;height:100vh;height:100dvh;word-break:auto-phrase}header{background:#fff;border-bottom:1px solid #ccc;display:flex;gap:16px;align-items:center;height:60px;padding:0 24px;flex:none;min-width:0}
 .brand{display:flex;gap:8px;align-items:center;font:700 20px/1.3 'Segoe UI',Arial,sans-serif;white-space:nowrap;flex:none}.brand strong{font:800 18px/1.4 "Yu Gothic UI",Meiryo,"Noto Sans CJK JP",sans-serif;color:#0055ad}
 h1{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin:0;font-size:15px;font-weight:600;border-left:1px solid #ccc;padding:0 0 0 16px}
 .rev{font-size:13px;white-space:nowrap;color:#626264}.mode{margin-left:auto;color:#626264;display:flex;gap:8px;align-items:center;font-size:13px;white-space:nowrap}
 iframe{border:0;display:block;flex:1 1 auto;width:100%;min-height:0;background:#fff}
 button,textarea{font:inherit}button{background:#fff;color:#000;border:1px solid #666;border-radius:4px;padding:8px 16px;min-height:44px;cursor:pointer;font-weight:600;display:inline-flex;gap:8px;align-items:center;justify-content:center;white-space:nowrap;transition:border-color .16s,color .16s,background-color .16s}
 button:hover{border-color:#0055ad;color:#0055ad}button:focus-visible,textarea:focus-visible{outline:2px solid #008bf2;outline-offset:2px}#openNote{font-size:14px;flex:none}
 dialog{width:min(480px,calc(100% - 24px));max-width:none;max-height:calc(100dvh - 32px);border:0;border-radius:4px;padding:24px;color:#000}dialog::backdrop{background:rgb(0 0 0/50%)}
 h2{font-size:18px;margin:0}p{margin:12px 0;font-size:14px;line-height:1.75}
 .actions{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap}textarea{border-radius:4px;padding:12px;width:100%;min-height:132px;max-height:50vh;resize:none;field-sizing:content;color:inherit;font-size:16px;line-height:1.75;border:1px solid #666}
 #dl{background:#0055ad;color:#fff;border-color:#0055ad}#dl:hover{background:#00234b;border-color:#00234b;color:#fff}#msg{color:#0055ad;min-height:24px;margin:4px 0 8px}#hide{font-size:22px;width:44px;height:44px;border:0;line-height:1}
 @media(prefers-reduced-motion:reduce){button{transition:none}}
 @media(max-width:720px){header{height:56px;padding:0 12px;gap:8px}h1{font-size:13px;padding-left:8px}.brand{font-size:17px;gap:4px}.brand svg{width:24px}.rev{display:none}.mode{display:none}#openNote{margin-left:auto;font-size:13px;padding:0 12px}textarea{font-size:16px}}
 @media(max-width:490px){header{height:auto;min-height:56px;flex-wrap:wrap;padding:8px 12px}header h1{order:3;flex-basis:100%;border:none;padding:0;font-size:13px}}@media print{header,dialog{display:none}iframe,body{height:auto;overflow:visible}}
 </style></head><body>
 <header><div class="brand"><svg width="29" height="29" viewBox="0 0 40 40" aria-hidden="true"><path fill="#00234b" d="M2 28 20 19 38 28 20 37Z"/><g stroke="#fff" stroke-width="1.8"><path fill="#0055ad" d="M1 20 20 10 39 20 20 30Z"/><path fill="#008bf2" d="M1 11 20 1 39 11 20 21Z"/></g></svg><strong>ダレデモマスター</strong></div>
 <h1 title="${esc(p.title)}">${esc(p.title)}</h1><span class="rev">${artifact}</span>
 <span class="mode"><svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" fill="none"><path d="M12 2Q15 5 20 6V12Q20 18 12 22 4 18 4 12V6Q9 5 12 2ZM8 12L11 15 16 9"/></svg>外部送信なし</span>
 <button id="openNote" aria-haspopup="dialog"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="M14 5H5Q3 5 3 7V19Q3 21 5 21H17Q19 21 19 19V11M17 4L9 12 8 16 12 15 21 6Q22 5 20 3 19 2 17 4ZM16 5L19 8"/></svg>改善点を伝える</button></header>
 <iframe title="${artifact}" referrerpolicy="no-referrer" sandbox="allow-scripts allow-forms allow-downloads" srcdoc="${src}"></iframe>
 <dialog id="feedback" aria-labelledby="noteTitle">
 <div class="actions"><h2 id="noteTitle"><label for="note">改善点を伝える</label></h2><button id="hide" aria-label="閉じる">×</button></div>
 <p>変えたいところと、希望する動きを記入してください。</p>
 <textarea id="note" autofocus maxlength="8000" rows="5" placeholder="${artifact==='画面のイメージ'?'例えば、今日が期限の案件を赤く表示してほしい。':'例えば、3枚目の見出しを短くしてほしい。'}"></textarea>
 <p>保存したファイルを作成者に渡すか、ダレデモマスターのチャットに貼り付けます。ここから自動送信はしません。</p>
 <p id="msg" role="status"></p><div class="actions"><button id="copy">コピー</button><button id="dl">改善点を保存</button></div>
 </dialog>
 <script>
 const byId=id=>document.getElementById(id), t=byId('note'), m=byId('msg'), dialog=byId('feedback');
 byId('openNote').onclick=()=>{m.textContent='';dialog.showModal();t.focus()};
 byId('hide').onclick=()=>dialog.close();dialog.onclose=()=>byId('openNote').focus();
 const info=()=>{if(!t.value.trim()){m.textContent='改善点を記入してください。';t.focus();return ''}return '【${artifact}】'+t.value.trim()};
 t.oninput=()=>m.textContent='';
 byId('copy').onclick=async()=>{const value=info();if(!value)return;
 try{await navigator.clipboard.writeText(value);m.textContent='コピーしました'}catch(e){t.select();m.textContent='選択した内容をコピーしてください'}};
 byId('dl').onclick=()=>{const value=info();if(!value)return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([value],{type:'text/plain;charset=utf-8'}));a.download='ダレデモマスター_改善点.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),3000);m.textContent='改善点のファイルを作成しました'};<\/script></body></html>`;
}

// The picture of the screen (only where there is one) and the slides, made here (slides.css lives on this page).
// Sent with export plan and team.submit for the ZIP.
function bundleFields() {
  const { html } = p.builds.at(-1);
  return {
    id: p.id,
    ...(html ? { app: offlineNotes(html, '画面のイメージ') } : {}),
    slides: offlineNotes(slideExport(), 'スライド'),
  };
}
