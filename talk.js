'use strict';
// Stages 02–03. The hearing page (hearing/index.html) runs inside the studio, in one frame per project.
// The frame is loaded once and then only shown or hidden: moving between the stages never loads a page,
// the header stays, and a conversation goes on while another stage is on screen.
// The frame has no connection of its own; it uses this page's (window.Studio below).
let talk = { id: '', frame: null, pane: 'chat', live: false, making: false };
// A conversation asked for by an address (?c=<id>): handed to the frame once.
let talkConv = '';

function talkFrame() {
  if (!p.id) return null;
  if (talk.frame && talk.id === p.id) return talk.frame;
  const pane = talk.pane;
  talkClose();
  const f = document.createElement('iframe');
  f.title = 'ヒアリング';
  f.allow = 'microphone; display-capture; autoplay';
  const v = window.APP_CONFIG?.HEARING; // set by tools/build.mjs
  f.src = 'hearing/?' + (v ? 'v=' + v + '&' : '') + 'p=' + encodeURIComponent(p.id) + (talkConv ? '&c=' + encodeURIComponent(talkConv) : '');
  talkConv = '';
  talk = { id: p.id, frame: f, pane, live: false, making: false };
  $('#talk').replaceChildren(f);
  return f;
}
// n: 2 or 3 shows the frame with the conversation or the documents in front; 0 puts it away.
// Put away means invisible, not removed: its size, scroll positions and the running conversation stay.
function talkPlace(n) {
  const box = $('#talk');
  box.classList.toggle('away', !n);
  if (n) {
    talk.pane = n === 3 ? 'docs' : 'chat';
    talkFrame();
    talkApi()?.pane(talk.pane);
  }
  shade();
}
function talkApi() {
  try {
    return talk.frame?.contentWindow?.__lh || null;
  } catch {
    return null;
  }
}
// Load the frame ahead of time, so that stages 02 and 03 are ready when they are opened.
function talkWarm() {
  const id = p.id;
  if (!id || p.step < 2) return;
  setTimeout(() => {
    if (p.id === id && config.authenticated) talkFrame();
  }, 300);
}
// Ends a running conversation (its text is saved) and drops the frame. The save itself runs on this
// page's connection, so it is not lost with the frame.
function talkClose() {
  try {
    talkApi()?.leave();
  } catch {}
  $('#talk').replaceChildren();
  talk = { id: '', frame: null, pane: 'chat', live: false, making: false };
}
const TALK_AI = ['live.create', 'draft', 'delegate', 'gen.start'];
// Materials added from a conversation (stages 02–04). Resolves once the project is saved with them.
async function addMaterials(items, each) {
  const id = p.id;
  if (dirty) await save();
  const added = await readMaterials(items, each);
  if (added.length && id === p.id) {
    paintMaterials();
    try {
      await save(true);
    } catch (e) {
      delaySave();
      throw e;
    }
  }
  return added;
}
window.Studio = Object.freeze({
  // The AI reads the saved project: anything typed in stage 01 a moment ago goes first.
  async call(action, payload, opts) {
    if (TALK_AI.includes(action)) {
      if (dirty) await save().catch(() => {});
      await saving.catch(() => {});
    }
    return call(action, payload, opts);
  },
  pane: () => talk.pane,
  // live: talking (or connecting); making: documents are being written.
  state(id, { live, making }) {
    if (id !== talk.id || (talk.live === live && talk.making === making)) return;
    const at = viewedStage();
    talk.live = live;
    talk.making = making;
    if (id !== p.id) return;
    if ([2, 3].includes(at)) stageView = at === displayedStage() ? 0 : at;
    bar();
  },
  // The hearing page itself moved between conversation (2) and documents (3).
  show(id, n) {
    if (id !== p.id || page || ![2, 3].includes(viewedStage())) return;
    talk.pane = n === 3 ? 'docs' : 'chat';
    stageView = n === displayedStage() ? 0 : n;
    bar();
  },
  // Documents written: take the project's new hearing result.
  async done(id) {
    if (id !== p.id) return;
    try {
      await saving.catch(() => {});
      const server = await readProject(id);
      if (id !== p.id || !server?.hearing) return;
      const at = viewedStage();
      adopt(server);
      p.spec = server.spec ?? null;
      savedShape = shape(server);
      const here = !page && [2, 3].includes(at);
      if (here) stageView = at === displayedStage() ? 0 : at;
      if (here || page || /^(?:INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) bar();
      else render();
      if (!here) notify('資料ができました。');
    } catch (e) {
      notify(e.message, true);
    }
  },
  // Materials added from the conversation join stage 01's list: every later AI call of the hearing reads them
  // there. items: File objects or Google Drive addresses. Resolves once the project is saved.
  pasted: (e) => pastedFiles(e),
  files: (id) => (id === p.id ? p.files.map((f) => String(f.name)) : []),
  async attach(id, items, each) {
    if (id !== p.id) throw Error('案件を開き直してください。');
    return addMaterials(items, each);
  },
  async detach(id, i, name) {
    if (id !== p.id || String(p.files[i]?.name) !== name) return false;
    p.files.splice(i, 1);
    paintMaterials();
    await save(true);
    return true;
  },
  build(id) {
    if (id === p.id) toBuild();
  },
  open: (id, conv) => act('open:' + id + (conv ? ':' + conv : '')),
  gone(id) {
    if (id !== talk.id) return;
    talkClose();
    notify('案件が見つかりません。', true);
  },
});
