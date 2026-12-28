import { h, render, type FunctionComponent } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { SettingsPanelState } from '../shared/ipcContracts';
import {
  clearLeftSidebarBg,
  clearRightSidebarBg,
  DEFAULT_SETTINGS,
  getDefaultSettings,
  getLeftSidebarBg,
  getRightSidebarBg,
  normalizeIdleSeconds,
  prefersReducedMotion,
  saveLeftSidebarBg,
  saveRightSidebarBg,
  saveSettings,
  SKIN_IDS,
  subscribeLeftSidebarBg,
  subscribeRightSidebarBg,
  subscribeSettings,
  type HoverIntensity,
  type PolishSettings,
  type PrivacyMode,
  type ReadingWidthMode,
  type SidebarBackground,
  type SkinId,
  type TopBarMode,
} from '../shared/settings';
import { ConfirmMotionModal } from '../ux-revamp/popup/ConfirmMotionModal';
import { ImageCropModal } from '../ux-revamp/popup/ImageCropModal';
import popupCss from '../ux-revamp/popup/popup.css?inline';

/* eslint-disable @typescript-eslint/no-explicit-any */
const api = (window as any).desktopApi;
/* eslint-enable @typescript-eslint/no-explicit-any */

type SettingsTab = 'system' | 'privacy' | 'appearance' | 'chat';
type SidebarSide = 'left' | 'right';
type MotionKey = 'chatRowHover' | 'chatRowPress' | 'moreAnimation';

const SKIN_LABELS: Record<SkinId, string> = {
  'native-plus': 'Mặc định (Native+)',
  oled: 'Đen OLED',
  midnight: 'Xanh Đêm (Midnight)',
  graphite: 'Xám Than (Graphite)',
  mocha: 'Nâu Ấm (Mocha)',
};

const Switch: FunctionComponent<{
  id?: string;
  checked: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  onChange: (next: boolean) => void;
}> = ({ id, checked, disabled, ariaLabel, onChange }) => (
  <label class="switch">
    <input
      id={id}
      type="checkbox"
      checked={checked}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(e) => onChange((e.currentTarget as HTMLInputElement).checked)}
    />
    <span class="switch-track" aria-hidden="true" />
  </label>
);

const SettingsApp: FunctionComponent = () => {
  const [activeTab, setActiveTab] = useState<SettingsTab>('system');
  const [query, setQuery] = useState('');
  const [panelState, setPanelState] = useState<SettingsPanelState | null>(null);
  const [ux, setUx] = useState<PolishSettings>(getDefaultSettings);
  const [leftBg, setLeftBg] = useState<SidebarBackground | null>(null);
  const [rightBg, setRightBg] = useState<SidebarBackground | null>(null);
  const [idleDraft, setIdleDraft] = useState(String(DEFAULT_SETTINGS.privacyIdleSeconds));
  const [pendingCrop, setPendingCrop] = useState<{ side: SidebarSide; src: string } | null>(null);
  const [pendingMotion, setPendingMotion] = useState<{ key: MotionKey; label: string } | null>(
    null,
  );
  const [updateBusy, setUpdateBusy] = useState(false);

  const leftFileRef = useRef<HTMLInputElement | null>(null);
  const rightFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setIdleDraft(String(ux.privacyIdleSeconds));
  }, [ux.privacyIdleSeconds]);

  useEffect(() => {
    let active = true;
    void api.getSettingsState().then((st: SettingsPanelState) => {
      if (!active) return;
      setPanelState(st);
      if (st?.uxSettings) setUx(st.uxSettings);
    });
    void Promise.all([getLeftSidebarBg(), getRightSidebarBg()]).then(([l, r]) => {
      if (!active) return;
      setLeftBg(l);
      setRightBg(r);
    });

    const unsubState = api.onSettingsStateUpdated((st: SettingsPanelState) => {
      if (!active) return;
      setPanelState(st);
      if (st?.uxSettings) setUx(st.uxSettings);
    });
    const unsubUx = subscribeSettings((next) => active && setUx(next));
    const unsubL = subscribeLeftSidebarBg((bg) => active && setLeftBg(bg));
    const unsubR = subscribeRightSidebarBg((bg) => active && setRightBg(bg));

    return () => {
      active = false;
      unsubState?.();
      unsubUx();
      unsubL();
      unsubR();
    };
  }, []);

  const setSystemOption = async (key: string, value: boolean) => {
    const next = (await api.setOption(key, value)) as SettingsPanelState;
    setPanelState(next);
  };

  const updateUx = (patch: Partial<PolishSettings>) => {
    setUx((prev) => ({ ...prev, ...patch }));
    void saveSettings(patch);
  };

  const changeMotion = (key: MotionKey, label: string, next: boolean) => {
    if (next && prefersReducedMotion()) {
      setPendingMotion({ key, label });
      return;
    }
    updateUx({ [key]: next });
  };

  const commitIdleSeconds = (raw: string) => {
    const parsed = raw.trim() === '' ? DEFAULT_SETTINGS.privacyIdleSeconds : Number(raw);
    const normalized = normalizeIdleSeconds(parsed);
    setIdleDraft(String(normalized));
    if (normalized !== ux.privacyIdleSeconds) {
      updateUx({ privacyIdleSeconds: normalized });
    }
  };

  const handleFileChange = (side: SidebarSide) => (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPendingCrop({ side, src: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleApplyCrop = async (bg: SidebarBackground) => {
    if (!pendingCrop) return;
    const { side } = pendingCrop;
    setPendingCrop(null);
    if (side === 'left') {
      setLeftBg(bg);
      await saveLeftSidebarBg(bg);
    } else {
      setRightBg(bg);
      await saveRightSidebarBg(bg);
    }
  };

  const handleRemoveBg = async (side: SidebarSide) => {
    if (side === 'left') {
      setLeftBg(null);
      await clearLeftSidebarBg();
    } else {
      setRightBg(null);
      await clearRightSidebarBg();
    }
  };

  const handleQuickBgAdjust = (side: SidebarSide, patch: Partial<SidebarBackground>) => {
    const curr = side === 'left' ? leftBg : rightBg;
    if (!curr) return;
    const next = { ...curr, ...patch };
    if (side === 'left') {
      setLeftBg(next);
      void saveLeftSidebarBg(next);
    } else {
      setRightBg(next);
      void saveRightSidebarBg(next);
    }
  };

  const sys = panelState?.settings;
  const upd = panelState?.update;
  const normQuery = query.trim().toLowerCase();
  const matches = useMemo(
    () => (text: string) => !normQuery || text.toLowerCase().includes(normQuery),
    [normQuery],
  );

  if (pendingCrop) {
    return (
      <div class="crop-modal-host">
        <style>{popupCss}</style>
        <ImageCropModal
          title={pendingCrop.side === 'left' ? 'Cắt ảnh nền thanh trái' : 'Cắt ảnh nền thanh phải'}
          imageSrc={pendingCrop.src}
          initialDim={(pendingCrop.side === 'left' ? leftBg?.dimOpacity : rightBg?.dimOpacity) ?? 0.4}
          initialBlur={(pendingCrop.side === 'left' ? leftBg?.blurPx : rightBg?.blurPx) ?? 0}
          onCancel={() => setPendingCrop(null)}
          onApply={handleApplyCrop}
        />
      </div>
    );
  }

  let updateStatusText = 'Kiểm tra bản phát hành mới từ GitHub Releases.';
  let updateBadgeText = 'Sẵn sàng';
  let updateBadgeClass = 'badge-status';
  let updateBtnText = 'Kiểm tra cập nhật';
  let updateDisabled = updateBusy;

  if (upd?.downloading) {
    const pct = Math.max(0, Math.min(100, Math.round(Number(upd.percent) || 0)));
    updateStatusText = `Đang tải bản cập nhật v${upd.version || ''}...`;
    updateBadgeText = `${pct}%`;
    updateBadgeClass = 'badge-status active';
    updateBtnText = 'Đang tải';
    updateDisabled = true;
  } else if (upd?.downloaded) {
    updateStatusText = `Bản cập nhật v${upd.version} đã tải xong.`;
    updateBadgeText = 'Đã tải xong';
    updateBadgeClass = 'badge-status active';
    updateBtnText = 'Cài ngay';
  } else if (upd?.available) {
    updateStatusText = `Có bản cập nhật mới v${upd.version}.`;
    updateBadgeText = 'Có bản mới';
    updateBadgeClass = 'badge-status active';
    updateBtnText = 'Tải bản cập nhật';
  } else if (upd?.error) {
    updateStatusText = `Lỗi cập nhật: ${upd.error}`;
    updateBadgeText = 'Có lỗi';
    updateBadgeClass = 'badge-status error';
    updateBtnText = 'Kiểm tra lại';
  }

  const showSystem = activeTab === 'system' || !!normQuery;
  const showPrivacy = activeTab === 'privacy' || !!normQuery;
  const showAppearance = activeTab === 'appearance' || !!normQuery;
  const showChat = activeTab === 'chat' || !!normQuery;
  const uxDisabled = !ux.enabled;

  return (
    <div class="settings-layout">
      <aside class="sidebar">
        <div class="brand">
          <div class="brand-icon">M</div>
          <div class="brand-text">
            <h1>Cài đặt</h1>
            <span>Messenger + Discord</span>
          </div>
        </div>

        <label class="search-box">
          <svg viewBox="0 0 24 24">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="search"
            class="search-input"
            placeholder="Tìm cài đặt..."
            value={query}
            onInput={(e) => setQuery((e.currentTarget as HTMLInputElement).value)}
          />
        </label>

        <nav class="nav-list" role="tablist">
          <button
            type="button"
            class={`nav-item ${activeTab === 'system' && !normQuery ? 'active' : ''}`}
            data-tab="system"
            onClick={() => {
              setQuery('');
              setActiveTab('system');
            }}
          >
            <svg viewBox="0 0 24 24">
              <rect x="2" y="3" width="20" height="14" rx="2" />
              <path d="M8 21h8M12 17v4" />
            </svg>
            <span>Hệ thống</span>
          </button>

          <button
            type="button"
            class={`nav-item ${activeTab === 'privacy' && !normQuery ? 'active' : ''}`}
            data-tab="privacy"
            onClick={() => {
              setQuery('');
              setActiveTab('privacy');
            }}
          >
            <svg viewBox="0 0 24 24">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
            <span>Quyền riêng tư</span>
          </button>

          <button
            type="button"
            class={`nav-item ${activeTab === 'appearance' && !normQuery ? 'active' : ''}`}
            data-tab="appearance"
            onClick={() => {
              setQuery('');
              setActiveTab('appearance');
            }}
          >
            <svg viewBox="0 0 24 24">
              <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
              <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
              <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
              <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
              <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
            </svg>
            <span>Giao diện &amp; Hình nền</span>
          </button>

          <button
            type="button"
            class={`nav-item ${activeTab === 'chat' && !normQuery ? 'active' : ''}`}
            data-tab="chat"
            onClick={() => {
              setQuery('');
              setActiveTab('chat');
            }}
          >
            <svg viewBox="0 0 24 24">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            <span>Nhắn tin &amp; Hiệu ứng</span>
          </button>
        </nav>

        <div class="sidebar-footer">
          <span>Phiên bản</span>
          <span id="version-text" class="ver-pill">
            v{panelState?.version || '...'}
          </span>
        </div>
      </aside>

      <main class="content">
        {/* TAB 1: HỆ THỐNG */}
        {showSystem && (
          <section id="panel-system" style="display:flex;flex-direction:column;gap:16px;">
            <div class="page-header">
              <div>
                <h2>Hệ thống &amp; Dữ liệu</h2>
                <p>Quản lý khởi động, bộ nhớ RAM, cập nhật và dữ liệu cục bộ.</p>
              </div>
            </div>

            {(matches('Khởi động cùng Windows') ||
              matches('Thu nhỏ xuống Tray') ||
              matches('Giảm RAM') ||
              matches('Chỉ chạy 1 dịch vụ')) && (
              <div class="card">
                <div class="card-title">Ứng dụng &amp; Hiệu năng</div>
                {matches('Khởi động cùng Windows') && (
                  <div class="row">
                    <div class="row-copy">
                      <strong>Khởi động cùng Windows</strong>
                      <small>Tự động mở Messenger khi đăng nhập vào máy tính.</small>
                    </div>
                    <Switch
                      id="auto-launch"
                      checked={!!sys?.autoLaunch}
                      onChange={(v) => void setSystemOption('autoLaunch', v)}
                    />
                  </div>
                )}
                {matches('Thu nhỏ xuống Tray') && (
                  <div class="row">
                    <div class="row-copy">
                      <strong>Thu nhỏ xuống Tray khi đóng</strong>
                      <small>Giữ ứng dụng chạy nền ở khay hệ thống để nhận thông báo.</small>
                    </div>
                    <Switch
                      id="minimize-to-tray"
                      checked={!!sys?.minimizeToTray}
                      onChange={(v) => void setSystemOption('minimizeToTray', v)}
                    />
                  </div>
                )}
                {matches('Giảm RAM profile nền') && (
                  <div class="row">
                    <div class="row-copy">
                      <strong>Giảm RAM profile nền</strong>
                      <small>Tạm ngủ các tài khoản không mở sau 10 phút để tiết kiệm bộ nhớ.</small>
                    </div>
                    <Switch
                      id="sleep-background"
                      checked={!!sys?.sleepBackgroundProfiles}
                      onChange={(v) => void setSystemOption('sleepBackgroundProfiles', v)}
                    />
                  </div>
                )}
                {matches('Chỉ chạy 1 dịch vụ Exclusive') && (
                  <div class="row">
                    <div class="row-copy">
                      <strong>Chỉ chạy 1 dịch vụ (Exclusive)</strong>
                      <small>Đổi Messenger ↔ Discord sẽ đóng view dịch vụ kia, vẫn giữ đăng nhập.</small>
                    </div>
                    <Switch
                      id="exclusive-service"
                      checked={sys?.exclusiveService !== false}
                      onChange={(v) => void setSystemOption('exclusiveService', v)}
                    />
                  </div>
                )}
              </div>
            )}

            {(matches('Cập nhật') || matches('Dọn cache') || matches('thư mục dữ liệu')) && (
              <div class="card">
                <div class="card-title">Cập nhật &amp; Dữ liệu</div>
                <div class="row">
                  <div class="row-copy">
                    <strong>Phiên bản hiện tại: v{panelState?.version || '...'}</strong>
                    <small id="update-status">{updateStatusText}</small>
                  </div>
                  <div style="display:flex;align-items:center;gap:10px;">
                    <span id="update-badge" class={updateBadgeClass}>
                      {updateBadgeText}
                    </span>
                    <button
                      id="update-action"
                      type="button"
                      class="btn btn-primary"
                      disabled={updateDisabled}
                      onClick={async () => {
                        setUpdateBusy(true);
                        try {
                          await api.updateAction();
                        } finally {
                          setUpdateBusy(false);
                        }
                      }}
                    >
                      {updateBtnText}
                    </button>
                  </div>
                </div>
                {upd?.downloading && (
                  <div class="progress-track">
                    <span style={`width:${Math.max(0, Math.min(100, Number(upd.percent) || 0))}%`} />
                  </div>
                )}
                <div class="btn-row">
                  <button
                    id="open-user-data"
                    type="button"
                    class="btn"
                    onClick={() => void api.openUserData()}
                  >
                    Mở thư mục dữ liệu
                  </button>
                  <button
                    id="clear-cache"
                    type="button"
                    class="btn"
                    onClick={() => void api.clearCache(false)}
                  >
                    Dọn cache tạm
                  </button>
                  <button
                    id="clear-session"
                    type="button"
                    class="btn btn-danger"
                    style="margin-left:auto;"
                    onClick={() => void api.clearCache(true)}
                  >
                    Xóa cache &amp; đăng xuất tất cả
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB 2: QUYỀN RIÊNG TƯ */}
        {showPrivacy && (
          <section id="panel-privacy" style="display:flex;flex-direction:column;gap:16px;">
            <div class="page-header">
              <div>
                <h2>Quyền riêng tư (Messenger)</h2>
                <p>Bảo vệ trạng thái hoạt động mạng và che mờ màn hình khi rời máy.</p>
              </div>
            </div>

            {(matches('Đã xem') || matches('Đang nhập')) && (
              <div class="card">
                <div class="card-title">Chặn tín hiệu mạng</div>
                {matches('Chặn trạng thái Đã xem') && (
                  <div class="row">
                    <div class="row-copy">
                      <strong>Chặn trạng thái &quot;Đã xem&quot;</strong>
                      <small>Ngăn gửi xác nhận đã đọc qua HTTP, WebSocket và Worker.</small>
                    </div>
                    <Switch
                      id="block-seen"
                      checked={!!sys?.blockSeen}
                      onChange={(v) => void setSystemOption('blockSeen', v)}
                    />
                  </div>
                )}
                {matches('Chặn trạng thái Đang nhập') && (
                  <div class="row">
                    <div class="row-copy">
                      <strong>Chặn trạng thái &quot;Đang nhập&quot;</strong>
                      <small>Ẩn thông báo đang soạn tin nhắn với đối phương.</small>
                    </div>
                    <Switch
                      id="block-typing"
                      checked={!!sys?.blockTyping}
                      onChange={(v) => void setSystemOption('blockTyping', v)}
                    />
                  </div>
                )}
              </div>
            )}

            {(matches('Làm mờ riêng tư') || matches('Alt+B') || matches('Mờ ngay')) && (
              <div class="card">
                <div class="card-title">Làm mờ màn hình (Privacy Shield)</div>
                <div class={`row ${uxDisabled ? 'is-disabled' : ''}`}>
                  <div class="row-copy">
                    <strong>
                      Chế độ làm mờ riêng tư <span class="kbd">Alt+B</span>
                    </strong>
                    <small>Làm mờ danh sách chat và tin nhắn cho tới khi rê chuột vào.</small>
                  </div>
                  <div class="seg" role="group" aria-label="Chế độ làm mờ riêng tư">
                    {(
                      [
                        { id: 'off', label: 'Tắt' },
                        { id: 'auto', label: 'Tự động' },
                        { id: 'on', label: 'Bật' },
                      ] as Array<{ id: PrivacyMode; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        class={`seg-btn ${ux.privacyMode === opt.id ? 'active' : ''}`}
                        onClick={() => updateUx({ privacyMode: opt.id })}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                {ux.privacyMode === 'auto' && (
                  <>
                    <div class={`row ${uxDisabled ? 'is-disabled' : ''}`}>
                      <div class="row-copy">
                        <strong>Mờ ngay khi rời cửa sổ</strong>
                        <small>Tự động làm mờ khung chat khi cửa sổ mất focus.</small>
                      </div>
                      <Switch
                        checked={ux.privacyBlurOnFocusLoss}
                        onChange={(v) => updateUx({ privacyBlurOnFocusLoss: v })}
                      />
                    </div>
                    <div class={`row ${uxDisabled ? 'is-disabled' : ''}`}>
                      <div class="row-copy">
                        <strong>Tự mờ sau khi không thao tác</strong>
                        <small>Số giây chờ không có chuột/phím (đặt 0 để tắt).</small>
                      </div>
                      <div style="display:flex;align-items:center;gap:6px;">
                        <input
                          type="number"
                          class="num-input"
                          min={0}
                          max={3600}
                          value={idleDraft}
                          onInput={(e) => setIdleDraft((e.currentTarget as HTMLInputElement).value)}
                          onChange={(e) =>
                            commitIdleSeconds((e.currentTarget as HTMLInputElement).value)
                          }
                        />
                        <span style="color:var(--muted);font-size:12px;">giây</span>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}
          </section>
        )}

        {/* TAB 3: GIAO DIỆN & HÌNH NỀN */}
        {showAppearance && (
          <section id="panel-appearance" style="display:flex;flex-direction:column;gap:16px;">
            <div class="page-header">
              <div>
                <h2>Giao diện &amp; Hình nền</h2>
                <p>Tùy biến chủ đề tối, thanh điều hướng và hình nền hai thanh bên.</p>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <span style="font-size:12px;color:var(--muted);">UX Revamp</span>
                <Switch
                  id="ux-enabled"
                  checked={ux.enabled}
                  onChange={(enabled) => updateUx({ enabled })}
                />
              </div>
            </div>

            {(matches('Bảng màu') || matches('Top bar') || matches('Thanh Facebook') || matches('Bề rộng')) && (
              <div class="card">
                <div class="card-title">Chủ đề &amp; Bố cục</div>
                <div class={`row ${uxDisabled ? 'is-disabled' : ''}`}>
                  <div class="row-copy">
                    <strong>Bảng màu Messenger</strong>
                    <small>Đang chọn: {SKIN_LABELS[ux.skin]}</small>
                  </div>
                  <div class="swatches" role="group" aria-label="Bảng màu">
                    {SKIN_IDS.map((id) => (
                      <button
                        key={id}
                        type="button"
                        class={`swatch ${ux.skin === id ? 'active' : ''}`}
                        data-skin={id}
                        title={SKIN_LABELS[id]}
                        aria-label={SKIN_LABELS[id]}
                        onClick={() => updateUx({ skin: id })}
                      />
                    ))}
                  </div>
                </div>

                <div class={`row ${uxDisabled ? 'is-disabled' : ''}`}>
                  <div class="row-copy">
                    <strong>Thanh Facebook phía trên (Top bar)</strong>
                    <small>Ẩn thanh điều hướng Facebook để chỉ hiển thị Messenger.</small>
                  </div>
                  <div class="seg" role="group" aria-label="Thanh trên Facebook">
                    {(
                      [
                        { id: 'visible', label: 'Hiện' },
                        { id: 'auto-hide', label: 'Tự ẩn' },
                        { id: 'hidden', label: 'Ẩn' },
                      ] as Array<{ id: TopBarMode; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        class={`seg-btn ${ux.topBarMode === opt.id ? 'active' : ''}`}
                        onClick={() => updateUx({ topBarMode: opt.id })}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div class={`row ${uxDisabled ? 'is-disabled' : ''}`}>
                  <div class="row-copy">
                    <strong>Bề rộng khung đọc</strong>
                    <small>Căn giữa luồng tin nhắn trên màn hình rộng.</small>
                  </div>
                  <div class="seg" role="group" aria-label="Bề rộng khung đọc">
                    {(
                      [
                        { id: 'full', label: 'Đầy đủ' },
                        { id: 'comfortable', label: '720px' },
                        { id: 'compact', label: '580px' },
                      ] as Array<{ id: ReadingWidthMode; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        class={`seg-btn ${ux.readingWidth === opt.id ? 'active' : ''}`}
                        onClick={() => updateUx({ readingWidth: opt.id })}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {matches('Hình nền') && (
              <div class="card">
                <div class="card-title">Hình nền thanh bên (Crop 5:8 + Làm mờ kính)</div>
                <input
                  ref={leftFileRef}
                  type="file"
                  accept="image/*"
                  class="sr-only-input"
                  onChange={handleFileChange('left')}
                />
                <input
                  ref={rightFileRef}
                  type="file"
                  accept="image/*"
                  class="sr-only-input"
                  onChange={handleFileChange('right')}
                />
                <div class={`wp-grid ${uxDisabled ? 'is-disabled' : ''}`}>
                  {[
                    { side: 'left' as const, label: 'Thanh bên trái', bg: leftBg, ref: leftFileRef },
                    { side: 'right' as const, label: 'Thanh bên phải', bg: rightBg, ref: rightFileRef },
                  ].map(({ side, label, bg, ref }) => (
                    <div key={side} class="wp-card">
                      <div
                        class="wp-thumb"
                        style={
                          bg
                            ? {
                                backgroundImage: `linear-gradient(rgba(0,0,0,${bg.dimOpacity}), rgba(0,0,0,${bg.dimOpacity})), url("${bg.dataUrl}")`,
                              }
                            : undefined
                        }
                      >
                        {!bg && '+'}
                      </div>
                      <div class="wp-meta">
                        <div class="wp-head">
                          <strong>{label}</strong>
                          <div class="wp-actions">
                            <button
                              type="button"
                              class="btn btn-sm"
                              onClick={() => ref.current?.click()}
                            >
                              {bg ? 'Sửa' : 'Tải lên'}
                            </button>
                            {bg && (
                              <button
                                type="button"
                                class="btn btn-sm btn-danger"
                                onClick={() => void handleRemoveBg(side)}
                              >
                                ×
                              </button>
                            )}
                          </div>
                        </div>
                        {bg ? (
                          <div class="wp-sliders">
                            <label class="wp-slider-row">
                              <span>Tối {Math.round(bg.dimOpacity * 100)}%</span>
                              <input
                                type="range"
                                min="0"
                                max="0.75"
                                step="0.05"
                                value={bg.dimOpacity}
                                onInput={(e) =>
                                  handleQuickBgAdjust(side, {
                                    dimOpacity: Number((e.currentTarget as HTMLInputElement).value),
                                  })
                                }
                              />
                            </label>
                            <label class="wp-slider-row">
                              <span>Mờ {bg.blurPx ?? 0}px</span>
                              <input
                                type="range"
                                min="0"
                                max="16"
                                step="1"
                                value={bg.blurPx ?? 0}
                                onInput={(e) =>
                                  handleQuickBgAdjust(side, {
                                    blurPx: Number((e.currentTarget as HTMLInputElement).value),
                                  })
                                }
                              />
                            </label>
                          </div>
                        ) : (
                          <small style="color:var(--muted);font-size:11px;">Chưa đặt hình nền</small>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB 4: NHẮN TIN & HIỆU ỨNG */}
        {showChat && (
          <section id="panel-chat" style="display:flex;flex-direction:column;gap:16px;">
            <div class="page-header">
              <div>
                <h2>Nhắn tin &amp; Hiệu ứng</h2>
                <p>Tối ưu thao tác soạn tin, phím tắt, sticker tùy chỉnh và chuyển động.</p>
              </div>
            </div>

            {(matches('Nhãn dán') ||
              matches('Gõ mọi nơi') ||
              matches('Enter') ||
              matches('Like') ||
              matches('ảnh')) && (
              <div class="card">
                <div class="card-title">Nhắn tin, Sticker &amp; Đa phương tiện</div>
                {matches('Nhãn dán tùy chỉnh') && (
                  <div class={`row ${uxDisabled ? 'is-disabled' : ''}`}>
                    <div class="row-copy">
                      <strong>Nhãn dán tùy chỉnh &amp; AI tách nền</strong>
                      <small>Thêm tab sticker cá nhân trong bảng Sticker (gửi sticker thật ở chat mã hóa).</small>
                    </div>
                    <Switch
                      checked={ux.customStickers}
                      onChange={(customStickers) => updateUx({ customStickers })}
                    />
                  </div>
                )}
                {ux.customStickers && matches('sticker thật') && (
                  <div class={`row ${uxDisabled ? 'is-disabled' : ''}`}>
                    <div class="row-copy">
                      <strong>Gửi sticker thật trong chat mã hóa</strong>
                      <small>Chat thường sẽ gửi dạng ảnh; chat mã hóa gửi dạng sticker gốc.</small>
                    </div>
                    <Switch
                      checked={ux.realStickers}
                      onChange={(realStickers) => updateUx({ realStickers })}
                    />
                  </div>
                )}
                {matches('Gõ mọi nơi') && (
                  <div class={`row ${uxDisabled ? 'is-disabled' : ''}`}>
                    <div class="row-copy">
                      <strong>Gõ mọi nơi &amp; Phím tắt chuyển chat</strong>
                      <small>Tự focus ô nhập tin; dùng Alt+↑/↓ hoặc Alt+1..9 đổi nhanh đoạn chat.</small>
                    </div>
                    <Switch
                      checked={ux.instantType && ux.threadShortcuts}
                      onChange={(v) => updateUx({ instantType: v, threadShortcuts: v })}
                    />
                  </div>
                )}
                {matches('Enter để xuống dòng') && (
                  <div class={`row ${uxDisabled ? 'is-disabled' : ''}`}>
                    <div class="row-copy">
                      <strong>Enter để xuống dòng</strong>
                      <small>Nhấn Enter xuống dòng, Ctrl+Enter để gửi tin nhắn.</small>
                    </div>
                    <Switch
                      checked={ux.enterForNewline}
                      onChange={(enterForNewline) => updateUx({ enterForNewline })}
                    />
                  </div>
                )}
                {matches('Like nhanh') && (
                  <div class={`row ${uxDisabled ? 'is-disabled' : ''}`}>
                    <div class="row-copy">
                      <strong>Xác nhận bấm Like nhanh &amp; Menu chuột phải</strong>
                      <small>Bấm 2 lần gửi 👍 tránh bấm nhầm; chuột phải mở menu nhanh.</small>
                    </div>
                    <Switch
                      checked={ux.likeConfirm && ux.rightClickMenus}
                      onChange={(v) => updateUx({ likeConfirm: v, rightClickMenus: v })}
                    />
                  </div>
                )}
                {matches('Trình xem ảnh') && (
                  <div class={`row ${uxDisabled ? 'is-disabled' : ''}`}>
                    <div class="row-copy">
                      <strong>Trình xem ảnh nâng cao (Lightbox)</strong>
                      <small>Phóng to theo con trỏ chuột, kéo-pan và xoay 90° (+, -, 0, R).</small>
                    </div>
                    <Switch
                      checked={ux.mediaLightbox}
                      onChange={(mediaLightbox) => updateUx({ mediaLightbox })}
                    />
                  </div>
                )}
              </div>
            )}

            {(matches('Thu gọn') || matches('Hiệu ứng') || matches('chuyển động')) && (
              <div class="card">
                <div class="card-title">Thanh bên &amp; Chuyển động</div>
                {matches('Thu gọn danh sách chat') && (
                  <div class={`row ${uxDisabled ? 'is-disabled' : ''}`}>
                    <div class="row-copy">
                      <strong>Thu gọn danh sách chat (92px rail)</strong>
                      <small>Hiển thị thanh avatar gọn kèm tooltip xem trước tin nhắn cuối.</small>
                    </div>
                    <Switch
                      checked={ux.leftSidebarCollapsed}
                      onChange={(leftSidebarCollapsed) => updateUx({ leftSidebarCollapsed })}
                    />
                  </div>
                )}
                {matches('Hiệu ứng chuyển động') && (
                  <div class={`row ${uxDisabled ? 'is-disabled' : ''}`}>
                    <div class="row-copy">
                      <strong>Hiệu ứng chuyển động &amp; Phản hồi nhấn</strong>
                      <small>Mượt hóa trượt sidebar, phản hồi nhấn và làm mịn thanh cuộn.</small>
                    </div>
                    <Switch
                      checked={ux.moreAnimation}
                      onChange={(v) => changeMotion('moreAnimation', 'Hiệu ứng chuyển động', v)}
                    />
                  </div>
                )}
                {matches('Nổi khi rê chuột') && (
                  <div class={`row ${uxDisabled ? 'is-disabled' : ''}`}>
                    <div class="row-copy">
                      <strong>Nổi khi rê chuột &amp; Cường độ</strong>
                      <small>Nhấc nhẹ dòng chat khi rê chuột qua.</small>
                    </div>
                    <div style="display:flex;align-items:center;gap:10px;">
                      {ux.chatRowHover && (
                        <div class="seg" role="group" aria-label="Cường độ hiệu ứng">
                          {(
                            [
                              { id: 'subtle', label: 'Nhẹ' },
                              { id: 'medium', label: 'Vừa' },
                              { id: 'snappy', label: 'Nhanh' },
                            ] as Array<{ id: HoverIntensity; label: string }>
                          ).map((lvl) => (
                            <button
                              key={lvl.id}
                              type="button"
                              class={`seg-btn ${ux.hoverIntensity === lvl.id ? 'active' : ''}`}
                              onClick={() => updateUx({ hoverIntensity: lvl.id })}
                            >
                              {lvl.label}
                            </button>
                          ))}
                        </div>
                      )}
                      <Switch
                        checked={ux.chatRowHover}
                        onChange={(v) => changeMotion('chatRowHover', 'Nổi khi rê chuột', v)}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </main>

      {pendingMotion && (
        <ConfirmMotionModal
          label={pendingMotion.label}
          onConfirm={() => {
            const { key } = pendingMotion;
            setPendingMotion(null);
            updateUx({ [key]: true });
          }}
          onCancel={() => setPendingMotion(null)}
        />
      )}
    </div>
  );
};

const mount = document.getElementById('settings-root');
if (mount) {
  render(<SettingsApp />, mount);
}
