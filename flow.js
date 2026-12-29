// 01–04 are the way everyone goes. 05 and 06 are optional: only for those who ask the AI team for the finish.
const STEPS = ['資料の登録', 'ヒアリング', '資料作成', 'システム作成・修正', '仕上げの依頼', '受付完了'];
const MAIN_STEPS = 4;
const STEP_NOTES = [
  'やりたいことと手元の資料を入れる',
  'AIと話して業務と要件を整理する',
  '要件定義書と説明資料ができる',
  'AIがつくり、チャットで直しながら使う',
  'セキュリティやデザインをAIチームへ頼む',
  'AIチームから連絡が届く',
];
// Icon and color of each stage. Line icons; the color shows the kind of work: talk (blue), make and use (yellow), ask (green).
const STEP_ICONS = ['folder-open', 'mic', 'file-text', 'app-window', 'send', 'circle-check'];
const STEP_KIND = ['', '', '', 'make', 'ask', 'ask'];
const stepIcon = (i, px = 26) => `<span class="fi ${STEP_KIND[i]}">${ic(STEP_ICONS[i], px)}</span>`;
function mark() {
  return '<svg class="mark" width="30" height="30" viewBox="0 0 40 40" fill="none" aria-hidden="true"><path fill="#00234B" d="M2 27 19 18.3Q20 17.8 21 18.3L38 27 21 35.8Q20 36.3 19 35.8Z"/><path d="M2 19 19 10.4Q20 9.9 21 10.4L38 19 21 27.8Q20 28.3 19 27.8Z" fill="#0055AD" stroke="white" stroke-width="1.7"/><path d="M2 11 19 2.4Q20 1.9 21 2.4L38 11 21 19.8Q20 20.3 19 19.8Z" fill="#008BF2" stroke="white" stroke-width="1.7"/></svg>';
}
// The stages as a list, the optional ones in a box of their own. clickable: each stage opens its screen.
// now: the project's own stage (1–4) is marked いまここ.
function flowList(clickable = true, now = 0) {
  const tag = clickable ? 'button' : 'div';
  const row = (s, i) =>
    `<li><${tag} ${clickable ? `type="button" data-action="stage:${i + 1}"` : ''} class="flowstep">${stepIcon(i)}<span class="tx"><b><span class="no">${String(i + 1).padStart(2, '0')}</span>${s}</b><span>${STEP_NOTES[i]}</span></span>${now === i + 1 ? '<span class="here">いまここ</span>' : ''}${clickable ? ic('chevron-right', 18) : ''}</${tag}></li>`;
  const rows = STEPS.map(row);
  return `<ol class="flow" aria-label="開発の流れ">${rows.slice(0, MAIN_STEPS).join('')}</ol><div class="flowMore"><p>任意　仕上げを頼みたいときだけ</p><ol class="flow" aria-label="任意の工程">${rows.slice(MAIN_STEPS).join('')}</ol></div>`;
}
