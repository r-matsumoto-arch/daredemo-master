'use strict';
function panelIntro() {
  const b = currentBuild(),
    rev = activeVersion() + 1;
  return `<div class="revisionTitle"><div><strong>${esc(kinds[b?.plan?.target] || '試作品')}</strong><span>v${rev}</span></div></div>
 ${hearingNewer() && rev === p.builds.length ? '<div class="note adminrow"><span>ヒアリングが更新されました</span>' + button('build', '作り直す', 'refresh-cw', 'outline') + '</div>' : ''}
 <div class="chatlog" id="log" role="log"></div>
 <div class="lower"><div class="modelRow">${readyForAI() ? '<span><i></i>Claude Opus 5.5</span>' : button('enableClaude', 'Claudeを設定', 'settings-2', 'text')}${button('importFeedback', '改善点を読み込む', 'upload', 'text')}</div>
 ${compose('例　今日が期限の案件を先頭にして赤く表示')}
 <div class="actions footrow">${button('artifacts', '手順書・コード', 'files', 'text')}${go('acceptMock', 'これで完了')}</div></div>`;
}
function artifactList(b) {
  return `<div class="attachmentList">${(b?.plan?.files || []).map((f, i) => `<div>${ic('code-xml', 17)}<b>${esc(f.name)}</b>${button('inspectCode:' + i, '開く', '', 'text')}${tool('getCode:' + i, 'download', 'このコードを保存')}</div>`).join('')}</div>`;
}
function artifacts() {
  const b = currentBuild();
  pop(
    '手順書・コード　v' + (activeVersion() + 1),
    `<div class="actionMenu">
 ${
   b.plan
     ? `<h3>作業手順書</h3><p>${esc(kinds[b.plan.target])}　・　${esc(b.plan.steps.length)}工程</p>
 ${artifactList(b)}<ol class="miniGuide">${b.plan.steps.map((s) => `<li><strong>${esc(s.title)}</strong><p>${esc(s.action)}</p><small>確認　${esc(s.check)}</small></li>`).join('')}</ol>`
     : ''
 }
 <hr><div class="exports">${exportRows()}</div><div class="fileRow">${button('appDownload', 'HTMLを保存', 'download', 'outline')}</div>${googleLinks()}
 ${activeVersion() === p.builds.length - 1 && b.plan ? button('planZip', '手順書とコードを保存', 'download', 'primary') : ''}
 </div>`,
    'artifacts',
  );
}
function workLinks(target) {
  if (target === 'web') return '';
  const apps = target === 'gas' || target === 'both' || plan()?.files.some((f) => f.name.endsWith('.gs'));
  const list = [
    ...(target === 'gas' || target === 'both'
      ? [['スプレッドシート', 'https://docs.google.com/spreadsheets/']]
      : []),
    ...(apps ? [['Apps Script', 'https://script.google.com/home']] : []),
    ...(target === 'works' || target === 'both'
      ? [['LINE WORKS Developers', 'https://developers.worksmobile.com/jp/']]
      : []),
  ];
  return `<div class="guideLinks">${list.map(([title, url]) => `<a href="${url}" rel="noreferrer" target="_blank">${title} ${ic('external-link', 13)}</a>`).join('')}</div>`;
}
function stepGuide() {
  const b = p.builds.at(-1),
    manual = plan(),
    completed = p.done.filter(Boolean).length,
    total = manual.steps.length,
    current = p.done.findIndex((v) => !v);
  return `<div class="scroll guide" id="guide">
 <div class="guideHead"><small>${esc(kinds[manual.target])}　/　v${p.builds.length}</small><h2>作業手順書</h2>
 <div class="actions"><span>${completed} / ${total}</span>${button('planZip', '手順書とコードを保存', 'download', 'text')}</div>
 <progress value="${completed}" max="${total}"></progress></div>
 <p class="guideLead">${esc(b.changes)}</p>${artifactList(b)}${workLinks(manual.target)}
 <div class="stepList">${manual.steps
   .map((s, i) => {
     const ix = manual.files.findIndex((f) => s.file === f.name);
     return `<article class="guideStep ${p.done[i] ? 'ok' : i === current ? 'next' : ''}">
  <details ${i === current ? 'open' : ''}><summary><span class="stepCircle">${p.done[i] ? ic('check', 16) : two(i + 1)}</span><b>${esc(s.title)}</b>${ic('chevron-right', 15)}</summary>
  <div class="stepBody"><p>${esc(s.action)}</p>
  <small>確認</small><p>${esc(s.check)}</p><div class="stepTools">
  ${ix >= 0 ? button('inspectCode:' + ix, esc(s.file), 'code-xml', 'text') : ''}
  ${button('ask:' + i, 'AIに相談', 'messages-square', 'text')}</div>
  <label class="doneLine"><input type="checkbox" data-done="${i}" ${p.done[i] ? 'checked' : ''} ${delivered() ? 'disabled' : ''}>確認済み</label></div></details></article>`;
   })
   .join('')}</div>
 <div id="handOff">${
   delivered()
     ? receiptBlock()
     : `${ticket.status === 'withdrawn' ? '<p class="recalled">取り戻しました</p>' : ''}
 ${button('survey', 'AIチームに依頼', 'arrow-right', 'primary', completed === total ? '' : 'disabled')}`
 }</div>
 </div><div class="actions guideFoot">${delivered() ? button('receipt', '依頼状況', 'file-text', 'text') : button('backMock', '修正に戻る', 'arrow-left', 'text')}${button('ask:' + Math.max(0, current), 'AIに相談', 'messages-square', 'outline')}</div>`;
}
function receiptBlock() {
  const ok = ticket.status === 'sent';
  return `<div class="ticketInfo"><strong>${ok ? '依頼済み' : '受付を確認できません'}</strong>
 <small>受付番号　${esc(ticket.receipt)}　／　v${esc(ticket.version)}</small>
 <p>${esc(ticket.progress || '確認中')}　${esc(new Date(ticket.at).toLocaleString('ja-JP'))}</p>
 ${button('undo', '取り戻す', 'arrow-left', 'outline')}</div>`;
}
function consultation(index, question = '') {
  const s = plan().steps[index];
  pop(
    'AIに相談',
    `<div class="advisor"><div class="modelRow"><span><i></i>Claude Sonnet 5.5</span><b>手順 ${index + 1}</b></div>
 <h3>${esc(s.title)}</h3>
 <div id="adviceLog">${(p.advice || [])
   .filter((a) => a.index === index)
   .map(
     (a) =>
       `<div class="user"><div class="bubble">${esc(a.question)}</div></div><div class="bubble">${esc(a.reply)}</div>`,
   )
   .join('')}</div>
 <textarea id="askText" rows="3" maxlength="4000" placeholder="どの操作で何が起きたか" aria-label="相談内容">${esc(question)}</textarea>
 <p role="alert" id="adviceError"></p>
 <div class="actions">${button('close', '手順に戻る', '', 'text')}${readyForAI() ? button('question:' + index, '相談', 'arrow-up', 'primary') : button('enableClaude', 'Claudeを設定', 'settings-2', 'primary')}</div></div>`,
    'advisor',
  );
  $('#adviceLog').scrollTop = $('#adviceLog').scrollHeight;
  $('#askText').focus();
}
function askTeam() {
  const selected = surveyForm || ticket;
  pop(
    'AIチームに依頼',
    `<div class="requestForm">
 <p class="rqLead">仕上げたいところ</p>
 <div class="rqOptions">${TEAM_OPTIONS.map((s, i) => `<label><input type="checkbox" value="${i}" ${selected.preferences?.includes(i) ? 'checked' : ''}><span>${esc(s)}</span></label>`).join('')}</div>
 <label class="field">ご希望<textarea id="wishes" rows="3" maxlength="3000" placeholder="例　営業部の5人で共有し、他人の案件は編集不可">${esc(selected.notes || '')}</textarea></label>
 <p id="surveyError" role="alert"></p><div class="actions">${button('close', '戻る', '', 'text')}${button('submitRequest', '送信', 'arrow-up', 'primary')}</div></div>`,
    'survey',
  );
}
function offlineNotes(source, label, version) {
  const src = esc(guarded(source));
  const artifact = label === '試作品' ? '試作品' : 'スライド';
  const rev = Math.max(1, Math.trunc(Number(version) || 1));
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <meta http-equiv="Content-Security-Policy" content="default-src 'none';frame-src 'self' data: blob:;script-src 'unsafe-inline';style-src 'unsafe-inline';font-src data:;img-src data: blob:;base-uri 'none';form-action 'none'">
 <title>${esc(p.title)}　${artifact}｜ダレデモマスター</title>
 <style>
 *{box-sizing:border-box}body{margin:0;color:#19263a;font:13px/1.6 system-ui,'Noto Sans CJK JP',sans-serif;display:flex;flex-direction:column;height:100vh;height:100dvh}header{border-bottom:1px solid #dce2ed;background:white;display:flex;gap:12px;align-items:center;height:54px;padding:0 21px;flex:none;min-width:0}
 .brand{display:flex;gap:8px;align-items:center;font:700 20px/1.3 'Segoe UI',Arial,sans-serif;color:#101a30;letter-spacing:-.035em;white-space:nowrap;flex:none}.brand strong{font:800 18px/1.4 "Yu Gothic UI",Meiryo,"Noto Sans CJK JP",sans-serif}.brand em{font-style:normal;color:#2754df}
 h1{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin:0;font-size:14px;font-weight:600;border-left:1px solid #d8dfeb;padding:0 0 0 18px;margin-left:5px}
 .rev{font:500 11px/1.4 system-ui;white-space:nowrap;padding:3px 7px;color:#5b6982;background:#f2f4f8;border-radius:5px}.mode{margin-left:auto;color:#5c6d86;display:flex;gap:6px;align-items:center;font-size:12px;white-space:nowrap}
 iframe{border:0;display:block;flex:1 1 auto;width:100%;min-height:0;background:white}
 button,textarea{font:inherit}button{background:white;color:#394c68;border:1px solid #d7deea;border-radius:7px;padding:7px 13px;cursor:pointer;font-weight:550;display:inline-flex;gap:7px;align-items:center;justify-content:center;white-space:nowrap}
 button:hover{background:#f2f5fe;color:#294fc8}button:focus-visible,textarea:focus-visible{outline:2px solid #4166db;outline-offset:2px}#openNote{font-size:12px;padding:6px 11px;flex:none}
 dialog{width:min(480px,calc(100% - 24px));max-width:none;max-height:calc(100dvh - 30px);border:1px solid #d6dfed;border-radius:15px;padding:21px;color:#19263a;box-shadow:0 12px 68px #142a542c}dialog::backdrop{background:#15223959}
 h2{font-size:18px;margin:0}p{color:#54627b;margin:12px 0;font-size:13px;line-height:1.7}
 .actions{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap}textarea{border-radius:8px;padding:11px;width:100%;min-height:130px;resize:vertical;color:inherit;font-size:15px;border:1px solid #cbd6e5}
 #dl{background:#3056d8;color:white;border-color:#3056d8}#dl:hover{background:#2047bd}#msg{color:#274ac4;min-height:20px;margin:4px 0 9px}#hide{font-size:21px;width:30px;height:30px;border:0;line-height:1}
 @media(max-width:720px){header{height:48px;padding:0 11px;gap:8px}h1{font-size:12.5px;padding-left:9px;margin:0}.brand{font-size:17px;gap:4px}.brand svg{width:24px}.rev{display:none}.mode{font-size:11px}}
 @media(max-width:580px){.brand strong{font-size:13px}.mode{display:none}header{height:51px}.brand{gap:4px}.brand svg{width:21px}header h1{font-size:11px;line-height:1.35;overflow-wrap:anywhere;white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}#openNote{margin-left:auto;padding:6px 8px;gap:4px;font-size:11px}textarea{font-size:16px}}
 @media(max-width:490px){header{height:55px;position:relative;padding:0 10px;gap:5px;flex:none}.brand{align-self:flex-start;margin-top:5px}.brand strong{font-size:13px}.brand svg{height:22px}header h1{border:none;position:absolute;bottom:6px;left:11px;width:calc(100% - 139px);line-height:1.4;display:block;white-space:nowrap;color:#51647f;padding:0}#openNote{height:32px}}@media print{header,dialog{display:none}iframe,body{height:auto;overflow:visible}}
 </style></head><body>
 <header><div class="brand"><svg width="29" height="29" viewBox="0 0 40 40" aria-hidden="true"><path fill="#173ded" d="M2 28 20 19 38 28 20 37Z"/><g stroke="#fff" stroke-width="1.8"><path fill="#335bff" d="M1 20 20 10 39 20 20 30Z"/><path fill="#456fff" d="M1 11 20 1 39 11 20 21Z"/></g></svg><strong>ダレデモ<em>マスター</em></strong></div>
 <h1 title="${esc(p.title)}">${esc(p.title)}</h1><span class="rev">${artifact} v${rev}</span>
 <span class="mode"><svg width="16" height="16" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" fill="none"><path d="M12 2Q15 5 20 6V12Q20 18 12 22 4 18 4 12V6Q9 5 12 2ZM8 12L11 15 16 9"/></svg>外部送信なし</span>
 <button id="openNote" aria-haspopup="dialog"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="M14 5H5Q3 5 3 7V19Q3 21 5 21H17Q19 21 19 19V11M17 4L9 12 8 16 12 15 21 6Q22 5 20 3 19 2 17 4ZM16 5L19 8"/></svg>改善点を伝える</button></header>
 <iframe title="${artifact}" referrerpolicy="no-referrer" sandbox="allow-scripts allow-forms allow-downloads" srcdoc="${src}"></iframe>
 <dialog id="feedback" aria-labelledby="noteTitle">
 <div class="actions"><h2 id="noteTitle"><label for="note">改善点を伝える</label></h2><button id="hide" aria-label="閉じる">×</button></div>
 <p>変えたいところと、希望する動きを記入してください。</p>
 <textarea id="note" autofocus maxlength="8000" rows="5" placeholder="${artifact==='試作品'?'例えば、今日が期限の案件を赤く表示してほしい。':'例えば、3枚目の見出しを短くしてほしい。'}"></textarea>
 <p>保存したファイルを作成者に渡すか、ダレデモマスターの「改善点を読み込む」から取り込みます。ここから自動送信はしません。</p>
 <p id="msg" role="status"></p><div class="actions"><button id="copy">コピー</button><button id="dl">改善点を保存</button></div>
 </dialog>
 <script>
 const byId=id=>document.getElementById(id), t=byId('note'), m=byId('msg'), dialog=byId('feedback');
 byId('openNote').onclick=()=>{m.textContent='';dialog.showModal();t.focus()};
 byId('hide').onclick=()=>dialog.close();dialog.onclose=()=>byId('openNote').focus();
 const info=()=>{if(!t.value.trim()){m.textContent='改善点を記入してください。';t.focus();return ''}return '【${artifact} v${rev}】'+t.value.trim()};
 t.oninput=()=>m.textContent='';
 byId('copy').onclick=async()=>{const value=info();if(!value)return;
 try{await navigator.clipboard.writeText(value);m.textContent='コピーしました'}catch(e){t.select();m.textContent='選択した内容をコピーしてください'}};
 byId('dl').onclick=()=>{const value=info();if(!value)return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([value],{type:'text/plain;charset=utf-8'}));a.download='ダレデモマスター_改善点.txt';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),3000);m.textContent='改善点のファイルを作成しました'};<\/script></body></html>`;
}

// The HTML of the latest prototype and the slides, made here (slides.css lives on this page).
// Sent with export plan / package and team.submit for the ZIP.
function bundleFields() {
  return {
    id: p.id,
    app: offlineNotes(p.builds.at(-1).html, '試作品', p.builds.length),
    slides: offlineNotes(slideExport(), 'スライド', p.builds.length),
  };
}
function installBatch(out, extra) {
  p.spec = out.spec;
  if (out.local) p.target = out.plan.target;
  const b = out.local ? { ...localBuild(), plan: out.plan } : out.build;
  const preset = samples[0];
  if (out.local && !extra.request && p.sample === 0 && p.files.length === 1 && p.files[0].example &&
      p.brief === preset.brief && p.title === preset.title &&
      typeof SALES_DEMO !== 'undefined') {
    b.html = SALES_DEMO;
    delete b.model;
    b.changes='「本日期限」を選んで「通知文を作成」を押すと、担当者別の通知文を確認できます。';
  }
  if (extra.request) msg('user', extra.request, '修正依頼', 4);
  if (out.local) b.changes = 'ローカルのひな型です。' + b.changes;
  // basis: which hearing result this version was built from (a newer hearing offers a rebuild).
  if (!extra.request) b.basis = p.hearing?.updatedAt || 0;
  else b.basis = currentBuild()?.basis || 0;
  p.builds.push(b);
  p.target = b.plan.target;
  p.done = [];
  p.approved = 0;
  p.advice = [];
  p.delivered = false;
  p.checks.forEach((t) => (t.done = false));
  assignTasks([...(out.spec.todos || []), ...b.todos]);
  advance(4, 'app');
  inputCache = '';
  msg('ai', 'v' + p.builds.length + '　' + b.changes, '開発', 4);
}
async function createBatch(request = '') {
  if (delivered()) throw Error('依頼を取り戻してから編集してください。');
  if (!request && !hasHearing()) return await openHearing();
  // Prototypes are made by Claude on the server (no key, no prototype).
  if (!readyForAI()) return readySettings();
  const extra = {
    target: request ? currentBuild()?.plan?.target || p.target : p.target,
    request,
    version: activeVersion(),
    focus: view === 'deck' ? 'スライド ' + (page + 1) + 'ページ' : view,
  };
  if (!kinds[extra.target]) extra.target = autoTarget();
  await run(
    request ? '修正しています' : '試作品をつくっています',
    async () => {
      // The request text rides with the project (not the browser), so a reload can still finish it.
      if (request) p.pendingRequest = request;
      let result;
      try {
        result = await job(request ? 'rework' : 'kit', extra);
      } catch (e) {
        if (request) {
          delete p.pendingRequest;
          inputCache = request;
          delaySave();
          render();
        }
        throw e;
      }
      delete p.pendingRequest;
      const before = structuredClone(p);
      try {
        installBatch(result, extra);
        await save();
      } catch (e) {
        p = before;
        inputCache = request;
        dirty = false;
        render();
        throw e;
      }
      render();
      if (matchMedia('(max-width:900px)').matches) switchPhone('panel');
    },
  );
}
