function stepMode() {
  return p.step === 5 && plan() && p.approved === p.builds.length;
}
function displayedStage() {
  // Hearing finished, nothing built yet: the next stage is 04.
  // While the hearing page writes the documents: 03.
  if (!stepMode()) return buildable() ? Math.max(p.step, 4) : p.step === 2 && talk.making && talk.id === p.id ? 3 : p.step;
  if (ticket.status === 'sent') return 7;
  return p.done.length && p.done.every(Boolean) ? 6 : 5;
}
async function studioActions(a, i) {
  switch (a) {
    case 'artifacts':
      return artifacts();
    case 'enableClaude':
      return readySettings();
    case 'importFeedback':
      return $('#fbFile').click();
    case 'acceptMock':
      if (activeVersion() !== p.builds.length - 1) throw Error('最新の版を選んでください。');
      if (!plan()) p.builds.at(-1).plan = await job('manual', { target: autoTarget() });
      if (inputCache.trim()) throw Error('入力中の修正を送信してください。');
      if (p.approved !== p.builds.length) p.done = plan().steps.map(() => false);
      p.approved = p.builds.length;
      advance(5, 'app');
      await save();
      render();
      return;
    case 'backMock':
      if (delivered()) throw Error('取り戻してから修正してください。');
      advance(4, 'app');
      await save();
      render();
      return;
    case 'planZip':
      return await run('準備しています', async () => {
        await save();
        await exportFile({ kind: 'plan', ...bundleFields() }, nameFor('作業手順書とコード_v' + p.builds.length + '.zip'));
      });
    case 'getCode': {
      const f = currentBuild().plan.files[i];
      return download(f.content, f.name);
    }
    case 'inspectCode': {
      const f = currentBuild().plan.files[i];
      pop(
        f.name,
        `<pre class="sourceCode" tabindex="0">${esc(f.content)}</pre><div class="actions">${button('copyCode:' + i, 'コピー', 'copy', 'outline')}${button('getCode:' + i, '保存', 'download', 'primary')}</div><p role="status" id="copied"></p>`,
        'code',
      );
      return;
    }
    case 'copyCode':
      await navigator.clipboard.writeText(currentBuild().plan.files[i].content);
      $('#copied').textContent = 'コピーしました。';
      return;
    case 'ask':
      return consultation(i);
    case 'question': {
      const q = $('#askText').value.trim(),
        warning = $('#adviceError');
      if (!q) {
        warning.textContent = '内容を入力してください。';
        return;
      }
      const go = $('[data-action^="question:"]', dialog);
      go.disabled = true;
      $('#askText').readOnly = true;
      const snapshot = p;
      try {
        await run('相談しています', async () => {
          const response = await job('help', { index: i, question: q });
          if (snapshot !== p) return;
          (p.advice ||= []).push({ index: i, question: q, reply: response.reply });
          await save();
          if (dialog.open && warning.isConnected) consultation(i);
          else notify('回答を保存しました。');
        });
      } catch (e) {
        warning.textContent = e.message;
        go.disabled = false;
        $('#askText').readOnly = false;
      }
      return;
    }
    case 'receipt':
      await loadReceipt();
      render();
      return pop('依頼状況', receiptBlock());
    case 'survey':
      if (!p.done.length || !p.done.every(Boolean)) throw Error('未確認の手順があります。');
      return askTeam();
    case 'submitRequest': {
      const selected = $$('.rqOptions input:checked').map((e) => +e.value),
        notes = $('#wishes').value.trim();
      surveyForm = { preferences: selected, notes };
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
            choices: surveyForm.preferences,
            text: surveyForm.notes,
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
                preferences: surveyForm.preferences,
                notes: surveyForm.notes,
              };
          surveyForm = null;
          render();
          $('#handOff')?.scrollIntoView({ block: 'nearest' });
          celebrate();
        });
      } catch (e) {
        try {
          ticket = ticketOf(await call('team.status', { id: p.id }));
        } catch {}
        if (ticket.status === 'sent') {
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
        render();
        $('#handOff')?.scrollIntoView({ block: 'nearest' });
        notify('取り戻しました。');
      });
  }
}
const studioCommands = [
  'artifacts',
  'enableClaude',
  'importFeedback',
  'acceptMock',
  'backMock',
  'planZip',
  'getCode',
  'inspectCode',
  'copyCode',
  'ask',
  'question',
  'receipt',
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
  if (f.id === 'fbFile') {
    try {
      const file = f.files[0];
      if (!file) return;
      if (file.size > 40000) throw Error('1万字以内のテキストを選んでください。');
      const content = await file.text();
      if (content.length > 10000) throw Error('1万字以内にしてください。');
      if (!$('#chat')) throw Error('修正の画面で読み込んでください。');
      inputCache = content;
      $('#chat').value = inputCache;
      grow($('#chat'));
      $('#chat').focus();
      notify('読み込みました。');
    } catch (e) {
      notify(e.message, true);
    } finally {
      f.value = '';
    }
  }
  if (f.dataset.done != null && stepMode() && !delivered()) {
    const idx = Number(f.dataset.done),
      before = $('#guide').scrollTop;
    p.done[idx] = f.checked;
    const was = f.checked;
    // The header follows the progress (05 → 06 when every step is checked); the screen stays.
    if (stageView && stageView === displayedStage()) stageView = 0;
    $('#left').outerHTML = leftStage();
    bar();
    if ($('.mobiletabs [data-action="mobile:chat"]'))
      $('.mobiletabs [data-action="mobile:chat"]').textContent = STEPS[viewedStage() - 1];
    const g = $('#guide');
    g.scrollTop = before;
    if (was)
      ($('.guideStep.next', g) || $('#handOff')).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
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
