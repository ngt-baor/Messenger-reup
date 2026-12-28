import type { ProfileRecord, ServiceType } from '../shared/serviceModel';
import {
  buildPartitionName,
  normalizeService,
  pickProfileIdForService as pickIdForService,
  profilesForService as filterProfilesForService,
  SERVICE_DISCORD,
  SERVICE_MESSENGER,
} from '../shared/serviceModel';

/* eslint-disable @typescript-eslint/no-explicit-any */
const api = (window as any).desktopApi;
/* eslint-enable @typescript-eslint/no-explicit-any */

const profilesList = document.getElementById('profiles-list') as HTMLElement;
const scrollUpBtn = document.getElementById('scroll-up') as HTMLButtonElement;
const scrollDownBtn = document.getElementById('scroll-down') as HTMLButtonElement;

let profiles: ProfileRecord[] = [];
const profileBadgeCounts: Record<string, number> = {};
let activeService: ServiceType = SERVICE_MESSENGER;
let activeProfileId: string | null = null;
let lastProfileByService: { messenger: string | null; discord: string | null } = {
  messenger: null,
  discord: null,
};
const lockSettings = {
  enabled: false,
  hasPinHash: false,
  timeout: 5,
};
let isDarkMode = true;

function profilesForService(service: ServiceType = activeService): ProfileRecord[] {
  return filterProfilesForService(profiles, service);
}

function pickProfileIdForService(service: ServiceType): string | null {
  return pickIdForService(profiles, service, lastProfileByService);
}

function saveProfiles(): void {
  void api.saveProfiles(profiles);
}

function updateServiceButtons(): void {
  const btnM = document.getElementById('btn-service-messenger');
  const btnD = document.getElementById('btn-service-discord');
  if (btnM) {
    btnM.classList.toggle('active', activeService === SERVICE_MESSENGER);
    btnM.setAttribute('aria-pressed', activeService === SERVICE_MESSENGER ? 'true' : 'false');
  }
  if (btnD) {
    btnD.classList.toggle('active', activeService === SERVICE_DISCORD);
    btnD.setAttribute('aria-pressed', activeService === SERVICE_DISCORD ? 'true' : 'false');
  }
  const addBtn = document.getElementById('btn-add-profile');
  if (addBtn) {
    addBtn.title =
      activeService === SERVICE_DISCORD ? 'Thêm tài khoản Discord' : 'Thêm tài khoản Messenger';
  }
}

function switchService(service: ServiceType): void {
  const next = normalizeService(service);
  if (next === activeService && profilesForService(next).some((p) => p.id === activeProfileId)) {
    updateServiceButtons();
    return;
  }
  activeService = next;
  const list = profilesForService(next);
  if (list.length === 0) {
    activeProfileId = null;
    renderSidebar();
    void api.setActiveService(next);
    api.setViewVisibility(false);
    return;
  }
  const id = pickProfileIdForService(next);
  if (id) switchProfile(id);
  else renderSidebar();
}

// ============================================================
//  SCROLL ARROWS & DRAG SCROLL
// ============================================================
function updateScrollArrows(): void {
  if (!profilesList) return;
  const canScrollUp = profilesList.scrollTop > 0;
  const canScrollDown =
    profilesList.scrollTop + profilesList.clientHeight < profilesList.scrollHeight - 1;
  scrollUpBtn.classList.toggle('visible', canScrollUp);
  scrollDownBtn.classList.toggle('visible', canScrollDown);
}

let scrollInterval: ReturnType<typeof setInterval> | null = null;
function startScrolling(direction: 'up' | 'down'): void {
  stopScrolling();
  const step = direction === 'up' ? -4 : 4;
  scrollInterval = setInterval(() => {
    profilesList.scrollTop += step;
    updateScrollArrows();
  }, 16);
}
function stopScrolling(): void {
  if (scrollInterval) {
    clearInterval(scrollInterval);
    scrollInterval = null;
  }
}

scrollUpBtn.addEventListener('mousedown', () => startScrolling('up'));
scrollUpBtn.addEventListener('mouseup', stopScrolling);
scrollUpBtn.addEventListener('mouseleave', stopScrolling);
scrollDownBtn.addEventListener('mousedown', () => startScrolling('down'));
scrollDownBtn.addEventListener('mouseup', stopScrolling);
scrollDownBtn.addEventListener('mouseleave', stopScrolling);
scrollUpBtn.addEventListener('click', () => {
  profilesList.scrollBy({ top: -50, behavior: 'smooth' });
  setTimeout(updateScrollArrows, 300);
});
scrollDownBtn.addEventListener('click', () => {
  profilesList.scrollBy({ top: 50, behavior: 'smooth' });
  setTimeout(updateScrollArrows, 300);
});

let isDragging = false;
let dragStartY = 0;
let dragScrollTop = 0;

profilesList.addEventListener('mousedown', (e) => {
  isDragging = true;
  dragStartY = e.clientY;
  dragScrollTop = profilesList.scrollTop;
  profilesList.classList.add('dragging');
});
document.addEventListener('mousemove', (e) => {
  if (!isDragging) return;
  e.preventDefault();
  profilesList.scrollTop = dragScrollTop + (dragStartY - e.clientY);
  updateScrollArrows();
});
document.addEventListener('mouseup', () => {
  if (isDragging) {
    isDragging = false;
    profilesList.classList.remove('dragging');
  }
});
profilesList.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    profilesList.scrollTop += e.deltaY > 0 ? 50 : -50;
    updateScrollArrows();
  },
  { passive: false },
);

new ResizeObserver(updateScrollArrows).observe(profilesList);

// ============================================================
//  RENDER SIDEBAR
// ============================================================
function updateProfileBadgeElement(badge: HTMLElement | null, count: number): void {
  if (!badge) return;
  badge.innerText = count > 9 ? '9+' : String(count);
  badge.style.display = count > 0 ? 'block' : 'none';
}

function renderSidebar(): void {
  profilesList.innerHTML = '';
  const visible = profilesForService(activeService);

  if (visible.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'profiles-empty';
    const label = activeService === SERVICE_DISCORD ? 'Discord' : 'Messenger';
    empty.innerHTML = `<strong>Chưa có nick ${label}</strong>Bấm + bên dưới để thêm và đăng nhập.`;
    profilesList.appendChild(empty);
  }

  visible.forEach((p) => {
    const btn = document.createElement('div');
    btn.className = `profile-btn ${p.id === activeProfileId ? 'active' : ''}`;
    btn.title = `${p.name} (Click phải để đổi tên/xóa)`;

    const span = document.createElement('span');
    span.innerText = p.name.charAt(0).toUpperCase();

    if (p.avatar) {
      const img = document.createElement('img');
      img.src = p.avatar.startsWith('http') ? p.avatar : `file://${p.avatar.replace(/\\/g, '/')}`;
      img.style.width = '100%';
      img.style.height = '100%';
      img.style.borderRadius = '50%';
      img.style.objectFit = 'cover';
      img.style.position = 'absolute';
      img.style.top = '0';
      img.style.left = '0';
      img.onerror = () => {
        const current = profiles.find((x) => x.id === p.id);
        if (current && current.avatar === p.avatar) {
          current.avatar = null;
          saveProfiles();
          renderSidebar();
        }
      };
      btn.appendChild(img);
      span.style.display = 'none';
    } else {
      btn.appendChild(span);
    }

    const badge = document.createElement('div');
    badge.className = 'badge';
    badge.id = `badge-${p.id}`;
    badge.innerText = '0';
    if (profileBadgeCounts[p.id] > 0) {
      updateProfileBadgeElement(badge, profileBadgeCounts[p.id]);
    }
    btn.appendChild(badge);

    btn.onclick = () => switchProfile(p.id);
    btn.oncontextmenu = () => openModal(p);
    profilesList.appendChild(btn);
  });

  setTimeout(updateScrollArrows, 50);
  updateServiceButtons();
}

function switchProfile(id: string): void {
  const p = profiles.find((x) => x.id === id);
  if (!p) return;
  activeProfileId = id;
  activeService = normalizeService(p.service);
  lastProfileByService[activeService] = id;
  renderSidebar();
  void api.switchProfile(p);
}

// ============================================================
//  PROFILE MODAL
// ============================================================
let editingProfile: ProfileRecord | null = null;
let tempAvatarPath: string | null = null;
const modalOverlay = document.getElementById('modal-overlay') as HTMLElement;
const modalTitle = document.getElementById('modal-title') as HTMLElement;
const nameInput = document.getElementById('profile-name-input') as HTMLInputElement;
const avatarPreview = document.getElementById('avatar-preview') as HTMLElement;
const avatarImg = document.getElementById('avatar-img') as HTMLImageElement;
const avatarLetter = document.getElementById('avatar-letter') as HTMLElement;

function closeProfileModal(beforeRestore?: (() => void) | null): void {
  modalOverlay.style.display = 'none';
  if (beforeRestore) beforeRestore();
  api.setViewVisibility(true);
}

function updateAvatarPreview(): void {
  if (tempAvatarPath) {
    avatarImg.src = tempAvatarPath.startsWith('http')
      ? tempAvatarPath
      : `file://${tempAvatarPath.replace(/\\/g, '/')}`;
    avatarImg.style.display = 'block';
    avatarLetter.style.display = 'none';
  } else {
    avatarImg.style.display = 'none';
    avatarLetter.style.display = 'block';
    avatarLetter.innerText = nameInput.value ? nameInput.value.charAt(0).toUpperCase() : '+';
  }
}

function openModal(profileToEdit: ProfileRecord | null = null): void {
  api.setViewVisibility(false);
  editingProfile = profileToEdit;
  tempAvatarPath = profileToEdit ? profileToEdit.avatar : null;
  const svcLabel = activeService === SERVICE_DISCORD ? 'Discord' : 'Messenger';
  modalTitle.innerText = profileToEdit
    ? `Chỉnh sửa tài khoản ${svcLabel}`
    : `Thêm tài khoản ${svcLabel}`;
  nameInput.value = profileToEdit ? profileToEdit.name : '';
  (document.getElementById('modal-delete') as HTMLElement).style.display = profileToEdit
    ? 'block'
    : 'none';
  (document.getElementById('modal-logout') as HTMLElement).style.display = profileToEdit
    ? 'flex'
    : 'none';

  updateAvatarPreview();
  modalOverlay.style.display = 'flex';
  nameInput.focus();
}

nameInput.addEventListener('input', updateAvatarPreview);

async function pickAvatar(): Promise<void> {
  const chosen = (await api.pickAvatarFile()) as string | null;
  if (chosen) {
    tempAvatarPath = chosen;
    updateAvatarPreview();
  }
}
avatarPreview.onclick = () => void pickAvatar();
document.getElementById('avatar-picker-text')?.addEventListener('click', () => void pickAvatar());

(document.getElementById('modal-delete') as HTMLElement).onclick = () => {
  if (!editingProfile) return;
  if (!confirm(`Bạn có chắc chắn muốn XÓA tài khoản [${editingProfile.name}]?`)) return;

  const sameService = profilesForService(editingProfile.service);
  if (sameService.length <= 1 && normalizeService(editingProfile.service) === SERVICE_MESSENGER) {
    alert('Phải có ít nhất 1 tài khoản Messenger!');
    return;
  }
  if (!(sameService.length <= 1 && normalizeService(editingProfile.service) === SERVICE_DISCORD)) {
    if (profiles.length <= 1) {
      alert('Phải có ít nhất 1 tài khoản!');
      return;
    }
  }

  const deletedService = normalizeService(editingProfile.service);
  const deletedId = editingProfile.id;
  profiles = profiles.filter((x) => x.id !== deletedId);
  saveProfiles();
  void api.deleteProfile(deletedId);

  if (activeProfileId === deletedId) {
    const nextId =
      pickProfileIdForService(deletedService) ||
      pickProfileIdForService(SERVICE_MESSENGER) ||
      (profiles[0] && profiles[0].id);
    if (nextId) switchProfile(nextId);
    else {
      activeProfileId = null;
      renderSidebar();
    }
  } else {
    renderSidebar();
  }
  closeProfileModal();
};

(document.getElementById('modal-cancel') as HTMLElement).onclick = () => closeProfileModal();

(document.getElementById('modal-save') as HTMLElement).onclick = () => {
  const name = nameInput.value.trim();
  if (!name) {
    alert('Vui lòng nhập tên tài khoản!');
    return;
  }

  if (editingProfile) {
    editingProfile.name = name;
    editingProfile.avatar = tempAvatarPath;
    if (!editingProfile.service) editingProfile.service = activeService;
  } else {
    const id = crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const service = normalizeService(activeService);
    const partition = buildPartitionName(id, service);
    const p: ProfileRecord = { id, name, avatar: tempAvatarPath, partition, service };
    void api.clearNewProfileSession(partition);
    profiles.push(p);
    activeProfileId = id;
    activeService = service;
  }

  saveProfiles();
  closeProfileModal(editingProfile ? renderSidebar : null);
  if (!editingProfile && activeProfileId) switchProfile(activeProfileId);
};

(document.getElementById('modal-logout') as HTMLElement).onclick = async () => {
  if (!editingProfile) return;
  const profileName = editingProfile.name;
  if (
    !confirm(
      `Bạn có chắc muốn ĐĂNG XUẤT tài khoản [${profileName}]?\n\nThao tác này sẽ xóa toàn bộ cookie/session và cho phép bạn đăng nhập lại tài khoản khác.`,
    )
  ) {
    return;
  }

  const logoutBtn = document.getElementById('modal-logout') as HTMLElement;
  logoutBtn.classList.add('loading');
  logoutBtn.innerHTML =
    '<svg viewBox="0 0 24 24" style="animation:spin 1s linear infinite"><path d="M23 4v6h-6"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg> Đang đăng xuất...';

  editingProfile.avatar = null;
  saveProfiles();

  const res = (await api.logoutProfile({
    id: editingProfile.id,
    name: editingProfile.name,
    partition: editingProfile.partition,
    service: normalizeService(editingProfile.service),
    avatar: null,
  })) as { success?: boolean };

  if (res?.success) {
    logoutBtn.innerHTML =
      '<svg viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg> Đã đăng xuất';
    logoutBtn.style.color = '#51cf66';
    logoutBtn.style.borderColor = '#51cf66';
    setTimeout(() => {
      closeProfileModal(() => {
        logoutBtn.classList.remove('loading');
        logoutBtn.style.color = '';
        logoutBtn.style.borderColor = '';
        renderSidebar();
      });
    }, 800);
  } else {
    logoutBtn.innerHTML =
      '<svg viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg> Lỗi, thử lại';
    logoutBtn.classList.remove('loading');
  }
};

(document.getElementById('btn-add-profile') as HTMLElement).onclick = () => openModal();

// ============================================================
//  RIGHT SIDEBAR TOOLBAR
// ============================================================
function applyThemeUi(skin?: string): void {
  document.body.className = isDarkMode ? 'dark-mode' : 'light-mode';
  if (skin === 'oled' && isDarkMode) {
    document.body.style.background = '#000000';
  } else {
    document.body.style.background = '';
  }
  (document.getElementById('icon-sun') as HTMLElement).style.display = isDarkMode
    ? 'none'
    : 'block';
  (document.getElementById('icon-moon') as HTMLElement).style.display = isDarkMode
    ? 'block'
    : 'none';
}

(document.getElementById('btn-dark-mode') as HTMLElement).onclick = () => {
  isDarkMode = !isDarkMode;
  applyThemeUi();
  api.setTheme(isDarkMode);
};
(document.getElementById('btn-zoom-in') as HTMLElement).onclick = () => api.zoomIn();
(document.getElementById('btn-zoom-out') as HTMLElement).onclick = () => api.zoomOut();
(document.getElementById('btn-fs') as HTMLElement).onclick = () => api.toggleFullscreen();
(document.getElementById('btn-pin') as HTMLElement).onclick = () => {
  const btn = document.getElementById('btn-pin') as HTMLElement;
  const isPinned = btn.style.opacity === '1';
  btn.style.opacity = isPinned ? '0.4' : '1';
  api.toggleAlwaysOnTop();
};
(document.getElementById('btn-reload') as HTMLElement).onclick = () => api.reloadPage();
(document.getElementById('btn-home') as HTMLElement).onclick = () => api.goHome();
(document.getElementById('btn-back') as HTMLElement).onclick = () => api.goBack();
(document.getElementById('btn-settings') as HTMLElement).onclick = () => api.openSettings();
(document.getElementById('btn-j2team') as HTMLElement).onclick = () =>
  api.openExternal(
    'https://chromewebstore.google.com/detail/j2team-security/hmlcjjclebjnfohgmgikjfnbmfkigocc',
  );

(document.getElementById('btn-lock') as HTMLElement).onclick = () => {
  if (lockSettings.enabled && lockSettings.hasPinHash) lockApp('verify');
  else lockApp('setup');
};
(document.getElementById('btn-lock') as HTMLElement).oncontextmenu = (e) => {
  e.preventDefault();
  openLockSettings();
};

// ============================================================
//  APP LOCK MODULE (delegates crypto to Main Process!)
// ============================================================
const lockScreen = document.getElementById('lock-screen') as HTMLElement;
const pinDotsContainer = document.getElementById('pin-dots') as HTMLElement;
const lockMessage = document.getElementById('lock-message') as HTMLElement;
const pinKeys = document.querySelectorAll<HTMLButtonElement>('.pin-key[data-key]');
const lockDisableBtn = document.getElementById('lock-disable-btn') as HTMLElement;

const lock = {
  mode: 'verify' as 'verify' | 'setup' | 'confirm',
  enteredPin: '',
  setupPin: '',
  wrongAttempts: 0,
  idleTimer: null as ReturnType<typeof setTimeout> | null,
  isLocked: false,
};

function setLockMessage(text: string, state = ''): void {
  lockMessage.textContent = text;
  lockMessage.className = `lock-subtitle${state ? ` ${state}` : ''}`;
}

function updatePinDots(): void {
  const dots = pinDotsContainer.querySelectorAll('.pin-dot');
  dots.forEach((dot, i) => {
    dot.classList.toggle('filled', i < lock.enteredPin.length);
  });
}

function lockApp(mode: 'verify' | 'setup' | 'confirm' = 'verify'): void {
  lock.mode = mode;
  lock.enteredPin = '';
  lock.setupPin = '';
  lock.isLocked = true;
  lockScreen.classList.add('active');
  api.setViewVisibility(false);
  updatePinDots();
  setLockMessage(mode === 'setup' ? 'Tạo mã PIN mới (4 số)' : 'Nhập mã PIN để mở khoá');
  lockDisableBtn.style.display = 'none';
}

function unlockApp(): void {
  lock.isLocked = false;
  lock.enteredPin = '';
  lock.wrongAttempts = 0;
  lockScreen.classList.remove('active');
  api.setViewVisibility(true);
  resetIdleTimer();
}

function handlePinKey(key: string): void {
  if (key === 'delete') {
    lock.enteredPin = lock.enteredPin.slice(0, -1);
    updatePinDots();
    return;
  }
  if (lock.enteredPin.length >= 4) return;
  lock.enteredPin += key;
  updatePinDots();
  if (lock.enteredPin.length === 4) {
    setTimeout(() => void handlePinComplete(), 200);
  }
}

async function handlePinComplete(): Promise<void> {
  if (lock.mode === 'setup') {
    lock.setupPin = lock.enteredPin;
    lock.enteredPin = '';
    lock.mode = 'confirm';
    setLockMessage('Xác nhận lại mã PIN');
    updatePinDots();
  } else if (lock.mode === 'confirm') {
    if (lock.enteredPin === lock.setupPin) {
      await api.setPin(lock.enteredPin);
      lockSettings.enabled = true;
      lockSettings.hasPinHash = true;
      setLockMessage('Đã thiết lập mã PIN', 'success');
      setTimeout(unlockApp, 700);
    } else {
      setLockMessage('Không khớp! Nhập lại từ đầu', 'error');
      pinDotsContainer.classList.add('shake');
      setTimeout(() => {
        pinDotsContainer.classList.remove('shake');
        lock.mode = 'setup';
        lock.enteredPin = '';
        lock.setupPin = '';
        setLockMessage('Tạo mã PIN mới (4 số)');
        updatePinDots();
      }, 600);
    }
  } else if (lock.mode === 'verify') {
    const res = (await api.verifyPin(lock.enteredPin)) as { valid: boolean };
    if (res?.valid) {
      setLockMessage('Đã mở khoá', 'success');
      setTimeout(unlockApp, 300);
    } else {
      lock.wrongAttempts++;
      setLockMessage(`Sai mã PIN! (${lock.wrongAttempts}/5)`, 'error');
      pinDotsContainer.classList.add('shake');
      lock.enteredPin = '';
      setTimeout(() => {
        pinDotsContainer.classList.remove('shake');
        updatePinDots();
      }, 500);
      if (lock.wrongAttempts >= 5) {
        setLockMessage('Quá 5 lần sai. Đợi 30 giây...', 'error');
        pinKeys.forEach((k) => (k.disabled = true));
        setTimeout(() => {
          lock.wrongAttempts = 0;
          setLockMessage('Nhập mã PIN để mở khoá');
          pinKeys.forEach((k) => (k.disabled = false));
        }, 30000);
      }
    }
  }
}

pinKeys.forEach((btn) => {
  btn.addEventListener('click', () => {
    const key = btn.getAttribute('data-key');
    if (key) handlePinKey(key);
  });
});

document.addEventListener('keydown', (e) => {
  if (!lock.isLocked) return;
  if (e.key >= '0' && e.key <= '9') handlePinKey(e.key);
  else if (e.key === 'Backspace') handlePinKey('delete');
});

lockDisableBtn.onclick = async () => {
  if (confirm('Bạn có chắc muốn tắt khoá ứng dụng?')) {
    await api.disableLock();
    lockSettings.enabled = false;
    lockSettings.hasPinHash = false;
    unlockApp();
  }
};

const lockSettingsOverlay = document.getElementById('lock-settings-overlay') as HTMLElement;
const lsToggle = document.getElementById('ls-toggle-lock') as HTMLElement;
const lsTimeout = document.getElementById('ls-timeout') as HTMLSelectElement;
const lsChangePin = document.getElementById('ls-change-pin') as HTMLElement;
const lsRemovePin = document.getElementById('ls-remove-pin') as HTMLElement;

function syncLockSettingsControls(): void {
  const enabled = lockSettings.enabled;
  lsToggle.classList.toggle('on', enabled);
  lsChangePin.style.display = enabled ? 'block' : 'none';
  lsRemovePin.style.display = enabled ? 'block' : 'none';
}

function closeLockSettings(): void {
  lockSettingsOverlay.style.display = 'none';
  api.setViewVisibility(true);
}

function openLockSettings(): void {
  syncLockSettingsControls();
  lsTimeout.value = String(lockSettings.timeout || 5);
  lockSettingsOverlay.style.display = 'flex';
  api.setViewVisibility(false);
}

lsToggle.onclick = async () => {
  if (!lockSettings.enabled) {
    lockSettingsOverlay.style.display = 'none';
    lockApp('setup');
  } else {
    await api.disableLock();
    lockSettings.enabled = false;
    lockSettings.hasPinHash = false;
    syncLockSettingsControls();
    resetIdleTimer();
  }
};

lsTimeout.onchange = async () => {
  const t = parseInt(lsTimeout.value, 10);
  lockSettings.timeout = t;
  await api.setLockTimeout(t);
  resetIdleTimer();
};

lsChangePin.onclick = () => {
  lockSettingsOverlay.style.display = 'none';
  lockApp('setup');
};

lsRemovePin.onclick = async () => {
  if (confirm('Xoá mã PIN? Khoá ứng dụng sẽ bị tắt.')) {
    await api.disableLock();
    lockSettings.enabled = false;
    lockSettings.hasPinHash = false;
    closeLockSettings();
    lsToggle.classList.remove('on');
    resetIdleTimer();
  }
};

(document.getElementById('ls-close') as HTMLElement).onclick = () => closeLockSettings();

function resetIdleTimer(): void {
  if (lock.idleTimer) clearTimeout(lock.idleTimer);
  if (lockSettings.enabled && lockSettings.timeout > 0) {
    lock.idleTimer = setTimeout(
      () => {
        if (lockSettings.enabled && !lock.isLocked) lockApp('verify');
      },
      lockSettings.timeout * 60 * 1000,
    );
  }
}

['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'].forEach((evt) => {
  document.addEventListener(
    evt,
    () => {
      if (!lock.isLocked) resetIdleTimer();
    },
    { passive: true },
  );
});

// ============================================================
//  DOWNLOAD MANAGER MODULE
// ============================================================
interface DlItem {
  id: number;
  filename: string;
  savePath: string;
  total: number;
  received: number;
  state: string;
  done: boolean;
}

const dlPanel = document.getElementById('download-panel') as HTMLElement;
const dlList = document.getElementById('dl-list') as HTMLElement;
const dlCount = document.getElementById('dl-count') as HTMLElement;
const dlEmpty = document.getElementById('dl-empty') as HTMLElement;
const dlToast = document.getElementById('dl-toast') as HTMLElement;
const downloads: DlItem[] = [];
let dlPanelOpen = false;

function setDownloadPanelOpen(open: boolean): void {
  dlPanelOpen = open;
  dlPanel.style.display = dlPanelOpen ? 'flex' : 'none';
}

(document.getElementById('btn-download') as HTMLElement).onclick = () =>
  setDownloadPanelOpen(!dlPanelOpen);
(document.getElementById('dl-close') as HTMLElement).onclick = () => setDownloadPanelOpen(false);
document.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  if (
    dlPanelOpen &&
    !dlPanel.contains(target) &&
    target.id !== 'btn-download' &&
    !target.closest('#btn-download')
  ) {
    setDownloadPanelOpen(false);
  }
});

function formatBytes(bytes: number): string {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function getDownloadPercent(dl: DlItem): number {
  return dl.total > 0 ? Math.round((dl.received / dl.total) * 100) : 0;
}

function getFileTypeLabel(filename: string): string {
  const ext = (filename.split('.').pop() || '').toLowerCase();
  if (!ext || ext === filename.toLowerCase()) return 'FILE';
  return ext.slice(0, 4).toUpperCase();
}

function showDlToast(prefix: string, filename = ''): void {
  dlToast.textContent = prefix;
  if (filename) {
    const name = document.createElement('b');
    name.textContent = filename;
    dlToast.appendChild(name);
  }
  dlToast.classList.add('show');
  setTimeout(() => dlToast.classList.remove('show'), 3000);
}

function createDownloadActionButton(
  title: string,
  svgMarkup: string,
  onClick: () => void,
): HTMLButtonElement {
  const button = document.createElement('button');
  button.className = 'dl-action-btn';
  button.title = title;
  button.innerHTML = svgMarkup;
  button.addEventListener('click', onClick);
  return button;
}

function renderDownloads(): void {
  dlCount.textContent = String(downloads.length);
  dlCount.style.display = downloads.length > 0 ? 'inline' : 'none';
  dlEmpty.style.display = downloads.length === 0 ? 'block' : 'none';
  dlList.querySelectorAll('.dl-item').forEach((el) => el.remove());

  [...downloads].reverse().forEach((dl) => {
    const item = document.createElement('div');
    item.className = 'dl-item';
    item.id = `dl-item-${dl.id}`;

    const pct = getDownloadPercent(dl);
    const iconClass = dl.done ? (dl.state === 'completed' ? 'dl-done' : 'dl-error') : '';
    const statusText = dl.done
      ? dl.state === 'completed'
        ? 'Hoàn tất'
        : dl.state === 'cancelled'
          ? 'Đã huỷ'
          : 'Lỗi'
      : dl.state === 'interrupted'
        ? 'Tạm dừng'
        : `${pct}%`;
    const sizeText =
      dl.total > 0
        ? `${formatBytes(dl.received)} / ${formatBytes(dl.total)}`
        : dl.received > 0
          ? formatBytes(dl.received)
          : 'Đang tải...';

    item.innerHTML = `
      <div class="dl-icon ${iconClass}"></div>
      <div class="dl-info">
        <div class="dl-filename"></div>
        <div class="dl-meta"><span></span><span>·</span><span></span></div>
        ${!dl.done ? '<div class="dl-progress-bar"><div class="dl-progress-fill"></div></div>' : ''}
      </div>
      <div class="dl-actions"></div>`;

    (item.querySelector('.dl-icon') as HTMLElement).textContent = getFileTypeLabel(dl.filename);
    const filenameEl = item.querySelector('.dl-filename') as HTMLElement;
    filenameEl.textContent = dl.filename;
    filenameEl.setAttribute('title', dl.filename);

    const metaSpans = item.querySelectorAll('.dl-meta span');
    metaSpans[0].textContent = statusText;
    metaSpans[2].textContent = sizeText;

    const progressFill = item.querySelector('.dl-progress-fill') as HTMLElement | null;
    if (progressFill) progressFill.style.width = `${pct}%`;

    const actions = item.querySelector('.dl-actions') as HTMLElement;
    if (dl.done && dl.state === 'completed') {
      actions.append(
        createDownloadActionButton(
          'Mở file',
          '<svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
          () => api.openDownloadFile(dl.savePath),
        ),
        createDownloadActionButton(
          'Mở thư mục',
          '<svg viewBox="0 0 24 24"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
          () => api.openDownloadFolder(dl.savePath),
        ),
      );
    } else if (!dl.done) {
      actions.append(
        createDownloadActionButton(
          'Huỷ',
          '<svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
          () => api.cancelDownload(dl.id),
        ),
      );
    }
    dlList.insertBefore(item, dlEmpty);
  });
}

// ============================================================
//  UPDATE PROGRESS OVERLAY
// ============================================================
const updateProgressOverlay = document.getElementById('update-progress-overlay') as HTMLElement;
const updateProgressHeading = document.getElementById('update-progress-heading') as HTMLElement;
const updateProgressStatus = document.getElementById('update-progress-status') as HTMLElement;
const updateProgressDetail = document.getElementById('update-progress-detail') as HTMLElement;
const updateProgressPercent = document.getElementById('update-progress-percent') as HTMLElement;
const updateProgressTrack = document.getElementById('update-progress-track') as HTMLElement;
const updateProgressFill = document.getElementById('update-progress-fill') as HTMLElement;
const updateProgressClose = document.getElementById('update-progress-close') as HTMLElement;
const updateInstallNow = document.getElementById('update-install-now') as HTMLElement;
const updateInstallLater = document.getElementById('update-install-later') as HTMLElement;
const updateReleaseNotes = document.getElementById('update-release-notes') as HTMLElement;

updateProgressClose.addEventListener('click', () => api.closeUpdateProgress());
updateInstallNow.addEventListener('click', () => api.installUpdateNow());
updateInstallLater.addEventListener('click', () => api.installUpdateLater());

// ============================================================
//  IPC EVENT SUBSCRIPTIONS & BOOTSTRAP
// ============================================================
api.onProfileBadge(({ id, count }: { id: string; count: number }) => {
  const badge = document.getElementById(`badge-${id}`);
  updateProfileBadgeElement(badge, count);
  profileBadgeCounts[id] = count || 0;
  const totalCount = Object.values(profileBadgeCounts).reduce((a, b) => a + b, 0);
  api.updateBadge(totalCount);
});

api.onProfileAvatar(({ id, avatarUrl }: { id: string; avatarUrl: string }) => {
  const p = profiles.find((x) => x.id === id);
  if (p) {
    const isAutoAvatar = !p.avatar || p.avatar.startsWith('http');
    if (isAutoAvatar && p.avatar !== avatarUrl) {
      p.avatar = avatarUrl;
      saveProfiles();
      renderSidebar();
    }
  }
});

api.onUxSettingsChanged((ux: { skin?: string }) => {
  applyThemeUi(ux?.skin);
});

api.onDownloadStarted(
  (data: { id: number; filename: string; savePath: string; total: number }) => {
    downloads.push({
      id: data.id,
      filename: data.filename,
      savePath: data.savePath,
      total: data.total,
      received: 0,
      state: 'progressing',
      done: false,
    });
    renderDownloads();
    if (!dlPanelOpen) setDownloadPanelOpen(true);
    showDlToast('Bắt đầu tải: ', data.filename);
  },
);

api.onDownloadProgress(
  (data: { id: number; received: number; total: number; state: string }) => {
    const dl = downloads.find((d) => d.id === data.id);
    if (dl) {
      dl.received = data.received;
      dl.total = data.total || dl.total;
      dl.state = data.state;
      const fill = document.querySelector<HTMLElement>(`#dl-item-${dl.id} .dl-progress-fill`);
      const pct = getDownloadPercent(dl);
      if (fill) {
        fill.style.width = `${pct}%`;
        const metaSpans = document.querySelectorAll(`#dl-item-${dl.id} .dl-meta span`);
        if (metaSpans[0]) metaSpans[0].textContent = `${pct}%`;
        if (metaSpans[2])
          metaSpans[2].textContent = `${formatBytes(dl.received)} / ${formatBytes(dl.total)}`;
      }
    }
  },
);

api.onDownloadDone(
  (data: { id: number; state: string; savePath: string; filename: string }) => {
    const dl = downloads.find((d) => d.id === data.id);
    if (dl) {
      dl.done = true;
      dl.state = data.state;
      dl.savePath = data.savePath || dl.savePath;
      renderDownloads();
      showDlToast(
        data.state === 'completed' ? 'Đã tải xong: ' : 'Tải thất bại: ',
        data.filename,
      );
    }
  },
);

api.onUpdateProgress((state: Record<string, any>) => {
  if (!state.visible) {
    updateProgressOverlay.classList.remove('visible');
    updateProgressOverlay.setAttribute('aria-hidden', 'true');
    return;
  }
  updateProgressOverlay.classList.add('visible');
  updateProgressOverlay.setAttribute('aria-hidden', 'false');
  updateProgressHeading.textContent = state.version
    ? `Đang cập nhật Messenger ${state.version}`
    : 'Đang cập nhật Messenger';

  const hasPercent = Number.isFinite(state.percent);
  const percent = hasPercent ? Math.max(0, Math.min(100, Math.round(state.percent))) : 0;

  updateProgressTrack.classList.toggle('indeterminate', !hasPercent && state.phase !== 'error');
  updateProgressFill.style.width = hasPercent ? `${percent}%` : '0';
  updateProgressPercent.textContent =
    state.phase === 'error' ? 'Lỗi' : hasPercent ? `${percent}%` : '...';
  updateProgressClose.classList.toggle('visible', state.phase === 'error');
  updateInstallNow.classList.toggle('visible', state.phase === 'downloaded');
  updateInstallLater.classList.toggle('visible', state.phase === 'downloaded');
  updateReleaseNotes.textContent = state.releaseNotes || '';
  updateReleaseNotes.classList.toggle('visible', !!state.releaseNotes);

  if (state.phase === 'downloading') {
    updateProgressStatus.textContent = 'Đang tải bản cập nhật...';
    if (state.total > 0) {
      const speed =
        state.bytesPerSecond > 0 ? ` · ${formatBytes(state.bytesPerSecond)}/s` : '';
      updateProgressDetail.textContent = `${formatBytes(state.transferred || 0)} / ${formatBytes(state.total)}${speed}`;
    } else {
      updateProgressDetail.textContent = 'Đang kết nối...';
    }
  } else if (state.phase === 'downloaded') {
    updateProgressStatus.textContent = 'Đã tải xong bản cập nhật';
    updateProgressDetail.textContent = 'Sẵn sàng cài đặt';
  } else if (state.phase === 'installing') {
    updateProgressStatus.textContent = 'Đang khởi động trình cài đặt...';
    updateProgressDetail.textContent = 'Messenger sẽ tự khởi động lại';
  } else if (state.phase === 'error') {
    updateProgressStatus.textContent = 'Không thể cập nhật Messenger';
    updateProgressDetail.textContent = state.message || 'Vui lòng thử lại sau.';
  } else {
    updateProgressStatus.textContent = 'Đang chuẩn bị cập nhật...';
    updateProgressDetail.textContent = 'Đang kết nối...';
  }
});

async function bootstrap(): Promise<void> {
  const init = (await api.getInitState()) as {
    settings: any;
    profiles: ProfileRecord[];
    uxSettings: { skin?: string };
  };
  profiles = init.profiles || [];
  const boot = init.settings || {};
  isDarkMode = boot.isDarkMode !== false;
  activeService = normalizeService(boot.activeService);
  lastProfileByService = {
    messenger: boot.lastProfileByService?.messenger || null,
    discord: boot.lastProfileByService?.discord || null,
  };
  lockSettings.enabled = !!boot.appLockEnabled;
  lockSettings.hasPinHash = !!boot.hasPinHash;
  lockSettings.timeout = boot.appLockTimeout ?? 5;

  applyThemeUi(init.uxSettings?.skin);
  if (boot.alwaysOnTop) {
    (document.getElementById('btn-pin') as HTMLElement).style.opacity = '1';
  }

  (document.getElementById('btn-service-messenger') as HTMLElement).onclick = () =>
    switchService(SERVICE_MESSENGER);
  (document.getElementById('btn-service-discord') as HTMLElement).onclick = () =>
    switchService(SERVICE_DISCORD);

  activeProfileId = pickProfileIdForService(activeService) || profiles[0]?.id || null;
  if (activeProfileId) {
    switchProfile(activeProfileId);
  } else {
    renderSidebar();
  }

  if (lockSettings.enabled && lockSettings.hasPinHash) {
    lockApp('verify');
  }
  resetIdleTimer();
}

void bootstrap();
