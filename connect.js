'use strict';
// Settings dialog: admins only (its tabs are in admin.js). Other users never see it.
const KEY_MISSING = 'AIのキーが未設定です。管理者に連絡してください。';
const linkButton = (key, label, icon = '', style = 'outline') =>
  `<button type="button" class="btn ${style}" data-link="${esc(key)}">${icon ? ic(icon, 16) : ''}${esc(label)}</button>`;
const linkFooter = '<div class="linkFeedback" role="status" aria-live="polite"></div>';
const keysMissing = () => !(config.openai && config.claude);
let linkPage = '';
function linkMessage(msg, isError = false) {
  const area = $('.linkFeedback', dialog);
  if (!area) return;
  area.textContent = msg || (modalKind === 'settings' && linkPage === 'ai' && adminView ? aiWords() : '');
  area.classList.toggle('invalid', isError);
  if (msg) area.scrollIntoView({ block: 'nearest' });
}
function settings(tab = '', message = '') {
  if (!config.admin) return notify(KEY_MISSING, true);
  if (!adminTabs[tab]) tab = keysMissing() ? 'keys' : linkPage || 'keys';
  if (!dialog.open) draft = {};
  linkPage = tab;
  editing = '';
  pop('設定', `<section class="linkPanel">${panelHTML()}</section>`, 'settings');
  dialog.classList.add('connections');
  // The tabs and the foot (messages, 保存) stay while the panel scrolls.
  $('.modalhead', dialog).insertAdjacentHTML(
    'afterend',
    `<div class="linkTabs sheettabs">${Object.entries(adminTabs)
      .map(
        ([id, [title, icon]]) =>
          `<button type="button" class="${id === tab ? 'currentLink' : ''}" data-link="tab:${id}" aria-pressed="${id === tab}">${ic(icon, 20)}${esc(title)}</button>`,
      )
      .join('')}</div>`,
  );
  dialog.insertAdjacentHTML('beforeend', `<div class="modalfoot">${footHTML()}</div>`);
  refreshAdmin(tab).catch((e) => linkMessage(e.message, true));
  if (message) linkMessage(message);
}
async function handleLink(el) {
  const [cmd, arg = ''] = el.dataset.link.split(':');
  if (cmd === 'tab') return settings(arg);
  if (adminCommands.includes(cmd)) return adminLink(cmd, arg);
}
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-link]');
  if (!el || el.disabled) return;
  const body = $('.modalbody', dialog);
  if (!body || body.getAttribute('aria-busy') === 'true') return;
  const parts = $$('.linkTabs, .modalbody, .modalfoot', dialog);
  const wait = /^(?:save|drop|move|checkAuto)/.test(el.dataset.link);
  if (wait) {
    body.setAttribute('aria-busy', 'true');
    parts.forEach((x) => (x.inert = true));
    linkMessage('処理しています…');
  }
  try {
    await handleLink(el);
    if (body.isConnected && $('.linkFeedback')?.textContent === '処理しています…') linkMessage('');
  } catch (err) {
    if (dialog.open) linkMessage(err.message, true);
    else notify(err.message, true);
  } finally {
    body.removeAttribute('aria-busy');
    parts.forEach((x) => (x.inert = false));
  }
});
document.addEventListener(
  'close',
  (e) => {
    if (e.target.id === 'dialog' && !e.target.open) {
      e.target.replaceChildren();
      modalKind = '';
      shade();
    }
  },
  true,
);
