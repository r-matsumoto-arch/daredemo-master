'use strict';
// Stage 04: making a system, talking about it, and putting it into place (spreadsheet, Apps Script, GitHub Pages).
// Everything runs beside the screen, not in front of it: the documents and the system stay usable meanwhile.
// 04 is where a project lives once its hearing is done. 05 and 06 are optional and never "the next stage".
function displayedStage() {
  if (p.builds.length || buildable()) return MAIN_STEPS;
  // While the hearing page writes the documents: 03.
  return p.step === 2 && talk.making && talk.id === p.id ? 3 : Math.min(p.step, MAIN_STEPS);
}
// working: what the AI or Google is doing for the open project, {kind: 'kit'|'rework'|'chat'|'deploy', at, stop}.
// stop: asked for with 停止 (see waitJob in core.js). Putting it into place ('deploy') is not stopped halfway.
// trouble: what did not finish, {text, action, label}. inFlow: the project one of the flows below is running for.
let working = null,
  trouble = null,
  inFlow = null;
const heardAt = () => p.hearing?.updatedAt || 0;
// The screen after something changed behind it. A text being typed is not touched.
function refresh(to = '') {
  bar();
  if (page || $('#main').hidden || viewedStage() < MAIN_STEPS) return;
  if (viewedStage() === MAIN_STEPS) {
    if ($('#chat') && p.builds.length) drawChat(to);
    else {
      render();
      drawChat(to);
    }
  }
  if ($('#right')?.dataset.key !== rightKey()) renderRight();
}
async function work(kind, fn, at = Date.now()) {
  const project = p;
  const stop = {};
  working = { kind, at, stop };
  trouble = null;
  refresh(kind === 'deploy' ? '' : 'end');
  try {
    return await fn(() => {
      const note = p === project && working && $('#workNote');
      if (!note) return;
      if (note.textContent !== workNote()) note.textContent = workNote();
      // The server could not be reached to stop it: the button is there again.
      if ($('[data-action="stopWork"]')?.disabled === !stop.asked) drawChat();
    }, stop);
  } catch (e) {
    if (e.stopped) e.kind = kind;
    throw e;
  } finally {
    if (p === project) working = null;
  }
}
// Runs one of the flows below. What fails stays in the chat with a button; a toast would be gone before anyone is back.
async function attempt(fn) {
  const project = p;
  if (inFlow === project) return notify('いまの作業が終わるまで、お待ちください。', true);
  inFlow = project;
  let to = '';
  try {
    await fn();
  } catch (e) {
    if (e.left || p !== project) return;
    to = 'end';
    if (e.stopped) afterStop(e.kind);
    else {
      trouble = { text: e.message, action: 'retry', label: 'もう一度', ...(e.trouble || {}) };
      if (away()) notify(e.message, true);
    }
  } finally {
    if (inFlow === project) inFlow = null;
  }
  if (p === project) refresh(to);
}
// Stopped: everything is as it was before the button was pressed.
function afterStop(kind) {
  if (kind === 'rework') {
    delete p.pendingRequest;
    msg('ai', '停止しました。システムは前のままです。', 'チャット', MAIN_STEPS);
    delaySave();
  }
  if (kind === 'kit') notify('停止しました。');
}
const away = () => page || $('#main').hidden || viewedStage() !== MAIN_STEPS;

async function build() {
  if (!hasHearing()) return openHearing();
  if (!readyForAI()) return readySettings();
  const heard = heardAt();
  const out = await work('kit', (tell, stop) => job('kit', { target: p.target, bot: { on: true, off: false }[p.bot] }, tell, stop));
  await install('kit', out, heard);
}
// request: what to change, in the words the chat worked out. It rides with the project, so that a reload can still finish it.
async function revise(request) {
  const made = plan(),
    heard = heardAt();
  p.pendingRequest = request;
  const out = await work('rework', (tell, stop) =>
    job('rework', { request, version: p.builds.length - 1, target: made?.target, bot: made?.bot, focus: lookingAt() }, tell, stop),
  );
  await install('rework', out, heard);
}
async function install(kind, out, heard) {
  const b = out.build;
  // A hearing that ended meanwhile wrote newer requirements: they stay.
  if (heardAt() === heard) p.spec = out.spec;
  // basis: which hearing result this version was built from (a newer hearing offers a rebuild).
  b.basis = kind === 'kit' ? heard : p.builds.at(-1)?.basis || 0;
  addVersion(b, b.changes);
  assignTasks([...(out.spec.todos || []), ...b.todos]);
  await putInPlace();
  if (away()) notify('システムができました。');
}
function addVersion(b, text) {
  const before = JSON.stringify(plan()?.steps || []);
  p.builds.push(b);
  lighten(p);
  const steps = b.plan?.steps || [];
  // The same steps keep their checks: a small change does not start them over.
  if (JSON.stringify(steps) !== before || p.done.length !== steps.length) {
    p.done = steps.map(() => false);
    stepsShown = null;
  }
  delete p.pendingRequest;
  p.step = MAIN_STEPS;
  buildIndex = -1;
  stepOpen = null;
  msg('ai', text, '開発', MAIN_STEPS, p.builds.length);
  if (p.builds.length === 1) view = defaultView();
  refresh('report');
}
// Save the version, then make the real things or bring them up to date.
async function putInPlace(fresh = false) {
  await save();
  if (!real()) return;
  const project = p,
    first = !p.system?.v;
  let r;
  try {
    r = await work('deploy', () => call('system.deploy', { id: p.id, ...(fresh ? { fresh: true } : {}) }));
  } catch (e) {
    if (p !== project) throw goneAway();
    if (!p.system) view = 'code'; // what there is so far
    if (config.admin && !config.auto) e.trouble = { action: 'autoSetup', label: '準備する' };
    throw e;
  }
  if (p !== project) throw goneAway();
  p.system = r.system;
  if (r.lost) throw Object.assign(Error('スプレッドシートが見つかりません。削除されたか、共有から外れています。'), { trouble: { action: 'remakeAsk', label: '新しく作る' } });
  config.auto = true;
  refresh(first ? 'report' : '');
  watchPages();
}
// What was written goes out together with the materials put beside it. An address of Google Drive alone is a material.
async function sendChat(value) {
  if (!value && !along.length) throw Error('内容を入力してください。');
  if (along.some((x) => x.wait)) throw Error('資料を読み込んでいます。');
  if (/^https:\/\/(?:docs|drive)\.google\.com\/\S+$/.test(value)) {
    setChat('');
    return attachAlong([value]);
  }
  return attempt(() => say(value || '添付した資料を見てください。'));
}
async function say(text) {
  if (!readyForAI()) return readySettings();
  delete p.pendingRequest;
  buildIndex = -1;
  const sent = along,
    files = sent.map((x) => x.name);
  for (const file of files) {
    msg('user', `資料「${file}」を添付しました。`, 'チャット', MAIN_STEPS);
    p.messages.at(-1).file = file;
  }
  msg('user', text, 'チャット', MAIN_STEPS);
  setChat('');
  along = [];
  drawAlong();
  // Versions that kept no code cannot be asked about: they go straight to the next version.
  if (!plan()) return revise(files.length ? `${text}\n（添付した資料：${files.join('、')}）` : text);
  const project = p;
  let out;
  try {
    out = await work('chat', (tell, stop) => job('chat', { message: text, ...(files.length ? { files } : {}), focus: lookingAt() }, tell, stop));
  } catch (e) {
    if (p === project && !e.left) {
      keepJob(project, null);
      p.messages.splice(-1 - files.length);
      if (!inputCache.trim()) setChat(text);
      along = [...sent, ...along];
      drawAlong();
      e.trouble = { action: '', label: '' };
    }
    throw e;
  }
  await answer(out);
}
async function answer(out) {
  msg('ai', out.reply, 'チャット', MAIN_STEPS);
  if (out.change) return revise(out.request);
  refresh('end');
  await save();
}
function setChat(text) {
  inputCache = text;
  const box = $('#chat');
  if (!box) return;
  box.value = text;
  grow(box);
}
// What the person has in front of them on the right, in words.
const lookingAt = () =>
  DECKS[view] ? deckName(view) + ' ' + slideInView() + 'ページ' : { sheet: 'スプレッドシート', app: '画面', doc: '要件定義書', code: codeFiles()[codeIndex()]?.name }[view] || view;
// Goes on from wherever the last attempt stopped, or the project was closed.
async function goOn(asked = false) {
  if (asked && dirty) await save();
  const old = keptJob(p);
  if (old?.job && old.count === p.builds.length && ['kit', 'rework', 'chat'].includes(old.kind)) {
    const out = await work(old.kind, (tell, stop) => waitJob(old.job, p, tell, stop), old.at);
    return old.kind === 'chat' ? answer(out) : install(old.kind, out, old.heard);
  }
  if (old) keepJob(p, null);
  if (asked && p.pendingRequest) return revise(p.pendingRequest);
  if (asked && !p.builds.length) return build();
  if (real() && !deployed() && (asked || p.system)) return putInPlace();
  watchPages();
}

async function copyText(button, text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    return notify('コピーできませんでした。', true);
  }
  const words = $('span', button);
  if (!words) return;
  const before = words.dataset.was || (words.dataset.was = words.textContent);
  words.textContent = 'コピーしました';
  setTimeout(() => (words.textContent = before), 1800);
}
// key: the part of the command behind the colon, i: the same as a number.
async function studioActions(a, i, key) {
  switch (a) {
    case 'enableClaude':
      return readySettings();
    case 'autoSetup':
      return settings('auto');
    case 'importFeedback':
      close();
      return $('#fbFile').click();
    case 'build':
      return attempt(build);
    case 'rebuildAsk':
      return confirmBox(
        '作り直しますか？',
        'いまのコードは、新しいヒアリングの内容で作ったものに入れ替わります。スプレッドシートに入れたデータは残ります。',
        'rebuild',
        '作り直す',
      );
    case 'rebuild':
      close();
      return attempt(build);
    case 'renew':
      return attempt(() => revise('いまの機能と画面のまま、スプレッドシートとGASが自動で作られ、そのまま業務で使える形に作り直してください。'));
    case 'stopWork': {
      const stop = working?.stop;
      if (!stop || stop.asked) return;
      stop.asked = true;
      stop.wake?.();
      return drawChat();
    }
    case 'retry':
      return attempt(() => goOn(true));
    case 'remakeAsk':
      return confirmBox('新しく作りますか？', '新しいスプレッドシートとGASを作ります。前のスプレッドシートのデータは引き継ぎません。', 'remake', '新しく作る');
    case 'remake':
      close();
      return attempt(() => putInPlace(true));
    case 'goBack': {
      const old = currentBuild();
      if (!old?.plan || buildIndex < 0) return;
      return attempt(async () => {
        addVersion({ ...structuredClone(old), todos: [] }, '選んだ版に戻しました。');
        await putInPlace();
      });
    }
    case 'show':
      switchPhone('panel');
      return showTab(key);
    case 'openCode':
      switchPhone('panel');
      buildIndex = -1;
      codeName = codeFiles()[i]?.name || '';
      return showTab('code');
    case 'foldSteps':
      return foldSteps();
    case 'askStep': {
      // The question starts with the step it is about; what was being typed is not replaced.
      const { title } = plan().steps[i],
        start = `手順${i + 1}「${title}」で、`;
      if (!inputCache.trim() || /^手順\d+「[^」]*」で、$/.test(inputCache.trim())) setChat(start);
      const box = $('#chat');
      box.focus();
      return box.setSelectionRange(box.value.length, box.value.length);
    }
    case 'reloadApp':
      return reloadApp();
    case 'allowApp':
      allowUntil = Date.now() + 300000;
      window.open(p.system.webUrl, '_blank', 'noopener');
      return;
    case 'takeEdits': {
      const files = edited.files;
      if (!files) return;
      return attempt(async () => {
        p.builds.at(-1).plan.files = files;
        edited = { id: '', at: 0, files: null };
        await putInPlace();
        notify('取り込みました。');
      });
    }
    case 'planZip':
      close();
      return await run('準備しています', async () => {
        await save();
        await exportFile({ kind: 'plan', ...bundleFields() }, nameFor('手順書とコード.zip'));
      });
    case 'getCode': {
      const f = codeFiles()[codeIndex()];
      return f && download(f.content, f.name);
    }
    case 'copyCode':
      return copyText($('[data-action="copyCode"]'), codeFiles()[codeIndex()]?.content || '');
    case 'copyUrl':
      return copyText($('[data-action="copyUrl"]'), publicUrl() || p.system.webUrl);
    case 'survey':
      if (!plan()) throw Error('先に、システムを作成してください。');
      return askTeam();
    case 'submitRequest': {
      const selected = $$('.rqOptions input:checked').map((e) => +e.value),
        notes = $('#wishes').value.trim();
      const warn = $('#surveyError'),
        submit = $('[data-action="submitRequest"]');
      if (!selected.length) {
        warn.textContent = '選んでください。';
        return;
      }
      if (selected.includes(TEAM_OPTIONS.length - 1) && !notes) {
        warn.textContent = '「その他」の内容を入力してください。';
        $('#wishes').focus();
        return;
      }
      submit.disabled = true;
      submit.textContent = '送信中…';
      try {
        await run('送信しています', async () => {
          await save(true);
          const r = await call('team.submit', {
            id: p.id,
            rev: p.rev,
            choices: selected,
            text: notes,
            ...bundleFields(),
          });
          const sent = ticketOf(r);
          ticket = sent.status
            ? sent
            : {
                status: 'sent',
                progress: TEAM_STATUSES[0],
                receipt: r?.receipt || '',
                version: p.builds.length,
                at: Date.now(),
              };
          stageView = 6;
          render();
          celebrate();
        });
      } catch (e) {
        try {
          ticket = ticketOf(await call('team.status', { id: p.id }));
        } catch {}
        if (ticket.status === 'sent') {
          stageView = 6;
          render();
          return celebrate();
        }
        if (ticket.status === 'pending') {
          close();
          render();
          pop('送信を確認できません', receiptBlock());
          return;
        }
        warn.textContent = e.message;
        submit.disabled = false;
        submit.textContent = '送信';
      }
      return;
    }
    case 'undo':
      clearTimeout(celebration);
      return confirmBox('依頼を取り戻しますか？', 'ダウンロード済みのコピーは回収できません。', 'confirmUndo', '取り戻す');
    case 'confirmUndo':
      close();
      return run('取り戻しています', async () => {
        const r = await call('team.withdraw', { id: p.id, receipt: ticket.receipt || undefined });
        const back = ticketOf(r);
        ticket = back.status ? back : { ...ticket, status: 'withdrawn' };
        if (stageView === 6) stageView = 5;
        render();
        notify('取り戻しました。');
      });
  }
}
const studioCommands = [
  'enableClaude',
  'autoSetup',
  'importFeedback',
  'build',
  'rebuildAsk',
  'rebuild',
  'renew',
  'stopWork',
  'retry',
  'remakeAsk',
  'remake',
  'goBack',
  'show',
  'openCode',
  'foldSteps',
  'askStep',
  'reloadApp',
  'allowApp',
  'takeEdits',
  'planZip',
  'getCode',
  'copyCode',
  'copyUrl',
  'survey',
  'submitRequest',
  'undo',
  'confirmUndo',
];
document.addEventListener('change', async (e) => {
  const f = e.target;
  if (f.id === 'target') {
    p.target = f.value;
    delaySave();
  }
  if (f.id === 'bot' || f.id === 'botAuto') {
    botChanged();
    delaySave();
  }
  if (f.id === 'codeFile') {
    codeName = codeFiles()[+f.value]?.name || '';
    renderRight();
  }
  if (f.id === 'versions') {
    buildIndex = +f.value === p.builds.length - 1 ? -1 : +f.value;
    renderRight();
  }
  if (f.id === 'fbFile') {
    try {
      const file = f.files[0];
      if (!file) return;
      if (file.size > 40000) throw Error('1万字以内のテキストを選んでください。');
      const content = await file.text();
      if (content.length > 10000) throw Error('1万字以内にしてください。');
      if (!$('#chat')) throw Error('04 システム作成・修正の画面で読み込んでください。');
      setChat(content);
      $('#chat').focus();
    } catch (e) {
      notify(e.message, true);
    } finally {
      f.value = '';
    }
  }
  if (f.dataset.done != null) {
    // Checked: the next step opens by itself.
    p.done[+f.dataset.done] = f.checked;
    stepOpen = f.checked ? null : +f.dataset.done;
    drawChat('stay');
    if (f.checked) foldSteps(true);
    delaySave();
  }
});
document.addEventListener(
  'click',
  (e) => {
    if (
      !config.authenticated &&
      !e.target.closest('[data-action="close"],[data-action="login"]') &&
      e.target.closest('[data-action]')
    )
      e.stopImmediatePropagation();
  },
  true,
);
// Back from another site with a kept page: its server connection is gone, so start again.
window.addEventListener('pageshow', (e) => {
  if (e.persisted) location.reload();
});
