// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import { useEffect, useRef, useState } from 'preact/hooks';
import type { FunctionComponent } from 'preact';
import {
  clearLeftSidebarBg,
  clearRightSidebarBg,
  DEFAULT_SETTINGS,
  getDefaultSettings,
  getLeftSidebarBg,
  getRightSidebarBg,
  getSettings,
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
} from '../../shared/settings';
import { MSG_OPEN_MESSAGES_TAB } from '../../shared/messages';
import { BrandLogo } from './BrandLogo';
import { ConfirmMotionModal } from './ConfirmMotionModal';
import { ImageCropModal } from './ImageCropModal';
import { isMessengerCom } from '../messenger/site';

type SidebarSide = 'left' | 'right';

interface PendingCrop {
  side: SidebarSide;
  src: string;
}

/** Switches that add movement and need a confirmation for people whose system reduces motion. */
type MotionKey = 'chatRowHover' | 'chatRowPress' | 'moreAnimation';

interface PendingMotion {
  key: MotionKey;
  label: string;
}

interface HoverTooltipState {
  text: string;
  top: number;
  left: number;
  width: number;
  placement: 'above' | 'below';
}

const SKIN_LABELS: Record<SkinId, string> = {
  'native-plus': 'Mặc định (Native+)',
  oled: 'Đen OLED',
  midnight: 'Xanh Đêm (Midnight)',
  graphite: 'Xám Than (Graphite)',
  mocha: 'Nâu Ấm (Mocha)',
};

const HOVER_DESC_DELAY_MS = 500;
const POPUP_WIDTH = 590;

interface MiniToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  noDivider?: boolean;
  onChange: (checked: boolean) => void;
  onHoverStart: (el: HTMLElement, description: string) => void;
  onHoverEnd: () => void;
}

const MiniToggleRow: FunctionComponent<MiniToggleRowProps> = ({
  label,
  description,
  checked,
  disabled,
  noDivider = false,
  onChange,
  onHoverStart,
  onHoverEnd,
}) => (
  <label
    class={`toggle-row ${disabled ? 'is-disabled' : ''} ${noDivider ? 'no-divider' : ''}`}
    onMouseEnter={(e) => onHoverStart(e.currentTarget as HTMLElement, description)}
    onMouseLeave={onHoverEnd}
    onPointerDown={onHoverEnd}
  >
    <span class="row-label">{label}</span>
    <span class="mini-switch">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange((e.currentTarget as HTMLInputElement).checked)}
      />
      <span class="mini-slider" />
    </span>
  </label>
);

export interface PopupAppProps {
  mode?: 'popup' | 'modal';
  showOpenMessages?: boolean;
  onClose?: () => void;
}

export const PopupApp: FunctionComponent<PopupAppProps> = ({
  mode = 'popup',
  showOpenMessages = true,
  onClose,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const leftFileInputRef = useRef<HTMLInputElement | null>(null);
  const rightFileInputRef = useRef<HTMLInputElement | null>(null);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [settings, setSettings] = useState<PolishSettings>(getDefaultSettings);
  const [pendingMotion, setPendingMotion] = useState<PendingMotion | null>(null);
  const [leftBg, setLeftBg] = useState<SidebarBackground | null>(null);
  const [rightBg, setRightBg] = useState<SidebarBackground | null>(null);
  const [pendingCrop, setPendingCrop] = useState<PendingCrop | null>(null);
  const [hoverTip, setHoverTip] = useState<HoverTooltipState | null>(null);
  const [loaded, setLoaded] = useState(false);
  // The idle box keeps what is being typed until the user is done; only then is it saved.
  const [idleDraft, setIdleDraft] = useState(String(DEFAULT_SETTINGS.privacyIdleSeconds));

  useEffect(() => {
    setIdleDraft(String(settings.privacyIdleSeconds));
  }, [settings.privacyIdleSeconds]);

  useEffect(() => {
    let active = true;
    void Promise.all([getSettings(), getLeftSidebarBg(), getRightSidebarBg()]).then(
      ([s, lBg, rBg]) => {
        if (!active) return;
        setSettings(s);
        setLeftBg(lBg);
        setRightBg(rBg);
        setLoaded(true);
      },
    );

    const unsubSettings = subscribeSettings((next) => {
      if (active) setSettings(next);
    });
    const unsubLeftBg = subscribeLeftSidebarBg((next) => {
      if (active) setLeftBg(next);
    });
    const unsubRightBg = subscribeRightSidebarBg((next) => {
      if (active) setRightBg(next);
    });

    return () => {
      active = false;
      unsubSettings();
      unsubLeftBg();
      unsubRightBg();
      if (hoverTimerRef.current !== null) {
        clearTimeout(hoverTimerRef.current);
        hoverTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!pendingCrop) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        setPendingCrop(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [pendingCrop]);

  const clearHoverTip = (): void => {
    if (hoverTimerRef.current !== null) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setHoverTip(null);
  };

  const startHoverTip = (el: HTMLElement, text: string): void => {
    if (hoverTimerRef.current !== null) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    hoverTimerRef.current = setTimeout(() => {
      hoverTimerRef.current = null;
      const rect = el.getBoundingClientRect();
      const rootRect = rootRef.current?.getBoundingClientRect();
      const hasRootLayout = Boolean(rootRect && rootRect.width > 0 && rootRect.height > 0);
      const containerW = hasRootLayout ? rootRect!.width : window.innerWidth || POPUP_WIDTH;
      const containerH = hasRootLayout ? rootRect!.height : window.innerHeight || 520;
      const relLeft = hasRootLayout && rect.width > 0 ? rect.left - rootRect!.left : rect.left;
      const relTop = hasRootLayout && rect.width > 0 ? rect.top - rootRect!.top : rect.top;
      const relBottom = hasRootLayout && rect.width > 0 ? rect.bottom - rootRect!.top : rect.bottom;
      const tipW = Math.min(264, Math.max(210, Math.round(rect.width || 240)));
      const rawLeft = rect.width > 0 ? Math.round(relLeft) : 14;
      const clampedLeft = Math.min(Math.max(12, rawLeft), Math.max(12, containerW - tipW - 12));
      const preferAbove = relTop > 96 && relBottom + 72 > containerH;
      setHoverTip({
        text,
        left: clampedLeft,
        width: tipW,
        top: preferAbove ? Math.max(8, Math.round(relTop - 6)) : Math.round(relBottom + 6),
        placement: preferAbove ? 'above' : 'below',
      });
    }, HOVER_DESC_DELAY_MS);
  };

  const update = (patch: Partial<PolishSettings>): void => {
    setSettings((prev) => ({ ...prev, ...patch }));
    void saveSettings(patch);
  };

  /** Turning motion ON with the system set to reduce motion waits for the user's confirmation. */
  const changeMotion = (key: MotionKey, label: string, next: boolean): void => {
    if (next && prefersReducedMotion()) {
      clearHoverTip();
      setPendingMotion({ key, label });
      return;
    }
    const patch: Partial<PolishSettings> = {};
    patch[key] = next;
    update(patch);
  };

  const confirmMotion = (): void => {
    if (!pendingMotion) return;
    const patch: Partial<PolishSettings> = {};
    patch[pendingMotion.key] = true;
    setPendingMotion(null);
    update(patch);
  };

  const commitIdleSeconds = (raw: string): void => {
    const next = normalizeIdleSeconds(Number.parseFloat(raw));
    setIdleDraft(String(next));
    update({ privacyIdleSeconds: next });
  };

  const handleFileChange =
    (side: SidebarSide) =>
    (e: Event): void => {
      const input = e.currentTarget as HTMLInputElement;
      const file = input.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          clearHoverTip();
          setPendingCrop({ side, src: reader.result });
        }
      };
      reader.readAsDataURL(file);
      input.value = '';
    };

  const handleApplyCrop = (bg: SidebarBackground): void => {
    if (!pendingCrop) return;
    const side = pendingCrop.side;
    setPendingCrop(null);
    if (side === 'left') {
      setLeftBg(bg);
      void saveLeftSidebarBg(bg);
    } else {
      setRightBg(bg);
      void saveRightSidebarBg(bg);
    }
  };

  const handleRemoveBg = (side: SidebarSide): void => {
    if (side === 'left') {
      setLeftBg(null);
      void clearLeftSidebarBg();
    } else {
      setRightBg(null);
      void clearRightSidebarBg();
    }
  };

  const handleQuickBgAdjust = (
    side: SidebarSide,
    patch: Partial<Pick<SidebarBackground, 'dimOpacity' | 'blurPx'>>,
  ): void => {
    if (side === 'left' && leftBg) {
      const next = { ...leftBg, ...patch };
      setLeftBg(next);
      void saveLeftSidebarBg(next);
    } else if (side === 'right' && rightBg) {
      const next = { ...rightBg, ...patch };
      setRightBg(next);
      void saveRightSidebarBg(next);
    }
  };

  const openMessenger = (): void => {
    if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
      void chrome.tabs.create({ url: 'https://www.facebook.com/messages/' });
      return;
    }
    if (mode === 'modal') {
      onClose?.();
      if (isMessengerCom()) {
        window.location.assign('https://www.messenger.com/');
        return;
      }
      if (window.location.hostname.endsWith('facebook.com')) {
        window.location.assign('https://www.facebook.com/messages/');
        return;
      }
      if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        void chrome.runtime.sendMessage({ type: MSG_OPEN_MESSAGES_TAB });
      }
    }
  };

  if (pendingCrop) {
    const isLeft = pendingCrop.side === 'left';
    return (
      <ImageCropModal
        title={isLeft ? 'Cắt ảnh nền thanh trái' : 'Cắt ảnh nền thanh phải'}
        imageSrc={pendingCrop.src}
        initialDim={(isLeft ? leftBg?.dimOpacity : rightBg?.dimOpacity) ?? 0.4}
        initialBlur={(isLeft ? leftBg?.blurPx : rightBg?.blurPx) ?? 0}
        onCancel={() => setPendingCrop(null)}
        onApply={handleApplyCrop}
      />
    );
  }

  const controlsDisabled = !loaded || !settings.enabled;

  return (
    <div
      ref={rootRef}
      class={`popup-root ${mode === 'modal' ? 'is-modal' : ''}`}
      onMouseLeave={clearHoverTip}
    >
      <header class="popup-header">
        <div class="header-meta">
          <div class="title-line">
            <BrandLogo />
            <h1 class="popup-title">Giao diện &amp; UX Revamp</h1>
          </div>
        </div>
        <div class="header-actions">
          {showOpenMessages && (
            <button type="button" class="ghost-btn" onClick={openMessenger}>
              Mở Messenger
            </button>
          )}
          <label class="switch" title="Bật hoặc tắt nâng cấp giao diện UX Revamp">
            <input
              type="checkbox"
              aria-label="Bật Messenger UX Revamp"
              checked={settings.enabled}
              disabled={!loaded}
              onChange={(e) => update({ enabled: (e.currentTarget as HTMLInputElement).checked })}
            />
            <span class="slider" />
          </label>
          {onClose && (
            <button
              type="button"
              class="modal-close-btn"
              aria-label="Close settings"
              title="Close (Esc)"
              onClick={onClose}
            >
              <svg
                viewBox="0 0 24 24"
                width="15"
                height="15"
                fill="none"
                stroke="currentColor"
                stroke-width="2.2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M18 6L6 18" />
                <path d="M6 6l12 12" />
              </svg>
            </button>
          )}
        </div>
      </header>

      <div class="category-grid">
        <div class="category-col">
          <section class="panel" aria-labelledby="cat-appearance">
            <h2 id="cat-appearance" class="category-title">
              Giao diện
            </h2>

            <div
              class="inline-row"
              onMouseEnter={(e) =>
                startHoverTip(
                  e.currentTarget as HTMLElement,
                  'Chuyển đổi giữa màu gốc của Facebook, Đen OLED tuyệt đối hoặc các bảng màu tối tùy chỉnh.',
                )
              }
              onMouseLeave={clearHoverTip}
              onPointerDown={clearHoverTip}
            >
              <span class="row-label">Chủ đề</span>
              <div class="theme-picker">
                <span class="theme-name">{SKIN_LABELS[settings.skin]}</span>
                <div class="swatches" role="group" aria-label="Theme">
                  {SKIN_IDS.map((id) => (
                    <button
                      key={id}
                      type="button"
                      class={`swatch ${settings.skin === id ? 'active' : ''}`}
                      data-skin={id}
                      aria-label={SKIN_LABELS[id]}
                      title={SKIN_LABELS[id]}
                      aria-pressed={settings.skin === id}
                      disabled={controlsDisabled}
                      onClick={() => update({ skin: id })}
                    />
                  ))}
                </div>
              </div>
            </div>

            {/* messenger.com has no Facebook bar above it */}
            {!isMessengerCom() && (
              <div
                class="inline-row"
                onMouseEnter={(e) =>
                  startHoverTip(
                    e.currentTarget as HTMLElement,
                    'Hiển thị, tự ẩn (rê chuột lên mép trên để trượt xuống), hoặc ẩn hẳn thanh điều hướng Facebook ở trên.',
                  )
                }
                onMouseLeave={clearHoverTip}
                onPointerDown={clearHoverTip}
              >
                <span class="row-label">Thanh trên (Top bar)</span>
                <div class="segmented" role="group" aria-label="Thanh trên Facebook">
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
                      class={`seg-btn ${settings.topBarMode === opt.id ? 'active' : ''}`}
                      disabled={controlsDisabled}
                      onClick={() => update({ topBarMode: opt.id })}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div class="sub-divider" />

            <div
              class="sub-heading"
              onMouseEnter={(e) =>
                startHoverTip(
                  e.currentTarget as HTMLElement,
                  'Tải lên hình nền cố định cho thanh bên trái và phải kèm chỉnh độ tối và độ mờ kính.',
                )
              }
              onMouseLeave={clearHoverTip}
            >
              Hình nền thanh bên
            </div>

            <input
              ref={leftFileInputRef}
              type="file"
              accept="image/*"
              aria-label="Tải hình nền thanh trái"
              class="sr-only-input"
              onChange={handleFileChange('left')}
            />
            <input
              ref={rightFileInputRef}
              type="file"
              accept="image/*"
              aria-label="Tải hình nền thanh phải"
              class="sr-only-input"
              onChange={handleFileChange('right')}
            />

            <div class="bg-grid">
              {[
                { side: 'left' as const, label: 'Bên trái', bg: leftBg, inputRef: leftFileInputRef },
                {
                  side: 'right' as const,
                  label: 'Bên phải',
                  bg: rightBg,
                  inputRef: rightFileInputRef,
                },
              ].map(({ side, label, bg, inputRef }) => (
                <div key={side} class="bg-col">
                  <div class="bg-slot">
                    <div
                      class={`bg-thumb ${bg ? 'has-image' : ''}`}
                      style={
                        bg
                          ? {
                              backgroundImage: `linear-gradient(rgba(0,0,0,${bg.dimOpacity}), rgba(0,0,0,${bg.dimOpacity})), url("${bg.dataUrl}")`,
                            }
                          : undefined
                      }
                    >
                      {!bg && <span class="bg-empty">+</span>}
                    </div>
                    <div class="bg-slot-info">
                      <span class="bg-slot-name">{label}</span>
                      <div class="bg-slot-actions">
                        <button
                          type="button"
                          class="tiny-btn"
                          disabled={controlsDisabled}
                          onClick={() => inputRef.current?.click()}
                        >
                          {bg ? 'Sửa' : 'Tải lên'}
                        </button>
                        {bg && (
                          <button
                            type="button"
                            class="tiny-btn icon"
                            aria-label={`Xóa hình nền ${label.toLowerCase()}`}
                            title="Xóa"
                            disabled={controlsDisabled}
                            onClick={() => handleRemoveBg(side)}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  {bg && (
                    <div class="bg-col-sliders">
                      <label class="range-row compact">
                        <div class="range-header">
                          <span class="row-hint">Làm tối</span>
                          <span class="row-value">{Math.round(bg.dimOpacity * 100)}%</span>
                        </div>
                        <input
                          type="range"
                          aria-label={`Độ tối hình nền ${label}`}
                          min="0"
                          max="0.75"
                          step="0.05"
                          value={bg.dimOpacity}
                          disabled={controlsDisabled}
                          onInput={(e) =>
                            handleQuickBgAdjust(side, {
                              dimOpacity: Number((e.currentTarget as HTMLInputElement).value),
                            })
                          }
                        />
                      </label>
                      <label class="range-row compact">
                        <div class="range-header">
                          <span class="row-hint">Làm mờ</span>
                          <span class="row-value">{bg.blurPx ?? 0}px</span>
                        </div>
                        <input
                          type="range"
                          aria-label={`${label} background blur`}
                          min="0"
                          max="16"
                          step="1"
                          value={bg.blurPx ?? 0}
                          disabled={controlsDisabled}
                          onInput={(e) =>
                            handleQuickBgAdjust(side, {
                              blurPx: Number((e.currentTarget as HTMLInputElement).value),
                            })
                          }
                        />
                      </label>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section class="panel" aria-labelledby="cat-reading">
            <h2 id="cat-reading" class="category-title">
              Đọc &amp; Bảo mật màn hình
            </h2>

            <div
              class="inline-row"
              onMouseEnter={(e) =>
                startHoverTip(
                  e.currentTarget as HTMLElement,
                  'Làm mờ danh sách chat, tin nhắn và thông tin cho đến khi rê chuột vào. Chế độ Tự động sẽ tự mờ khi bạn rời đi. Nhấn Alt+B bất kỳ lúc nào.',
                )
              }
              onMouseLeave={clearHoverTip}
              onPointerDown={clearHoverTip}
            >
              <span class="row-label with-kbd">
                Làm mờ riêng tư <kbd class="kbd-hint">Alt+B</kbd>
              </span>
              <div class="segmented" role="group" aria-label="Chế độ làm mờ riêng tư">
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
                    class={`seg-btn ${settings.privacyMode === opt.id ? 'active' : ''}`}
                    disabled={controlsDisabled}
                    onClick={() => update({ privacyMode: opt.id })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {settings.privacyMode === 'auto' && (
              <>
                <label
                  class={`inline-row sub-row ${controlsDisabled ? 'is-disabled' : ''}`}
                  onMouseEnter={(e) =>
                    startHoverTip(
                      e.currentTarget as HTMLElement,
                      'Tự động làm mờ khung chat ngay khi cửa sổ bị mất focus.',
                    )
                  }
                  onMouseLeave={clearHoverTip}
                  onPointerDown={clearHoverTip}
                >
                  <span class="row-hint">Mờ khi rời cửa sổ</span>
                  <span class="mini-switch">
                    <input
                      type="checkbox"
                      aria-label="Mờ khi mất focus cửa sổ"
                      checked={settings.privacyBlurOnFocusLoss}
                      disabled={controlsDisabled}
                      onChange={(e) =>
                        update({
                          privacyBlurOnFocusLoss: (e.currentTarget as HTMLInputElement).checked,
                        })
                      }
                    />
                    <span class="mini-slider" />
                  </span>
                </label>

                <div
                  class="inline-row sub-row"
                  onMouseEnter={(e) =>
                    startHoverTip(
                      e.currentTarget as HTMLElement,
                      'Làm mờ khung chat sau số giây không có thao tác chuột hoặc bàn phím. Đặt 0 để tắt.',
                    )
                  }
                  onMouseLeave={clearHoverTip}
                  onPointerDown={clearHoverTip}
                >
                  <span class="row-hint">Tự mờ sau</span>
                  <span class="number-field">
                    <input
                      type="number"
                      inputMode="numeric"
                      aria-label="Số giây chờ"
                      min={0}
                      max={3600}
                      step={1}
                      value={idleDraft}
                      disabled={controlsDisabled}
                      onInput={(e) => setIdleDraft((e.currentTarget as HTMLInputElement).value)}
                      onChange={(e) =>
                        commitIdleSeconds((e.currentTarget as HTMLInputElement).value)
                      }
                    />
                    <span class="number-unit">giây</span>
                  </span>
                </div>
              </>
            )}

            <div
              class="inline-row"
              onMouseEnter={(e) =>
                startHoverTip(
                  e.currentTarget as HTMLElement,
                  'Căn giữa luồng tin nhắn với độ rộng tối đa dễ đọc trên màn hình lớn.',
                )
              }
              onMouseLeave={clearHoverTip}
              onPointerDown={clearHoverTip}
            >
              <span class="row-label">Bề rộng khung đọc</span>
              <div class="segmented" role="group" aria-label="Bề rộng khung đọc">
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
                    class={`seg-btn ${settings.readingWidth === opt.id ? 'active' : ''}`}
                    disabled={controlsDisabled}
                    onClick={() => update({ readingWidth: opt.id })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>

        <div class="category-col">
          <section class="panel list-panel" aria-labelledby="cat-sidebars">
            <h2 id="cat-sidebars" class="category-title list-title">
              Thanh bên &amp; Hiệu ứng
            </h2>

            <MiniToggleRow
              label="Thu gọn danh sách chat"
              description="Thu gọn danh sách đoạn chat bên trái thành thanh avatar 92px (hoặc bấm vào chữ Đoạn chat)."
              checked={settings.leftSidebarCollapsed}
              disabled={controlsDisabled}
              onChange={(leftSidebarCollapsed) => update({ leftSidebarCollapsed })}
              onHoverStart={startHoverTip}
              onHoverEnd={clearHoverTip}
            />

            <MiniToggleRow
              label="Hiệu ứng chuyển động"
              description="Hiệu ứng trượt, mờ dần và nảy cho thanh bên, menu, nút thích và trình xem ảnh."
              checked={settings.moreAnimation}
              disabled={controlsDisabled}
              onChange={(next) => changeMotion('moreAnimation', 'Hiệu ứng chuyển động', next)}
              onHoverStart={startHoverTip}
              onHoverEnd={clearHoverTip}
            />

            <MiniToggleRow
              label="Trượt thanh thông tin phải"
              description="Tạo hiệu ứng trượt khi đóng/mở thanh thông tin bên phải bằng nút 'i'. Cần bật Hiệu ứng chuyển động."
              checked={settings.sidebarAnimation}
              disabled={controlsDisabled || !settings.moreAnimation}
              onChange={(sidebarAnimation) => update({ sidebarAnimation })}
              onHoverStart={startHoverTip}
              onHoverEnd={clearHoverTip}
            />

            <MiniToggleRow
              label="Nổi khi rê chuột"
              description="Nhấc nhẹ và phóng to nhẹ các dòng chat khi rê chuột qua."
              checked={settings.chatRowHover}
              disabled={controlsDisabled}
              noDivider={settings.chatRowHover}
              onChange={(next) => changeMotion('chatRowHover', 'Nổi khi rê chuột', next)}
              onHoverStart={startHoverTip}
              onHoverEnd={clearHoverTip}
            />

            {settings.chatRowHover && (
              <div
                class="inline-row sub-row"
                onMouseEnter={(e) =>
                  startHoverTip(
                    e.currentTarget as HTMLElement,
                    'Điều chỉnh mức độ mạnh nhẹ của hiệu ứng rê chuột và nhấn.',
                  )
                }
                onMouseLeave={clearHoverTip}
                onPointerDown={clearHoverTip}
              >
                <span class="row-hint">Cường độ</span>
                <div class="segmented" role="group" aria-label="Cường độ hiệu ứng">
                  {(
                    [
                      { id: 'subtle', label: 'Nhẹ' },
                      { id: 'medium', label: 'Vừa' },
                      { id: 'snappy', label: 'Nhanh' },
                    ] as Array<{ id: HoverIntensity; label: string }>
                  ).map((level) => (
                    <button
                      key={level.id}
                      type="button"
                      class={`seg-btn ${settings.hoverIntensity === level.id ? 'active' : ''}`}
                      disabled={controlsDisabled}
                      onClick={() => update({ hoverIntensity: level.id })}
                    >
                      {level.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <MiniToggleRow
              label="Phản hồi nhấn (Tactile)"
              description="Thêm hiệu ứng nhấn lún nhẹ khi bấm vào các dòng chat và nút ở thanh bên."
              checked={settings.chatRowPress}
              disabled={controlsDisabled}
              onChange={(next) => changeMotion('chatRowPress', 'Phản hồi nhấn', next)}
              onHoverStart={startHoverTip}
              onHoverEnd={clearHoverTip}
            />

            <MiniToggleRow
              label="Làm mịn giao diện"
              description="Làm mảnh thanh cuộn, làm mịn font chữ và tinh chỉnh các chi tiết tương tác."
              checked={settings.nativePolish}
              disabled={controlsDisabled}
              onChange={(nativePolish) => update({ nativePolish })}
              onHoverStart={startHoverTip}
              onHoverEnd={clearHoverTip}
            />
          </section>

          <section class="panel list-panel" aria-labelledby="cat-chat">
            <h2 id="cat-chat" class="category-title list-title">
              Nhắn tin &amp; Đa phương tiện
            </h2>

            <MiniToggleRow
              label="Gõ mọi nơi"
              description="Không bao giờ mất focus ô nhập tin. Gõ phím ở bất kỳ đâu sẽ nhảy thẳng vào ô soạn tin nhắn."
              checked={settings.instantType}
              disabled={controlsDisabled}
              onChange={(instantType) => update({ instantType })}
              onHoverStart={startHoverTip}
              onHoverEnd={clearHoverTip}
            />

            <MiniToggleRow
              label="Phím tắt chuyển chat"
              description="Alt+↑ hoặc Alt+↓ mở đoạn chat trên/dưới. Alt+1 đến Alt+9 mở nhanh 9 đoạn chat đầu tiên."
              checked={settings.threadShortcuts}
              disabled={controlsDisabled}
              onChange={(threadShortcuts) => update({ threadShortcuts })}
              onHoverStart={startHoverTip}
              onHoverEnd={clearHoverTip}
            />

            <MiniToggleRow
              label="Enter để xuống dòng"
              description="Nhấn Enter để xuống dòng, và Ctrl+Enter (hoặc Cmd+Enter) để gửi tin nhắn."
              checked={settings.enterForNewline}
              disabled={controlsDisabled}
              onChange={(enterForNewline) => update({ enterForNewline })}
              onHoverStart={startHoverTip}
              onHoverEnd={clearHoverTip}
            />

            <MiniToggleRow
              label="Xác nhận bấm Like nhanh"
              description="Bấm 2 lần trong 1.6s để gửi nút Like nhanh, hoặc nhấn giữ để phóng to nút Like."
              checked={settings.likeConfirm}
              disabled={controlsDisabled}
              onChange={(likeConfirm) => update({ likeConfirm })}
              onHoverStart={startHoverTip}
              onHoverEnd={clearHoverTip}
            />

            <MiniToggleRow
              label="Nhãn dán tùy chỉnh"
              description="Thêm tab sticker cá nhân vào bảng chọn sticker của Messenger (hỗ trợ cắt ảnh và AI tách nền)."
              checked={settings.customStickers}
              disabled={controlsDisabled}
              onChange={(customStickers) => update({ customStickers })}
              onHoverStart={startHoverTip}
              onHoverEnd={clearHoverTip}
            />

            <MiniToggleRow
              label="Gửi sticker thật (chat mã hóa)"
              description="Gửi nhãn dán tùy chỉnh dưới dạng sticker thật trong đoạn chat mã hóa đầu cuối."
              checked={settings.realStickers}
              disabled={controlsDisabled || !settings.customStickers}
              onChange={(realStickers) => update({ realStickers })}
              onHoverStart={startHoverTip}
              onHoverEnd={clearHoverTip}
            />

            <MiniToggleRow
              label="Menu chuột phải nhanh"
              description="Chuột phải vào chat để mở menu '...', chuột phải vào tin nhắn để thả cảm xúc (Shift+Chuột phải giữ menu gốc)."
              checked={settings.rightClickMenus}
              disabled={controlsDisabled}
              onChange={(rightClickMenus) => update({ rightClickMenus })}
              onHoverStart={startHoverTip}
              onHoverEnd={clearHoverTip}
            />

            <MiniToggleRow
              label="Trình xem ảnh nâng cao"
              description="Thêm phóng to theo con trỏ chuột, kéo di chuyển và xoay 90° (+, -, 0, R) vào trình xem ảnh của Messenger."
              checked={settings.mediaLightbox}
              disabled={controlsDisabled}
              onChange={(mediaLightbox) => update({ mediaLightbox })}
              onHoverStart={startHoverTip}
              onHoverEnd={clearHoverTip}
            />
          </section>
        </div>
      </div>

      {pendingMotion && (
        <ConfirmMotionModal
          label={pendingMotion.label}
          onConfirm={confirmMotion}
          onCancel={() => setPendingMotion(null)}
        />
      )}

      {hoverTip && (
        <div
          class={`popup-hover-tip ${hoverTip.placement === 'above' ? 'is-above' : 'is-below'}`}
          role="tooltip"
          style={{
            top: `${hoverTip.top}px`,
            left: `${hoverTip.left}px`,
            width: `${hoverTip.width}px`,
          }}
        >
          {hoverTip.text}
        </div>
      )}
    </div>
  );
};
