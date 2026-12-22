'use strict';
// Settings dialog: admins only (API keys and app settings, admin.js). Other users never see it.
const KEY_MISSING = 'AIのキーが未設定です。管理者に連絡してください。';
const linkButton = (key, label, icon = '', style = 'outline') =>
  `<button type="button" class="btn ${style}" data-link="${esc(key)}">${icon ? ic(icon, 16) : ''}${esc(label)}</button>`;
const linkFooter = '<div class="linkFeedback" role="status" aria-live="polite"></div>';
const keysMissing = () => !(config.openai && config.claude);
let linkPage = '';
function linkMessage(msg, isError = false) {
  const area = $('.linkFeedback', dialog);
  if (!area) return;
  area.textContent = msg;
  area.classList.toggle('invalid', isError);
  if (msg) area.scrollIntoView({ block: 'nearest' });
}
function settings(tab = '', message = '') {
  if (!config.admin) return notify(KEY_MISSING, true);
  if (!adminTabs[tab]) tab = keysMissing() ? 'keys' : linkPage || 'admin';
  linkPage = tab;
  pop(
    '設定',
    `<div class="linkTabs sheettabs">${Object.entries(adminTabs)
      .map(
        ([id, title]) =>
          `<button type="button" class="${id === tab ? 'currentLink' : ''}" data-link="tab:${id}" aria-pressed="${id === tab}">${ic(id === 'keys' ? 'key-round' : 'settings-2', 20)}${esc(title)}</button>`,
      )
      .join('')}</div><section class="linkPanel">${tab === 'keys' ? keysPanel() : adminPanel()}</section>`,
    'settings',
  );
  dialog.classList.add('connections');
  loadAdminPanel(tab).catch((e) => linkMessage(e.message, true));
  if (message) linkMessage(message);
}
async function handleLink(el) {
  const [cmd, arg] = el.dataset.link.split(':');
  if (cmd === 'tab') return settings(arg);
  if (['saveKey', 'removeKey', 'dropKey', 'saveSettings'].includes(cmd)) return adminLink(cmd, arg);
}
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-link]');
  if (!el || el.disabled) return;
  const body = $('.modalbody', dialog);
  if (!body || body.getAttribute('aria-busy') === 'true') return;
  const wait = !el.dataset.link.startsWith('tab:');
  if (wait) {
    body.setAttribute('aria-busy', 'true');
    body.inert = true;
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
    body.inert = false;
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
