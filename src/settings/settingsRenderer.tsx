import { h, render } from 'preact';
import type { SettingsPanelState } from '../shared/ipcContracts';
import { PopupApp } from '../ux-revamp/popup/PopupApp';
import popupCss from '../ux-revamp/popup/popup.css?inline';

/* eslint-disable @typescript-eslint/no-explicit-any */
const api = (window as any).desktopApi;
/* eslint-enable @typescript-eslint/no-explicit-any */

const fields = {
  versionText: document.getElementById('version-text') as HTMLElement,
  updateStatus: document.getElementById('update-status') as HTMLElement,
  updateBadge: document.getElementById('update-badge') as HTMLElement,
  updateProgress: document.getElementById('update-progress') as HTMLElement,
  updateProgressBar: document.getElementById('update-progress-bar') as HTMLElement,
  updateAction: document.getElementById('update-action') as HTMLButtonElement,
  autoLaunch: document.getElementById('auto-launch') as HTMLInputElement,
  minimizeToTray: document.getElementById('minimize-to-tray') as HTMLInputElement,
  sleepBackground: document.getElementById('sleep-background') as HTMLInputElement,
  exclusiveService: document.getElementById('exclusive-service') as HTMLInputElement,
  blockSeen: document.getElementById('block-seen') as HTMLInputElement,
  blockTyping: document.getElementById('block-typing') as HTMLInputElement,
  clearCache: document.getElementById('clear-cache') as HTMLButtonElement,
  clearSession: document.getElementById('clear-session') as HTMLButtonElement,
  openUserData: document.getElementById('open-user-data') as HTMLButtonElement,
};

const optionMap = new Map<HTMLInputElement, string>([
  [fields.autoLaunch, 'autoLaunch'],
  [fields.minimizeToTray, 'minimizeToTray'],
  [fields.sleepBackground, 'sleepBackgroundProfiles'],
  [fields.exclusiveService, 'exclusiveService'],
  [fields.blockSeen, 'blockSeen'],
  [fields.blockTyping, 'blockTyping'],
]);

function renderState(state: Partial<SettingsPanelState> = {}): void {
  const settings = state.settings;
  const update = state.update;

  fields.versionText.textContent = `v${state.version || 'không rõ'}`;
  if (settings) {
    fields.autoLaunch.checked = !!settings.autoLaunch;
    fields.minimizeToTray.checked = !!settings.minimizeToTray;
    fields.sleepBackground.checked = !!settings.sleepBackgroundProfiles;
    fields.exclusiveService.checked = settings.exclusiveService !== false;
    fields.blockSeen.checked = !!settings.blockSeen;
    fields.blockTyping.checked = !!settings.blockTyping;
  }

  if (update?.downloading) {
    const percent = Math.max(0, Math.min(100, Number(update.percent) || 0));
    fields.updateStatus.textContent = `Đang tải bản cập nhật v${update.version || ''}...`;
    fields.updateBadge.textContent = `${Math.round(percent)}%`;
    fields.updateBadge.className = 'status-badge active';
    fields.updateProgress.hidden = false;
    fields.updateProgressBar.style.width = `${percent}%`;
    fields.updateAction.textContent = 'Đang tải';
    fields.updateAction.disabled = true;
  } else if (update?.downloaded) {
    fields.updateStatus.textContent = `Bản cập nhật v${update.version} đã tải xong.`;
    fields.updateBadge.textContent = 'Đã tải xong';
    fields.updateBadge.className = 'status-badge active';
    fields.updateAction.textContent = 'Cài ngay';
    fields.updateAction.disabled = false;
  } else if (update?.available) {
    fields.updateStatus.textContent = `Có bản cập nhật mới v${update.version}.`;
    fields.updateBadge.textContent = 'Có bản mới';
    fields.updateBadge.className = 'status-badge active';
    fields.updateAction.textContent = 'Tải bản cập nhật';
    fields.updateAction.disabled = false;
  } else if (update?.error) {
    fields.updateStatus.textContent = `Lỗi cập nhật: ${update.error}`;
    fields.updateBadge.textContent = 'Có lỗi';
    fields.updateBadge.className = 'status-badge error';
    fields.updateAction.textContent = 'Kiểm tra lại';
    fields.updateAction.disabled = false;
  } else {
    fields.updateStatus.textContent = 'Chưa có thông tin cập nhật mới.';
    fields.updateBadge.textContent = 'Sẵn sàng';
    fields.updateBadge.className = 'status-badge';
    fields.updateAction.textContent = 'Kiểm tra cập nhật';
    fields.updateAction.disabled = false;
  }

  if (!update?.downloading) {
    fields.updateProgress.hidden = true;
    fields.updateProgressBar.style.width = '0%';
  }
}

optionMap.forEach((key, input) => {
  input.addEventListener('change', async () => {
    renderState(await api.setOption(key, input.checked));
  });
});

fields.updateAction.addEventListener('click', async () => {
  fields.updateAction.disabled = true;
  try {
    await api.updateAction();
  } catch (error) {
    fields.updateStatus.textContent = `Lỗi cập nhật: ${
      error instanceof Error ? error.message : 'Không thể thực hiện cập nhật.'
    }`;
    fields.updateBadge.textContent = 'Có lỗi';
    fields.updateBadge.className = 'status-badge error';
    fields.updateAction.textContent = 'Kiểm tra lại';
    fields.updateAction.disabled = false;
  }
});

fields.clearCache.addEventListener('click', async () => {
  renderState(await api.clearCache(false));
});

fields.clearSession.addEventListener('click', async () => {
  renderState(await api.clearCache(true));
});

fields.openUserData.addEventListener('click', () => {
  void api.openUserData();
});

api.onSettingsStateUpdated(renderState);
fields.updateAction.disabled = true;
void api.getSettingsState().then(renderState);

// Tab switching
const tabBtns = document.querySelectorAll<HTMLButtonElement>('.tab-btn');
const tabPanels = document.querySelectorAll<HTMLElement>('.tab-panel');
tabBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.dataset.tab;
    tabBtns.forEach((b) => {
      const active = b.dataset.tab === target;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    tabPanels.forEach((p) => {
      p.classList.toggle('active', p.id === `tab-${target}`);
    });
  });
});

// Mount UX Revamp PopupApp inside Shadow DOM on Tab 2
const uxMount = document.getElementById('ux-revamp-mount');
if (uxMount) {
  const shadow = uxMount.attachShadow({ mode: 'open' });
  const styleEl = document.createElement('style');
  styleEl.textContent = `${popupCss}\n.popup-root { width: 100% !important; max-width: none !important; box-sizing: border-box; }`;
  shadow.appendChild(styleEl);
  const root = document.createElement('div');
  shadow.appendChild(root);
  render(h(PopupApp, { showOpenMessages: false }), root);
}
