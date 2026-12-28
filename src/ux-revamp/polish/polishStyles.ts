// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

export const POLISH_STYLE_ID = 'mui-plus-polish-styles';

export const POLISH_STYLES = `
/* ==========================================================================
   Messenger UX Revamp (Native+ Polish)
   Scoped strictly to html[data-mui-plus="on"] on facebook.com/messages*
   ========================================================================== */

html[data-mui-plus="on"] {
  --mui-hover-scale: 1.026;
  --mui-active-hover-scale: 1.012;
  --mui-press-scale: 0.974;
  --mui-spring-ease: cubic-bezier(0.22, 1, 0.36, 1);
  --mui-surface-ring: rgba(255, 255, 255, 0.1);
  --mui-surface-glow: rgba(120, 165, 255, 0.14);
  --mui-rs-row-hover: rgba(255, 255, 255, 0.08);
  --mui-img-outline: rgba(255, 255, 255, 0.1);
  --mui-scrollbar-thumb: rgba(255, 255, 255, 0.16);
  --mui-scrollbar-thumb-hover: rgba(255, 255, 255, 0.28);
}

html[data-mui-plus="on"][data-mui-theme="light"] {
  --mui-surface-ring: rgba(15, 23, 42, 0.08);
  --mui-surface-glow: rgba(0, 132, 255, 0.09);
  --mui-rs-row-hover: rgba(15, 23, 42, 0.06);
  --mui-img-outline: rgba(0, 0, 0, 0.08);
  --mui-scrollbar-thumb: rgba(15, 23, 42, 0.16);
  --mui-scrollbar-thumb-hover: rgba(15, 23, 42, 0.28);
}

html[data-mui-plus="on"][data-mui-intensity="subtle"] {
  --mui-hover-scale: 1.016;
  --mui-active-hover-scale: 1.008;
  --mui-press-scale: 0.984;
}

html[data-mui-plus="on"][data-mui-intensity="snappy"] {
  --mui-hover-scale: 1.036;
  --mui-active-hover-scale: 1.016;
  --mui-press-scale: 0.962;
}

/* Remove Facebook's unused root-page & outer-shell scrollbars on /messages
   and prevent browser focus auto-scroll / search dropdowns from scrolling the whole page */
html[data-mui-plus="on"],
html[data-mui-plus="on"] body {
  overflow: hidden !important;
  overflow: clip !important;
  height: 100vh !important;
  max-height: 100vh !important;
  overscroll-behavior: none !important;
}

html[data-mui-plus="on"] [data-mui-workspace-lock="full"] {
  overflow: hidden !important;
  overflow: clip !important;
  max-height: 100vh !important;
  overscroll-behavior: none !important;
}

html[data-mui-plus="on"] [data-mui-workspace-lock="below-banner"] {
  overflow: hidden !important;
  overflow: clip !important;
  max-height: calc(100vh - var(--mui-topbar-h, 56px)) !important;
  overscroll-behavior: none !important;
}

/* Native+ global typography & scrollbar polish */
html[data-mui-plus="on"][data-mui-native-polish="on"] {
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

html[data-mui-plus="on"][data-mui-native-polish="on"] [role="navigation"]::-webkit-scrollbar,
html[data-mui-plus="on"][data-mui-native-polish="on"] [role="navigation"] ::-webkit-scrollbar,
html[data-mui-plus="on"][data-mui-native-polish="on"] [role="main"]::-webkit-scrollbar,
html[data-mui-plus="on"][data-mui-native-polish="on"] [role="main"] ::-webkit-scrollbar,
html[data-mui-plus="on"][data-mui-native-polish="on"] [data-mui-right-sidebar="true"]::-webkit-scrollbar,
html[data-mui-plus="on"][data-mui-native-polish="on"] [data-mui-right-sidebar="true"] ::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

html[data-mui-plus="on"] [role="navigation"]::-webkit-scrollbar-track,
html[data-mui-plus="on"] [role="navigation"] ::-webkit-scrollbar-track,
html[data-mui-plus="on"] [role="main"]::-webkit-scrollbar-track,
html[data-mui-plus="on"] [role="main"] ::-webkit-scrollbar-track,
html[data-mui-plus="on"] [data-mui-right-sidebar="true"]::-webkit-scrollbar-track,
html[data-mui-plus="on"] [data-mui-right-sidebar="true"] ::-webkit-scrollbar-track,
html[data-mui-plus="on"] [role="navigation"]::-webkit-scrollbar-corner,
html[data-mui-plus="on"] [role="navigation"] ::-webkit-scrollbar-corner,
html[data-mui-plus="on"] [data-mui-right-sidebar="true"]::-webkit-scrollbar-corner,
html[data-mui-plus="on"] [data-mui-right-sidebar="true"] ::-webkit-scrollbar-corner {
  background: transparent !important;
}

html[data-mui-plus="on"] [role="navigation"],
html[data-mui-plus="on"] [role="navigation"] *,
html[data-mui-plus="on"] [data-mui-right-sidebar="true"],
html[data-mui-plus="on"] [data-mui-right-sidebar="true"] * {
  scrollbar-color: var(--mui-scrollbar-thumb) transparent;
}

html[data-mui-plus="on"][data-mui-native-polish="on"] [role="navigation"]::-webkit-scrollbar-thumb,
html[data-mui-plus="on"][data-mui-native-polish="on"] [role="navigation"] ::-webkit-scrollbar-thumb,
html[data-mui-plus="on"][data-mui-native-polish="on"] [role="main"]::-webkit-scrollbar-thumb,
html[data-mui-plus="on"][data-mui-native-polish="on"] [role="main"] ::-webkit-scrollbar-thumb,
html[data-mui-plus="on"][data-mui-native-polish="on"] [data-mui-right-sidebar="true"]::-webkit-scrollbar-thumb,
html[data-mui-plus="on"][data-mui-native-polish="on"] [data-mui-right-sidebar="true"] ::-webkit-scrollbar-thumb {
  background: var(--mui-scrollbar-thumb);
  border-radius: 999px;
}

/* ==========================================================================
   Dark skins: OLED Black, Midnight, Graphite, Mocha
   Each skin only defines its --mui-skin-* palette below. Every rule after the palettes targets
   "any skin but native-plus" and reads colours from those variables, so a new theme is one block.
   Stays 100% compatible with custom sidebar wallpapers & chat themes.
   ========================================================================== */
/* OLED Black palette */
html[data-mui-plus="on"][data-mui-skin="oled"] {
  --mui-skin-bg: #000000;
  --mui-skin-reply: #101013;
  --mui-skin-field: #141417;
  --mui-skin-button: #16161a;
  --mui-skin-popover: #0d0d10;
  --mui-skin-banner: #08080a;
  --mui-skin-overlay: rgba(6, 6, 8, 0.96);
  --mui-skin-controls: rgba(8, 8, 10, 0.96);
  --mui-skin-scrim: rgba(0, 0, 0, 0.96);
  --mui-skin-text: #f5f5f7;
  --mui-skin-text-2: #9ca3af;
}

/* Midnight (deep navy) palette */
html[data-mui-plus="on"][data-mui-skin="midnight"] {
  --mui-skin-bg: #0b1020;
  --mui-skin-reply: #111830;
  --mui-skin-field: #151d38;
  --mui-skin-button: #19223f;
  --mui-skin-popover: #0e1530;
  --mui-skin-banner: #0d1328;
  --mui-skin-overlay: rgba(9, 13, 28, 0.96);
  --mui-skin-controls: rgba(11, 16, 34, 0.96);
  --mui-skin-scrim: rgba(5, 8, 18, 0.96);
  --mui-skin-text: #eef2ff;
  --mui-skin-text-2: #9aa7c7;
}

/* Graphite (between Native+ and OLED) palette */
html[data-mui-plus="on"][data-mui-skin="graphite"] {
  --mui-skin-bg: #121315;
  --mui-skin-reply: #18191b;
  --mui-skin-field: #1d1e21;
  --mui-skin-button: #222326;
  --mui-skin-popover: #17181a;
  --mui-skin-banner: #141517;
  --mui-skin-overlay: rgba(18, 19, 21, 0.96);
  --mui-skin-controls: rgba(20, 21, 23, 0.96);
  --mui-skin-scrim: rgba(8, 8, 9, 0.96);
  --mui-skin-text: #f2f2f3;
  --mui-skin-text-2: #9a9ca1;
}

/* Mocha (warm dark brown) palette */
html[data-mui-plus="on"][data-mui-skin="mocha"] {
  --mui-skin-bg: #14100e;
  --mui-skin-reply: #1c1613;
  --mui-skin-field: #221b17;
  --mui-skin-button: #281f1a;
  --mui-skin-popover: #1a1411;
  --mui-skin-banner: #181210;
  --mui-skin-overlay: rgba(20, 15, 13, 0.96);
  --mui-skin-controls: rgba(24, 18, 15, 0.96);
  --mui-skin-scrim: rgba(8, 6, 5, 0.96);
  --mui-skin-text: #f5ede6;
  --mui-skin-text-2: #b3a398;
}

html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]),
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]) .__fb-dark-mode {
  color-scheme: dark;
  --web-wash: var(--mui-skin-bg) !important;
  --wash: var(--mui-skin-bg) !important;
  --surface-background: var(--mui-skin-bg) !important;
  --card-background: var(--mui-skin-bg) !important;
  --card-background-flat: var(--mui-skin-bg) !important;
  --messenger-card-background: var(--mui-skin-bg) !important;
  --messenger-surface-background: var(--mui-skin-bg) !important;
  --bg-primary: var(--mui-skin-bg) !important;
  --bg-secondary: var(--mui-skin-bg) !important;
  --nav-bar-background: var(--mui-skin-bg) !important;
  --nav-bar-background-gradient: linear-gradient(var(--mui-skin-bg), var(--mui-skin-bg)) !important;
  --messenger-reply-background: var(--mui-skin-reply) !important;
  --comment-background: var(--mui-skin-field) !important;
  --secondary-button-background: var(--mui-skin-button) !important;
  --secondary-button-background-floating: var(--mui-skin-button) !important;
  --hosted-view-selected-state: rgba(255, 255, 255, 0.08) !important;
  --popover-background: var(--mui-skin-popover) !important;
  --card-background-floating: var(--mui-skin-popover) !important;
  --hover-overlay: rgba(255, 255, 255, 0.07) !important;
  --press-overlay: rgba(255, 255, 255, 0.12) !important;
  --divider: rgba(255, 255, 255, 0.08) !important;
  --media-inner-border: rgba(255, 255, 255, 0.08) !important;
  --primary-text: var(--mui-skin-text) !important;
  --secondary-text: var(--mui-skin-text-2) !important;
  --primary-icon: var(--mui-skin-text) !important;
  --mui-surface-ring: rgba(255, 255, 255, 0.09);
  --mui-rs-row-hover: rgba(255, 255, 255, 0.07);
}

html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]),
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]) body,
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]) [id^="mount_0_0"],
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]) [role="banner"],
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]) [role="main"] {
  background-color: var(--mui-skin-bg) !important;
}

html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]) [role="banner"] {
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

/* Left sidebar true OLED black when no custom left wallpaper is set */
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-ls-bg="on"]) [role="navigation"],
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-ls-bg="on"]) [data-mui-left-column="true"],
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-ls-bg="on"]) [data-mui-left-surface="true"] {
  background-color: var(--mui-skin-bg) !important;
}

html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-ls-bg="on"]) [data-mui-left-column="true"] > div,
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-ls-bg="on"]) [role="navigation"] > div,
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-ls-bg="on"]) [role="navigation"] > div > div,
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-ls-bg="on"]) [role="navigation"] > div > div > div,
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-ls-bg="on"]) [role="navigation"] > div > div > div > div,
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-ls-bg="on"]) [role="navigation"] > div > div > div > div > div,
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-ls-bg="on"]) [role="navigation"] > div > div > div > div > div > div,
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-ls-bg="on"]) [role="navigation"] [role="grid"],
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-ls-bg="on"]) [role="navigation"] [role="grid"] > div {
  background-color: transparent !important;
}

html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-ls-bg="on"]) [data-mui-left-search-wrap="true"] {
  background-color: var(--mui-skin-field) !important;
  border: 1px solid rgba(255, 255, 255, 0.08);
}

/* Right sidebar true OLED black when no custom right wallpaper is set */
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-rs-bg="on"]) [data-mui-right-sidebar="true"],
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-rs-bg="on"]) [data-mui-right-sidebar="true"] [data-mui-rs-card="true"] {
  background-color: var(--mui-skin-bg) !important;
}

html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-rs-bg="on"]) [data-mui-right-sidebar="true"] > div,
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-rs-bg="on"]) [data-mui-right-sidebar="true"] > div > div,
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-rs-bg="on"]) [data-mui-right-sidebar="true"] > div > div > div,
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-rs-bg="on"]) [data-mui-right-sidebar="true"] > div > div > div > div,
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-rs-bg="on"]) [data-mui-right-sidebar="true"] > div > div > div > div > div,
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-rs-bg="on"]) [data-mui-right-sidebar="true"] > div > div > div > div > div > div,
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-rs-bg="on"]) [data-mui-right-sidebar="true"] > div > div > div > div > div > div > div,
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-rs-bg="on"]) [data-mui-right-sidebar="true"] > div > div > div > div > div > div > div > div,
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-rs-bg="on"]) [data-mui-right-sidebar="true"] [data-mui-rs-surface="true"],
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-rs-bg="on"]) [data-mui-right-sidebar="true"] [role="complementary"],
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-rs-bg="on"]) [data-mui-right-sidebar="true"] [role="region"],
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-rs-bg="on"]) [data-mui-right-sidebar="true"] [role="tablist"],
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-rs-bg="on"]) [data-mui-right-sidebar="true"] [role="tabpanel"] {
  background-color: transparent !important;
}

html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-ls-bg="on"]) [data-mui-left-surface="true"],
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-rs-bg="on"]) [data-mui-right-sidebar="true"][data-mui-rs-card="true"],
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-rs-bg="on"]) [data-mui-right-sidebar="true"] [data-mui-rs-card="true"] {
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08);
}

html[data-mui-plus="on"][data-mui-native-polish="on"] [role="navigation"] ::-webkit-scrollbar-thumb:hover,
html[data-mui-plus="on"][data-mui-native-polish="on"] [role="main"] ::-webkit-scrollbar-thumb:hover,
html[data-mui-plus="on"][data-mui-native-polish="on"] [data-mui-right-sidebar="true"] ::-webkit-scrollbar-thumb:hover {
  background: var(--mui-scrollbar-thumb-hover);
}

/* Prevent scaled chat rows from clipping horizontally */
html[data-mui-plus="on"][data-mui-hover="on"] [role="navigation"] [role="row"] {
  overflow: visible !important;
  padding-inline: 6px;
}

/* Conversation row card: clean hover zoom + tactile press (zero outer border mismatch!) */
html[data-mui-plus="on"] [data-mui-chat-card="true"] {
  position: relative;
  transform: scale(1) translateZ(0);
  transform-origin: center center;
  will-change: transform;
  transition-property: transform;
  transition-duration: 210ms;
  transition-timing-function: var(--mui-spring-ease);
}

/* Ensure the "..." three-dot menu button inside chat rows is ALWAYS clickable above the card */
html[data-mui-plus="on"] [role="navigation"] [role="row"] button,
html[data-mui-plus="on"] [role="navigation"] [role="row"] [role="button"] {
  z-index: 20 !important;
  pointer-events: auto !important;
}

/* Hovering another conversation row -> smooth scale-up without mismatched border */
html[data-mui-plus="on"][data-mui-hover="on"] [data-mui-chat-card="true"][data-mui-chat-active="false"]:hover {
  transform: scale(var(--mui-hover-scale)) translateZ(0);
  z-index: 6;
}

/* Hovering the currently selected conversation row -> gentler lift */
html[data-mui-plus="on"][data-mui-hover="on"] [data-mui-chat-card="true"][data-mui-chat-active="true"]:hover {
  transform: scale(var(--mui-active-hover-scale)) translateZ(0);
  z-index: 5;
}

/* Avatar pop inside hovered conversation card */
html[data-mui-plus="on"][data-mui-hover="on"] [data-mui-chat-card="true"] img {
  transition-property: transform;
  transition-duration: 210ms;
  transition-timing-function: var(--mui-spring-ease);
}

html[data-mui-plus="on"][data-mui-native-polish="on"] [data-mui-chat-card="true"] img {
  outline: 1px solid var(--mui-img-outline);
  outline-offset: -1px;
}

html[data-mui-plus="on"][data-mui-hover="on"] [data-mui-chat-card="true"]:hover img {
  transform: scale(1.06);
}

/* Tactile press effect (:active + pointerdown attribute) */
html[data-mui-plus="on"][data-mui-press="on"] [data-mui-chat-card="true"]:active,
html[data-mui-plus="on"][data-mui-press="on"] [data-mui-chat-card="true"][data-mui-pressing="true"] {
  transform: scale(var(--mui-press-scale)) translateZ(0) !important;
  transition-duration: 85ms;
  transition-timing-function: ease-out;
}

/* messenger.com's icon column (Chats, Marketplace, Requests, Archive): the open rows lift and press
   like chat rows. Folded, a row is only 44px in a box that clips it, so its icon grows instead */
html[data-mui-plus="on"] [data-mui-switcher] a,
html[data-mui-plus="on"] [data-mui-switcher="collapsed"] a :is(svg, img) {
  transition-property: transform;
  transition-duration: 210ms;
  transition-timing-function: var(--mui-spring-ease);
}

html[data-mui-plus="on"][data-mui-hover="on"] [data-mui-switcher="expanded"] a:hover {
  transform: scale(var(--mui-hover-scale)) translateZ(0);
}

html[data-mui-plus="on"][data-mui-hover="on"] [data-mui-switcher="collapsed"] a:hover :is(svg, img) {
  transform: scale(1.24);
}

html[data-mui-plus="on"][data-mui-press="on"] [data-mui-switcher="expanded"] a:active {
  transform: scale(var(--mui-press-scale)) translateZ(0);
  transition-duration: 85ms;
  transition-timing-function: ease-out;
}

html[data-mui-plus="on"][data-mui-press="on"] [data-mui-switcher="collapsed"] a:active :is(svg, img) {
  transform: scale(0.88);
  transition-duration: 85ms;
  transition-timing-function: ease-out;
}

html[data-mui-plus="on"][data-mui-more-anim="off"] [data-mui-switcher="collapsed"] a :is(svg, img) {
  transition: none !important;
}

/* "i" info button tactile polish */
html[data-mui-plus="on"][data-mui-native-polish="on"] [data-mui-info-btn="true"] {
  transition-property: transform, box-shadow;
  transition-duration: 160ms;
  transition-timing-function: var(--mui-spring-ease);
}

html[data-mui-plus="on"][data-mui-native-polish="on"] [data-mui-info-btn="true"]:hover {
  transform: scale(1.08);
  box-shadow: 0 0 0 4px var(--mui-surface-glow);
}

html[data-mui-plus="on"][data-mui-native-polish="on"] [data-mui-info-btn="true"]:active {
  transform: scale(0.92);
  transition-duration: 75ms;
}

/* Real Right Sidebar Enter & Exit Transitions when clicking "i"
   Animates explicit width + flex-basis + max-width + margin-left with flex-shrink: 0 so flexbox
   never squishes it narrow mid-animation, keeps a clean gap from the chat pane, and prevents reflow! */
html[data-mui-plus="on"] [data-mui-right-sidebar="true"] {
  margin-left: 12px !important;
}

/* Suppress auto-opened right sidebar on thread switch when user's persisted state is CLOSED */
html[data-mui-plus="on"] [data-mui-right-sidebar="true"][data-mui-rs-suppress="true"] {
  display: none !important;
}

html[data-mui-plus="on"][data-mui-sidebar-anim="on"] [data-mui-right-sidebar="true"][data-mui-sidebar-state="pre-enter"] {
  width: 0 !important;
  min-width: 0 !important;
  max-width: 0 !important;
  flex-basis: 0 !important;
  flex-shrink: 0 !important;
  margin-left: 0 !important;
  opacity: 0 !important;
  transform: translateX(48px) !important;
  overflow: hidden !important;
  transition: none !important;
}

html[data-mui-plus="on"][data-mui-sidebar-anim="on"] [data-mui-right-sidebar="true"][data-mui-sidebar-state="entering"] {
  width: var(--mui-rs-col-width, var(--mui-rs-width, 360px)) !important;
  min-width: 0 !important;
  max-width: var(--mui-rs-col-width, var(--mui-rs-width, 360px)) !important;
  flex-basis: var(--mui-rs-col-width, var(--mui-rs-width, 360px)) !important;
  flex-shrink: 0 !important;
  margin-left: 12px !important;
  opacity: 1 !important;
  transform: translateX(0) !important;
  overflow: hidden !important;
  will-change: width, transform, opacity;
  transition-property: width, max-width, flex-basis, margin-left, opacity, transform !important;
  transition-duration: 500ms !important;
  transition-timing-function: var(--mui-spring-ease) !important;
}

html[data-mui-plus="on"][data-mui-sidebar-anim="on"] [data-mui-right-sidebar="true"][data-mui-sidebar-state="pre-close"] {
  width: var(--mui-rs-col-width, var(--mui-rs-width, 360px)) !important;
  min-width: 0 !important;
  max-width: var(--mui-rs-col-width, var(--mui-rs-width, 360px)) !important;
  flex-basis: var(--mui-rs-col-width, var(--mui-rs-width, 360px)) !important;
  flex-shrink: 0 !important;
  margin-left: 12px !important;
  opacity: 1 !important;
  transform: translateX(0) !important;
  overflow: hidden !important;
  transition: none !important;
}

html[data-mui-plus="on"][data-mui-sidebar-anim="on"] [data-mui-right-sidebar="true"][data-mui-sidebar-state="closing"] {
  width: 0 !important;
  min-width: 0 !important;
  max-width: 0 !important;
  flex-basis: 0 !important;
  flex-shrink: 0 !important;
  margin-left: 0 !important;
  opacity: 0 !important;
  transform: translateX(48px) !important;
  overflow: hidden !important;
  pointer-events: none !important;
  will-change: width, transform, opacity;
  transition-property: width, max-width, flex-basis, margin-left, opacity, transform !important;
  transition-duration: 420ms !important;
  transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1) !important;
}

/* messenger.com takes the panel's room from the chat list by dividing the row anew. While "i" does
   that, the chat's share changes in time with the panel rather than in one step */
html[data-mui-plus="on"][data-mui-sidebar-anim="on"] [role="main"][data-mui-main-flex] {
  transition-property: flex-grow, flex-basis !important;
  transition-duration: 500ms !important;
  transition-timing-function: var(--mui-spring-ease) !important;
}

html[data-mui-plus="on"][data-mui-sidebar-anim="on"] [role="main"][data-mui-main-flex="closed"] {
  flex-grow: var(--mui-main-grow) !important;
  flex-basis: var(--mui-main-basis) !important;
  transition-duration: 420ms !important;
  transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1) !important;
}

/* Keep inner sidebar content at full natural width during slide so text/buttons never squish */
html[data-mui-plus="on"][data-mui-sidebar-anim="on"] [data-mui-right-sidebar="true"][data-mui-sidebar-state="pre-enter"] > *,
html[data-mui-plus="on"][data-mui-sidebar-anim="on"] [data-mui-right-sidebar="true"][data-mui-sidebar-state="entering"] > *,
html[data-mui-plus="on"][data-mui-sidebar-anim="on"] [data-mui-right-sidebar="true"][data-mui-sidebar-state="pre-close"] > *,
html[data-mui-plus="on"][data-mui-sidebar-anim="on"] [data-mui-right-sidebar="true"][data-mui-sidebar-state="closing"] > * {
  min-width: var(--mui-rs-col-width, var(--mui-rs-width, 360px)) !important;
  box-sizing: border-box !important;
}

/* Right Sidebar interactive tab hover highlight & tactile press (cohesive Native+ motion) */
html[data-mui-plus="on"] [data-mui-right-sidebar="true"] [data-mui-rs-item="row"] {
  position: relative;
  border-radius: 10px;
  transform: scale(1) translateZ(0);
  transform-origin: center center;
  will-change: transform;
  transition-property: transform, background-color;
  transition-duration: 200ms;
  transition-timing-function: var(--mui-spring-ease);
}

html[data-mui-plus="on"][data-mui-hover="on"] [data-mui-right-sidebar="true"] [data-mui-rs-item="row"]:hover {
  transform: scale(var(--mui-hover-scale)) translateZ(0);
  background-color: var(--mui-rs-row-hover);
  z-index: 4;
}

html[data-mui-plus="on"][data-mui-hover="on"] [data-mui-right-sidebar="true"] [data-mui-rs-item="row"] svg,
html[data-mui-plus="on"][data-mui-hover="on"] [data-mui-right-sidebar="true"] [data-mui-rs-item="row"] img {
  transition-property: transform;
  transition-duration: 200ms;
  transition-timing-function: var(--mui-spring-ease);
}

html[data-mui-plus="on"][data-mui-hover="on"] [data-mui-right-sidebar="true"] [data-mui-rs-item="row"]:hover svg,
html[data-mui-plus="on"][data-mui-hover="on"] [data-mui-right-sidebar="true"] [data-mui-rs-item="row"]:hover img {
  transform: scale(1.08);
}

html[data-mui-plus="on"][data-mui-press="on"] [data-mui-right-sidebar="true"] [data-mui-rs-item="row"]:active {
  transform: scale(var(--mui-press-scale)) translateZ(0) !important;
  transition-duration: 85ms;
  transition-timing-function: ease-out;
}

html[data-mui-plus="on"] [data-mui-right-sidebar="true"] [data-mui-rs-item="circle"] {
  position: relative;
  z-index: 20;
  transform: scale(1) translateZ(0);
  transition-property: transform, box-shadow;
  transition-duration: 180ms;
  transition-timing-function: var(--mui-spring-ease);
}

html[data-mui-plus="on"][data-mui-hover="on"] [data-mui-right-sidebar="true"] [data-mui-rs-item="circle"]:hover {
  transform: scale(1.08) translateZ(0);
}

html[data-mui-plus="on"][data-mui-press="on"] [data-mui-right-sidebar="true"] [data-mui-rs-item="circle"]:active {
  transform: scale(0.92) translateZ(0) !important;
  transition-duration: 80ms;
}

/* ==========================================================================
   Right Sidebar Custom Fixed Background Image
   Uses position: fixed on ::before when open so scrolling NEVER moves the image,
   and switches to position: absolute during enter/close slide animations!
   ========================================================================== */
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"],
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"] .__fb-dark-mode,
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"] .__fb-light-mode,
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"] [data-mui-rs-card="true"],
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"] [data-mui-rs-surface="true"] {
  --surface-background: transparent !important;
  --card-background: transparent !important;
  --card-background-flat: transparent !important;
  --messenger-card-background: transparent !important;
  --messenger-surface-background: transparent !important;
  --web-wash: transparent !important;
  --wash: transparent !important;
  --bg-primary: transparent !important;
  --bg-secondary: transparent !important;
  --secondary-button-background: rgba(255, 255, 255, 0.16) !important;
}

html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"] {
  position: relative !important;
  isolation: isolate !important;
  background-color: transparent !important;
}

html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"]::before {
  content: '';
  position: fixed !important;
  top: var(--mui-rs-top, 56px);
  right: var(--mui-rs-right, 0px);
  bottom: var(--mui-rs-bottom, 0px);
  width: var(--mui-rs-width, 360px);
  border-radius: var(--mui-rs-radius, 12px);
  background-image:
    linear-gradient(
      rgba(0, 0, 0, var(--mui-rs-bg-dim, 0.4)),
      rgba(0, 0, 0, var(--mui-rs-bg-dim, 0.4))
    ),
    var(--mui-rs-bg-image);
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  pointer-events: none;
  z-index: 0;
}

/* Frosted glass blur layer only when blur > 0 (dim is baked into ::before so zero bright corner arc can ever bleed!) */
html[data-mui-plus="on"][data-mui-rs-bg="on"][data-mui-rs-blur="on"] [data-mui-right-sidebar="true"]::after {
  content: '';
  position: fixed !important;
  top: var(--mui-rs-top, 56px);
  right: var(--mui-rs-right, 0px);
  bottom: var(--mui-rs-bottom, 0px);
  width: var(--mui-rs-width, 360px);
  border-radius: var(--mui-rs-radius, 12px);
  clip-path: inset(0 round var(--mui-rs-radius, 12px));
  background-color: transparent;
  backdrop-filter: blur(var(--mui-rs-bg-blur, 0px));
  -webkit-backdrop-filter: blur(var(--mui-rs-bg-blur, 0px));
  pointer-events: none;
  z-index: 0;
}

/* During slide-in/slide-out animations, glide wallpaper + frosted scrim seamlessly with the sidebar card */
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"][data-mui-sidebar-state="pre-enter"]::before,
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"][data-mui-sidebar-state="entering"]::before,
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"][data-mui-sidebar-state="pre-close"]::before,
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"][data-mui-sidebar-state="closing"]::before,
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"][data-mui-sidebar-state="pre-enter"]::after,
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"][data-mui-sidebar-state="entering"]::after,
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"][data-mui-sidebar-state="pre-close"]::after,
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"][data-mui-sidebar-state="closing"]::after {
  position: absolute !important;
  top: var(--mui-rs-inset-top, 0px);
  left: var(--mui-rs-inset-left, 0px);
  right: var(--mui-rs-inset-right, 0px);
  bottom: var(--mui-rs-inset-bottom, 0px);
  width: var(--mui-rs-width, 360px);
  height: calc(100% - var(--mui-rs-inset-top, 0px) - var(--mui-rs-inset-bottom, 0px));
}

/* Keep all interactive sidebar content layered cleanly above the fixed ::before background */
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"] > * {
  position: relative;
  z-index: 1;
}

/* Make Facebook's structural wrapper divs & deep channel cards transparent so the fixed wallpaper
   fills 100% edge-to-edge (including Community/Broadcast Channels & scrollbars!) without touching
   colored badges, online dots, theme swatches, or avatars */
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"] > div,
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"] > div > div,
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"] > div > div > div,
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"] > div > div > div > div,
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"] > div > div > div > div > div,
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"] > div > div > div > div > div > div,
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"] > div > div > div > div > div > div > div,
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"] > div > div > div > div > div > div > div > div,
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"] [data-mui-rs-card="true"],
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"] [data-mui-rs-surface="true"],
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"] [role="complementary"],
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"] [role="region"],
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"] [role="tablist"],
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"] [role="tabpanel"] {
  background-color: transparent !important;
}

/* Enhance text & hover pill legibility over custom photo backgrounds */
html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"] {
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.45);
}

html[data-mui-plus="on"][data-mui-rs-bg="on"][data-mui-theme="light"] [data-mui-right-sidebar="true"] {
  color: #f9fafb;
  --primary-text: #f9fafb;
  --secondary-text: rgba(243, 244, 246, 0.82);
  --primary-icon: #f9fafb;
}

html[data-mui-plus="on"][data-mui-rs-bg="on"][data-mui-hover="on"] [data-mui-right-sidebar="true"] [data-mui-rs-item="row"]:hover {
  background-color: rgba(255, 255, 255, 0.14) !important;
  backdrop-filter: blur(8px);
}

html[data-mui-plus="on"][data-mui-rs-bg="on"] [data-mui-right-sidebar="true"] [data-mui-rs-item="circle"] {
  backdrop-filter: blur(8px);
}

/* ==========================================================================
   Left Sidebar Custom Fixed Background Image
   Uses position: fixed on single [data-mui-left-surface="true"]::before so scrolling
   NEVER moves the wallpaper, and smoothly tracks collapse/expand rail width!
   ========================================================================== */
html[data-mui-plus="on"][data-mui-ls-bg="on"] [data-mui-left-surface="true"] {
  position: relative !important;
  isolation: isolate !important;
  background-color: transparent !important;
  --surface-background: transparent !important;
  --card-background: transparent !important;
  --card-background-flat: transparent !important;
  --messenger-card-background: transparent !important;
  --web-wash: transparent !important;
  --comment-background: rgba(255, 255, 255, 0.12) !important;
  --secondary-button-background: rgba(255, 255, 255, 0.14) !important;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.45);
}

/* Fixed Left Wallpaper: constant expanded width + GPU clip-path shutter so
   expanding/collapsing NEVER re-centers, rescales, or flashes the background image!
   Dim overlay is baked directly into ::before so zero un-dimmed bright corner arc can bleed. */
html[data-mui-plus="on"][data-mui-ls-bg="on"] [data-mui-left-surface="true"]::before {
  content: '';
  position: fixed !important;
  top: var(--mui-ls-top, 56px);
  left: var(--mui-ls-left, 12px);
  width: var(--mui-ls-expanded-width, 360px);
  height: var(--mui-ls-height, calc(100vh - 56px));
  border-radius: var(--mui-ls-radius, 12px);
  clip-path: inset(0 0px 0 0 round var(--mui-ls-radius, 12px));
  background-image:
    linear-gradient(
      rgba(0, 0, 0, var(--mui-ls-bg-dim, 0.45)),
      rgba(0, 0, 0, var(--mui-ls-bg-dim, 0.45))
    ),
    var(--mui-ls-bg-image);
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  pointer-events: none;
  z-index: 0;
  transition-property: clip-path;
  transition-duration: 460ms;
  transition-timing-function: var(--mui-spring-ease);
}

/* Synchronized frosted glass blur overlay for Left Sidebar (only mounted when blur > 0) */
html[data-mui-plus="on"][data-mui-ls-bg="on"][data-mui-ls-blur="on"] [data-mui-left-surface="true"]::after {
  content: '';
  position: fixed !important;
  top: var(--mui-ls-top, 56px);
  left: var(--mui-ls-left, 12px);
  width: var(--mui-ls-expanded-width, 360px);
  height: var(--mui-ls-height, calc(100vh - 56px));
  border-radius: var(--mui-ls-radius, 12px);
  clip-path: inset(0 0px 0 0 round var(--mui-ls-radius, 12px));
  background-color: transparent;
  backdrop-filter: blur(var(--mui-ls-bg-blur, 0px));
  -webkit-backdrop-filter: blur(var(--mui-ls-bg-blur, 0px));
  pointer-events: none;
  z-index: 0;
  transition-property: clip-path;
  transition-duration: 460ms;
  transition-timing-function: var(--mui-spring-ease);
}

html[data-mui-plus="on"][data-mui-ls-bg="on"][data-mui-left-collapsed="true"] [data-mui-left-surface="true"]::before,
html[data-mui-plus="on"][data-mui-ls-bg="on"][data-mui-left-collapsed="true"] [data-mui-left-surface="true"]::after {
  clip-path: inset(0 calc(var(--mui-ls-expanded-width, 360px) - 92px) 0 0 round var(--mui-ls-radius, 12px));
}

html[data-mui-plus="on"][data-mui-ls-bg="on"][data-mui-left-anim="pre-expand"] [data-mui-left-surface="true"]::before,
html[data-mui-plus="on"][data-mui-ls-bg="on"][data-mui-left-anim="pre-expand"] [data-mui-left-surface="true"]::after {
  clip-path: inset(0 calc(var(--mui-ls-expanded-width, 360px) - 92px) 0 0 round var(--mui-ls-radius, 12px)) !important;
  transition: none !important;
}

html[data-mui-plus="on"][data-mui-ls-bg="on"][data-mui-left-anim="expanding"] [data-mui-left-surface="true"]::before,
html[data-mui-plus="on"][data-mui-ls-bg="on"][data-mui-left-anim="expanding"] [data-mui-left-surface="true"]::after {
  clip-path: inset(0 0px 0 0 round var(--mui-ls-radius, 12px)) !important;
  transition-property: clip-path !important;
  transition-duration: 460ms !important;
  transition-timing-function: var(--mui-spring-ease) !important;
}

html[data-mui-plus="on"][data-mui-ls-bg="on"][data-mui-left-anim="pre-collapse"] [data-mui-left-surface="true"]::before,
html[data-mui-plus="on"][data-mui-ls-bg="on"][data-mui-left-anim="pre-collapse"] [data-mui-left-surface="true"]::after {
  clip-path: inset(0 0px 0 0 round var(--mui-ls-radius, 12px)) !important;
  transition: none !important;
}

html[data-mui-plus="on"][data-mui-ls-bg="on"][data-mui-left-anim="collapsing"] [data-mui-left-surface="true"]::before,
html[data-mui-plus="on"][data-mui-ls-bg="on"][data-mui-left-anim="collapsing"] [data-mui-left-surface="true"]::after {
  clip-path: inset(0 calc(var(--mui-ls-expanded-width, 360px) - 92px) 0 0 round var(--mui-ls-radius, 12px)) !important;
  transition-property: clip-path !important;
  transition-duration: 460ms !important;
  transition-timing-function: var(--mui-spring-ease) !important;
}

html[data-mui-plus="on"][data-mui-ls-bg="on"] [data-mui-left-surface="true"] > * {
  position: relative;
  z-index: 1;
}

html[data-mui-plus="on"][data-mui-ls-bg="on"] [data-mui-left-surface="true"] > div,
html[data-mui-plus="on"][data-mui-ls-bg="on"] [data-mui-left-surface="true"] > div > div,
html[data-mui-plus="on"][data-mui-ls-bg="on"] [data-mui-left-surface="true"] > div > div > div,
html[data-mui-plus="on"][data-mui-ls-bg="on"] [data-mui-left-surface="true"] > div > div > div > div,
html[data-mui-plus="on"][data-mui-ls-bg="on"] [data-mui-left-surface="true"] > div > div > div > div > div,
html[data-mui-plus="on"][data-mui-ls-bg="on"] [data-mui-left-surface="true"] > div > div > div > div > div > div,
html[data-mui-plus="on"][data-mui-ls-bg="on"] [data-mui-left-surface="true"] [role="grid"] {
  background-color: transparent !important;
}

html[data-mui-plus="on"][data-mui-ls-bg="on"][data-mui-theme="light"] [data-mui-left-surface="true"] {
  color: #f9fafb;
  --primary-text: #f9fafb;
  --secondary-text: rgba(243, 244, 246, 0.82);
  --primary-icon: #f9fafb;
}

html[data-mui-plus="on"][data-mui-ls-bg="on"] [data-mui-left-search-wrap="true"] {
  backdrop-filter: blur(8px);
}

html[data-mui-plus="on"][data-mui-ls-bg="on"] [data-mui-chat-card="true"][data-mui-chat-active="true"] a {
  backdrop-filter: blur(8px);
}

/* ==========================================================================
   Messenger Left Search Results Panel Optimization
   Keeps search dropdown strictly inside the floating left sidebar card bounds,
   prevents full-page scroll overflow, and harmonizes with OLED & left wallpapers
   ========================================================================== */
html[data-mui-plus="on"] [data-mui-search-panel="true"] {
  height: var(--mui-search-max-h) !important;
  min-height: 0 !important;
  max-height: var(--mui-search-max-h) !important;
  max-width: var(--mui-search-width, 100%) !important;
  overflow-y: auto !important;
  overflow-x: hidden !important;
  overscroll-behavior: contain !important;
  box-sizing: border-box !important;
  border-bottom-left-radius: var(--mui-search-radius, 12px) !important;
  border-bottom-right-radius: var(--mui-search-radius, 12px) !important;
  box-shadow: none !important;
  scrollbar-width: thin;
  scrollbar-color: var(--mui-scrollbar-thumb) transparent;
}

html[data-mui-plus="on"] [data-mui-search-panel="true"] [data-mui-search-inner="true"] {
  height: auto !important;
  min-height: 0 !important;
  max-height: none !important;
  overflow: visible !important;
}

html[data-mui-plus="on"][data-mui-native-polish="on"] [data-mui-search-panel="true"]::-webkit-scrollbar,
html[data-mui-plus="on"][data-mui-native-polish="on"] [data-mui-search-panel="true"] ::-webkit-scrollbar {
  width: 6px;
  height: 6px;
}

html[data-mui-plus="on"] [data-mui-search-panel="true"]::-webkit-scrollbar-track,
html[data-mui-plus="on"] [data-mui-search-panel="true"] ::-webkit-scrollbar-track {
  background: transparent !important;
}

html[data-mui-plus="on"][data-mui-native-polish="on"] [data-mui-search-panel="true"]::-webkit-scrollbar-thumb,
html[data-mui-plus="on"][data-mui-native-polish="on"] [data-mui-search-panel="true"] ::-webkit-scrollbar-thumb {
  background: var(--mui-scrollbar-thumb);
  border-radius: 999px;
}

html[data-mui-plus="on"][data-mui-native-polish="on"] [data-mui-search-panel="true"]::-webkit-scrollbar-thumb:hover,
html[data-mui-plus="on"][data-mui-native-polish="on"] [data-mui-search-panel="true"] ::-webkit-scrollbar-thumb:hover {
  background: var(--mui-scrollbar-thumb-hover);
}

/* OLED Black parity for search results panel */
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-ls-bg="on"]) [data-mui-search-panel="true"] {
  background-color: var(--mui-skin-bg) !important;
  border-top: 1px solid rgba(255, 255, 255, 0.08) !important;
  box-shadow:
    inset 1px 0 0 0 rgba(255, 255, 255, 0.08),
    inset -1px 0 0 0 rgba(255, 255, 255, 0.08),
    inset 0 -1px 0 0 rgba(255, 255, 255, 0.08) !important;
}

html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-ls-bg="on"]) [data-mui-search-panel="true"] > div:not([role="button"]):not(button),
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-ls-bg="on"]) [data-mui-search-panel="true"] > div > div:not([role="button"]):not(button),
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-ls-bg="on"]) [data-mui-search-panel="true"] > div > div > div:not([role="button"]):not(button),
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-ls-bg="on"]) [data-mui-search-panel="true"] [role="listbox"],
html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]):not([data-mui-ls-bg="on"]) [data-mui-search-panel="true"] ul {
  background-color: transparent !important;
}

/* Custom Left Sidebar Wallpaper parity: fade underlying chat list & blend search seamlessly */
html[data-mui-plus="on"][data-mui-ls-bg="on"] [data-mui-left-surface="true"][data-mui-left-search-open="true"] [role="grid"],
html[data-mui-plus="on"][data-mui-ls-bg="on"] [data-mui-left-surface="true"][data-mui-left-search-open="true"] [data-mui-left-fade-collapsed="true"] {
  opacity: 0 !important;
  pointer-events: none !important;
}

html[data-mui-plus="on"][data-mui-ls-bg="on"] [data-mui-search-panel="true"] {
  background-color: transparent !important;
  border-top: 1px solid rgba(255, 255, 255, 0.1) !important;
  text-shadow: 0 1px 3px rgba(0, 0, 0, 0.45);
}

html[data-mui-plus="on"][data-mui-ls-bg="on"] [data-mui-search-panel="true"] > div:not([role="button"]):not(button),
html[data-mui-plus="on"][data-mui-ls-bg="on"] [data-mui-search-panel="true"] > div > div:not([role="button"]):not(button),
html[data-mui-plus="on"][data-mui-ls-bg="on"] [data-mui-search-panel="true"] > div > div > div:not([role="button"]):not(button),
html[data-mui-plus="on"][data-mui-ls-bg="on"] [data-mui-search-panel="true"] > div > div > div > div:not([role="button"]):not(button),
html[data-mui-plus="on"][data-mui-ls-bg="on"] [data-mui-search-panel="true"] [role="listbox"],
html[data-mui-plus="on"][data-mui-ls-bg="on"] [data-mui-search-panel="true"] ul {
  background-color: transparent !important;
}

html[data-mui-plus="on"][data-mui-ls-bg="on"][data-mui-theme="light"] [data-mui-search-panel="true"] {
  color: #f9fafb;
  --primary-text: #f9fafb;
  --secondary-text: rgba(243, 244, 246, 0.82);
  --primary-icon: #f9fafb;
}

/* ==========================================================================
   Symmetrical Floating Left Sidebar Card + Collapsible Rail
   Reshapes left sidebar into a floating rounded card matching the center & right cards,
   with silky 500ms collapse/expand and 1:1 square active highlight
   ========================================================================== */

html[data-mui-plus="on"] [data-mui-left-column="true"] {
  transition-property: width, min-width, max-width, flex-basis;
  transition-duration: 460ms;
  transition-timing-function: var(--mui-spring-ease);
}

/* One beat without transitions: to measure the open layout unseen, and to hand the width back to
   the page at the end of an opening */
html[data-mui-plus="on"][data-mui-left-anim="still"] [data-mui-left-column="true"],
html[data-mui-plus="on"][data-mui-left-anim="still"] [data-mui-left-column="true"] *,
html[data-mui-plus="on"][data-mui-left-anim="still"] [data-mui-left-surface="true"],
html[data-mui-plus="on"][data-mui-left-anim="still"] [data-mui-left-surface="true"] * {
  transition: none !important;
}

/* Explicit px-to-px start/end pinning so left sidebar NEVER snaps from auto! */
html[data-mui-plus="on"][data-mui-left-anim="pre-expand"] [data-mui-left-column="true"]:not([data-mui-left-surface="true"]) {
  width: calc(92px + var(--mui-ls-card-left-gap, 12px)) !important;
  min-width: calc(92px + var(--mui-ls-card-left-gap, 12px)) !important;
  max-width: calc(92px + var(--mui-ls-card-left-gap, 12px)) !important;
  flex-basis: calc(92px + var(--mui-ls-card-left-gap, 12px)) !important;
  transition: none !important;
}

html[data-mui-plus="on"][data-mui-left-anim="pre-expand"] [data-mui-left-surface="true"] {
  width: 92px !important;
  min-width: 92px !important;
  max-width: 92px !important;
  flex-basis: 92px !important;
  transition: none !important;
}

html[data-mui-plus="on"][data-mui-left-anim="pre-collapse"] [data-mui-left-column="true"]:not([data-mui-left-surface="true"]) {
  width: calc(var(--mui-ls-expanded-width, 360px) + var(--mui-ls-card-left-gap, 12px)) !important;
  min-width: calc(var(--mui-ls-expanded-width, 360px) + var(--mui-ls-card-left-gap, 12px)) !important;
  max-width: calc(var(--mui-ls-expanded-width, 360px) + var(--mui-ls-card-left-gap, 12px)) !important;
  flex-basis: calc(var(--mui-ls-expanded-width, 360px) + var(--mui-ls-card-left-gap, 12px)) !important;
  transition: none !important;
}

html[data-mui-plus="on"][data-mui-left-anim="pre-collapse"] [data-mui-left-surface="true"] {
  width: var(--mui-ls-expanded-width, 360px) !important;
  min-width: var(--mui-ls-expanded-width, 360px) !important;
  max-width: var(--mui-ls-expanded-width, 360px) !important;
  flex-basis: var(--mui-ls-expanded-width, 360px) !important;
  transition: none !important;
}

html[data-mui-plus="on"][data-mui-left-anim="expanding"] [data-mui-left-column="true"]:not([data-mui-left-surface="true"]) {
  width: calc(var(--mui-ls-expanded-width, 360px) + var(--mui-ls-card-left-gap, 12px)) !important;
  min-width: calc(var(--mui-ls-expanded-width, 360px) + var(--mui-ls-card-left-gap, 12px)) !important;
  max-width: calc(var(--mui-ls-expanded-width, 360px) + var(--mui-ls-card-left-gap, 12px)) !important;
  flex-basis: calc(var(--mui-ls-expanded-width, 360px) + var(--mui-ls-card-left-gap, 12px)) !important;
  will-change: width;
}

html[data-mui-plus="on"][data-mui-left-anim="expanding"] [data-mui-left-surface="true"] {
  width: var(--mui-ls-expanded-width, 360px) !important;
  min-width: var(--mui-ls-expanded-width, 360px) !important;
  max-width: var(--mui-ls-expanded-width, 360px) !important;
  flex-basis: var(--mui-ls-expanded-width, 360px) !important;
  will-change: width;
}

html[data-mui-plus="on"][data-mui-left-anim="collapsing"] [data-mui-left-column="true"] {
  will-change: width;
}

/* Lock inner content box at full expanded width during expand & collapse!
   The outer [data-mui-left-surface] (overflow: hidden) acts as a sliding clip mask:
   text stays visible as the sidebar opens with ZERO wrapping, ZERO reflow, and ZERO post-expand jump! */
html[data-mui-plus="on"][data-mui-left-anim="pre-expand"] [data-mui-left-surface="true"] > :not([data-mui-left-header-row]),
html[data-mui-plus="on"][data-mui-left-anim="expanding"] [data-mui-left-surface="true"] > :not([data-mui-left-header-row]),
html[data-mui-plus="on"][data-mui-left-anim="pre-collapse"] [data-mui-left-surface="true"] > :not([data-mui-left-header-row]),
html[data-mui-plus="on"][data-mui-left-anim="collapsing"] [data-mui-left-surface="true"] > :not([data-mui-left-header-row]) {
  width: var(--mui-ls-expanded-width, 360px) !important;
  min-width: var(--mui-ls-expanded-width, 360px) !important;
  max-width: var(--mui-ls-expanded-width, 360px) !important;
  box-sizing: border-box !important;
}

/* A header is held at the same width by its margin instead: changing its box-sizing would change
   its height, and the fold button on the title would jump while the list moves */
html[data-mui-plus="on"][data-mui-left-anim="pre-expand"] [data-mui-left-surface="true"] > [data-mui-left-header-row],
html[data-mui-plus="on"][data-mui-left-anim="expanding"] [data-mui-left-surface="true"] > [data-mui-left-header-row],
html[data-mui-plus="on"][data-mui-left-anim="pre-collapse"] [data-mui-left-surface="true"] > [data-mui-left-header-row],
html[data-mui-plus="on"][data-mui-left-anim="collapsing"] [data-mui-left-surface="true"] > [data-mui-left-header-row] {
  width: auto !important;
  min-width: 0 !important;
  max-width: none !important;
  align-self: stretch !important;
  margin-right: calc(100% - var(--mui-ls-expanded-width, 360px)) !important;
}

/* Smooth opacity fade on clipped text during expand (0 -> 1) and collapse (1 -> 0) */
html[data-mui-plus="on"][data-mui-left-anim="pre-expand"] [data-mui-left-hide-collapsed="true"],
html[data-mui-plus="on"][data-mui-left-anim="pre-expand"] [data-mui-left-fade-collapsed="true"] {
  opacity: 0 !important;
  transition: none !important;
}

html[data-mui-plus="on"][data-mui-left-anim="expanding"] [data-mui-left-hide-collapsed="true"],
html[data-mui-plus="on"][data-mui-left-anim="expanding"] [data-mui-left-fade-collapsed="true"] {
  opacity: 1 !important;
  transition-property: opacity !important;
  transition-duration: 320ms !important;
  transition-timing-function: ease-out !important;
}

html[data-mui-plus="on"][data-mui-left-anim="collapsing"] [data-mui-left-hide-collapsed="true"],
html[data-mui-plus="on"][data-mui-left-anim="collapsing"] [data-mui-left-fade-collapsed="true"] {
  opacity: 0 !important;
  pointer-events: none !important;
  transition-property: opacity !important;
  transition-duration: 200ms !important;
  transition-timing-function: ease-out !important;
}

html[data-mui-plus="on"] [data-mui-left-column="true"]:not([data-mui-left-surface="true"]) {
  background-color: transparent !important;
  border-right: none !important;
  overflow: visible !important;
}

html[data-mui-plus="on"] [data-mui-left-surface="true"] {
  margin-top: var(--mui-ls-card-top-gap, 16px) !important;
  margin-bottom: var(--mui-ls-card-bottom-gap, 16px) !important;
  margin-left: var(--mui-ls-card-left-gap, 12px) !important;
  height: calc(100% - var(--mui-ls-card-top-gap, 16px) - var(--mui-ls-card-bottom-gap, 16px)) !important;
  max-height: calc(100vh - var(--mui-banner-h, 56px) - var(--mui-ls-card-top-gap, 16px) - var(--mui-ls-card-bottom-gap, 16px)) !important;
  border-radius: var(--mui-ls-card-radius, 12px) !important;
  overflow: hidden !important;
  box-sizing: border-box !important;
  border-right: none !important;
}

/* What stands ahead of the title (a back button) gives up its width in the rail */
html[data-mui-plus="on"] [data-mui-left-lead="true"] {
  max-width: 48px;
  min-width: 0 !important;
  overflow: hidden !important;
}

html[data-mui-plus="on"][data-mui-left-collapsed="true"] [data-mui-left-lead="true"] {
  max-width: 0 !important;
  margin-left: 0 !important;
  margin-right: 0 !important;
  padding-left: 0 !important;
  padding-right: 0 !important;
}

html[data-mui-plus="on"] [data-mui-left-lead="gone"] {
  display: none !important;
}

html[data-mui-plus="on"][data-mui-left-anim="expanding"] [data-mui-left-lead="true"][data-mui-left-hide-collapsed="true"],
html[data-mui-plus="on"][data-mui-left-anim="collapsing"] [data-mui-left-lead="true"][data-mui-left-hide-collapsed="true"] {
  transition-property: opacity, max-width !important;
  transition-duration: 320ms, 460ms !important;
  transition-timing-function: ease-out, var(--mui-spring-ease) !important;
}

html[data-mui-plus="on"] [data-mui-left-fade-collapsed="true"] {
  transition-property: opacity;
  transition-duration: 280ms;
  transition-timing-function: ease-out;
}

html[data-mui-plus="on"] [data-mui-chats-heading="true"] {
  position: relative !important;
  display: inline-flex !important;
  align-items: center !important;
  cursor: pointer !important;
  user-select: none;
  border-radius: 10px;
  transition-property: color, transform;
  transition-duration: 180ms;
  transition-timing-function: var(--mui-spring-ease);
}

html[data-mui-plus="on"] [data-mui-chats-heading="true"] > * {
  transition-property: opacity;
  transition-duration: 160ms;
  transition-timing-function: ease-out;
}

/* Circular vector sidebar-collapse button (appears on hover over "Đoạn chat" AND stays pinned when collapsed) */
html[data-mui-plus="on"] [data-mui-chats-heading="true"]::before {
  content: '';
  position: absolute;
  left: 10px;
  top: 50%;
  width: var(--mui-ls-search-h, 36px);
  height: var(--mui-ls-search-h, 36px);
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.12);
  opacity: 0;
  transform: translateY(-50%) scale(0.84);
  pointer-events: none;
  transition-property: opacity, transform, background-color;
  transition-duration: 180ms;
  transition-timing-function: var(--mui-spring-ease);
}

html[data-mui-plus="on"][data-mui-theme="light"] [data-mui-chats-heading="true"]::before {
  background: rgba(15, 23, 42, 0.08);
}

html[data-mui-plus="on"] [data-mui-chats-heading="true"]::after {
  content: '';
  position: absolute;
  left: calc(10px + (var(--mui-ls-search-h, 36px) - 20px) / 2);
  top: 50%;
  width: 20px;
  height: 20px;
  background-color: #d4d4d8;
  -webkit-mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23ffffff' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='3.5' y='3.5' width='17' height='17' rx='5'/%3E%3Cline x1='8.75' y1='7.75' x2='8.75' y2='16.25'/%3E%3C/svg%3E");
  mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23ffffff' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='3.5' y='3.5' width='17' height='17' rx='5'/%3E%3Cline x1='8.75' y1='7.75' x2='8.75' y2='16.25'/%3E%3C/svg%3E");
  -webkit-mask-repeat: no-repeat;
  mask-repeat: no-repeat;
  -webkit-mask-position: center;
  mask-position: center;
  -webkit-mask-size: contain;
  mask-size: contain;
  opacity: 0;
  transform: translateY(-50%) scale(0.84);
  pointer-events: none;
  transition-property: opacity, transform;
  transition-duration: 180ms;
  transition-timing-function: var(--mui-spring-ease);
}

html[data-mui-plus="on"][data-mui-theme="light"] [data-mui-chats-heading="true"]::after {
  background-color: #1c1e21;
}

/* Hovering "Đoạn chat" morphs text in-place into the vector collapse button with 0px layout shift! */
html[data-mui-plus="on"] [data-mui-chats-heading="true"]:hover {
  color: transparent !important;
  text-shadow: none !important;
}

html[data-mui-plus="on"] [data-mui-chats-heading="true"]:hover > * {
  opacity: 0 !important;
}

html[data-mui-plus="on"] [data-mui-chats-heading="true"]:hover::before,
html[data-mui-plus="on"] [data-mui-chats-heading="true"]:hover::after {
  opacity: 1;
  transform: translateY(-50%) scale(1);
}

html[data-mui-plus="on"] [data-mui-chats-heading="true"]:active::before,
html[data-mui-plus="on"] [data-mui-chats-heading="true"]:active::after {
  transform: translateY(-50%) scale(0.92);
  transition-duration: 80ms;
}

/* Collapsed compact 92px floating rail (+12px outer left gap, keeping exact internal X=44px centerline!) */
html[data-mui-plus="on"][data-mui-left-collapsed="true"] [data-mui-left-column="true"]:not([data-mui-left-surface="true"]) {
  width: calc(92px + var(--mui-ls-card-left-gap, 12px)) !important;
  min-width: calc(92px + var(--mui-ls-card-left-gap, 12px)) !important;
  max-width: calc(92px + var(--mui-ls-card-left-gap, 12px)) !important;
  flex-basis: calc(92px + var(--mui-ls-card-left-gap, 12px)) !important;
}

html[data-mui-plus="on"][data-mui-left-collapsed="true"] [data-mui-left-surface="true"] {
  width: 92px !important;
  min-width: 92px !important;
  max-width: 92px !important;
  flex-basis: 92px !important;
  overflow-x: hidden !important;
}

/* Compact collapsed rail: hide non-rail components via opacity: 0 (NEVER display: none!)
   so every single row, header, and filter bar preserves its exact expanded box & (X, Y) coordinates! */
html[data-mui-plus="on"][data-mui-left-collapsed="true"]:not([data-mui-left-anim="collapsing"]) [data-mui-left-hide-collapsed="true"]:not([data-mui-temp-reveal="true"]) {
  opacity: 0 !important;
  pointer-events: none !important;
  visibility: hidden !important;
}

html[data-mui-plus="on"][data-mui-left-collapsed="true"] [data-mui-temp-reveal="true"] {
  opacity: 0 !important;
  pointer-events: none !important;
  visibility: visible !important;
  position: absolute !important;
  left: 56px !important;
  right: auto !important;
  top: 50% !important;
  transform: translateY(-50%) !important;
  width: 28px !important;
  height: 28px !important;
}

/* Vertical sections above the chat list (filter tabs, banners) fade invisibly IN PLACE
   with their exact expanded height locked (--mui-ls-fade-h) so every conversation avatar
   stays pinned at its EXACT original Y position (ΔY = 0px)! */
html[data-mui-plus="on"][data-mui-left-collapsed="true"]:not([data-mui-left-anim="collapsing"]) [data-mui-left-fade-collapsed="true"] {
  visibility: hidden !important;
  opacity: 0 !important;
  pointer-events: none !important;
  height: var(--mui-ls-fade-h) !important;
  min-height: var(--mui-ls-fade-h) !important;
  max-height: var(--mui-ls-fade-h) !important;
  box-sizing: border-box !important;
  white-space: nowrap !important;
  overflow: hidden !important;
}

/* Safety-net vertical compensation on [role="grid"] if Facebook dynamically shrinks any header element */
html[data-mui-plus="on"][data-mui-left-collapsed="true"]:not([data-mui-left-anim="collapsing"]) [data-mui-left-surface="true"] [role="grid"] {
  padding-top: calc(var(--mui-ls-grid-base-pt, 0px) + var(--mui-ls-grid-y-offset, 0px)) !important;
}

/* Keep header bar single-line so opacity:0 action buttons never wrap vertically */
html[data-mui-plus="on"][data-mui-left-collapsed="true"] [data-mui-left-header-bar="true"] {
  flex-wrap: nowrap !important;
}

/* Collapse button stays locked as the vector icon IMMEDIATELY when clicked (including during collapsing!)
   so moving the cursor away mid-collapse NEVER flashes back to "Đoạn chat"! */
html[data-mui-plus="on"][data-mui-left-collapsed="true"] [data-mui-chats-heading="true"],
html[data-mui-plus="on"][data-mui-left-anim="pre-collapse"] [data-mui-chats-heading="true"],
html[data-mui-plus="on"][data-mui-left-anim="collapsing"] [data-mui-chats-heading="true"] {
  color: transparent !important;
  text-shadow: none !important;
  white-space: nowrap !important;
  overflow: visible !important;
}

html[data-mui-plus="on"][data-mui-left-collapsed="true"] [data-mui-chats-heading="true"] > *,
html[data-mui-plus="on"][data-mui-left-anim="pre-collapse"] [data-mui-chats-heading="true"] > *,
html[data-mui-plus="on"][data-mui-left-anim="collapsing"] [data-mui-chats-heading="true"] > * {
  opacity: 0 !important;
}

html[data-mui-plus="on"][data-mui-left-collapsed="true"] [data-mui-chats-heading="true"]::before,
html[data-mui-plus="on"][data-mui-left-collapsed="true"] [data-mui-chats-heading="true"]::after,
html[data-mui-plus="on"][data-mui-left-anim="pre-collapse"] [data-mui-chats-heading="true"]::before,
html[data-mui-plus="on"][data-mui-left-anim="pre-collapse"] [data-mui-chats-heading="true"]::after,
html[data-mui-plus="on"][data-mui-left-anim="collapsing"] [data-mui-chats-heading="true"]::before,
html[data-mui-plus="on"][data-mui-left-anim="collapsing"] [data-mui-chats-heading="true"]::after {
  opacity: 1 !important;
  transform: translateY(-50%) scale(1) !important;
}

html[data-mui-plus="on"][data-mui-left-collapsed="true"] [data-mui-chats-heading="true"]:hover::before {
  background: rgba(255, 255, 255, 0.2);
}

html[data-mui-plus="on"][data-mui-theme="light"][data-mui-left-collapsed="true"] [data-mui-chats-heading="true"]:hover::before {
  background: rgba(15, 23, 42, 0.14);
}

/* Search pill smooth px-to-px morphing between full search bar <-> 36x36 circle button
   with synchronized SVG icon glide and placeholder fade (0px vertical shift, 0px end snap!) */
html[data-mui-plus="on"][data-mui-left-anim="pre-collapse"] [data-mui-left-search-wrap="true"] {
  position: relative !important;
  width: var(--mui-ls-search-w, 328px) !important;
  min-width: var(--mui-ls-search-w, 328px) !important;
  max-width: var(--mui-ls-search-w, 328px) !important;
  height: var(--mui-ls-search-h, 36px) !important;
  margin-left: 0 !important;
  border-radius: 999px !important;
  overflow: hidden !important;
  transition: none !important;
}

html[data-mui-plus="on"][data-mui-left-anim="pre-collapse"] [data-mui-left-search-wrap="true"] > *:not(input),
html[data-mui-plus="on"][data-mui-left-anim="collapsing"] [data-mui-left-search-wrap="true"] > *:not(input),
html[data-mui-plus="on"][data-mui-left-anim="pre-expand"] [data-mui-left-search-wrap="true"] > *:not(input),
html[data-mui-plus="on"][data-mui-left-anim="expanding"] [data-mui-left-search-wrap="true"] > *:not(input) {
  position: static !important;
}

html[data-mui-plus="on"][data-mui-left-anim="pre-collapse"] [data-mui-left-search-wrap="true"] svg {
  position: absolute !important;
  left: var(--mui-ls-search-svg-left, 12px) !important;
  top: 50% !important;
  transform: translate(0, -50%) !important;
  margin: 0 !important;
  transition: none !important;
}

html[data-mui-plus="on"][data-mui-left-anim="collapsing"] [data-mui-left-search-wrap="true"] {
  position: relative !important;
  width: var(--mui-ls-search-h, 36px) !important;
  min-width: var(--mui-ls-search-h, 36px) !important;
  max-width: var(--mui-ls-search-h, 36px) !important;
  height: var(--mui-ls-search-h, 36px) !important;
  margin-left: 10px !important;
  border-radius: 50% !important;
  overflow: hidden !important;
  transition-property: width, min-width, max-width, margin-left, border-radius !important;
  transition-duration: 460ms !important;
  transition-timing-function: var(--mui-spring-ease) !important;
}

html[data-mui-plus="on"][data-mui-left-anim="collapsing"] [data-mui-left-search-wrap="true"] svg {
  position: absolute !important;
  /* Not 50%: of a pill that is still growing or shrinking, it would carry the icon out and back */
  left: calc(var(--mui-ls-search-h, 36px) / 2) !important;
  top: 50% !important;
  transform: translate(-50%, -50%) !important;
  margin: 0 !important;
  transition-property: left, transform !important;
  transition-duration: 460ms !important;
  transition-timing-function: var(--mui-spring-ease) !important;
}

html[data-mui-plus="on"][data-mui-left-anim="pre-collapse"] [data-mui-left-search-wrap="true"] input,
html[data-mui-plus="on"][data-mui-left-anim="collapsing"] [data-mui-left-search-wrap="true"] input,
html[data-mui-plus="on"][data-mui-left-anim="pre-expand"] [data-mui-left-search-wrap="true"] input,
html[data-mui-plus="on"][data-mui-left-anim="expanding"] [data-mui-left-search-wrap="true"] input {
  position: absolute !important;
  left: var(--mui-ls-search-input-left, 36px) !important;
  right: 12px !important;
  top: 0 !important;
  bottom: 0 !important;
  width: calc(var(--mui-ls-search-w, 328px) - var(--mui-ls-search-input-left, 36px) - 12px) !important;
  margin: 0 !important;
  padding-left: 0 !important;
}

html[data-mui-plus="on"][data-mui-left-anim="pre-collapse"] [data-mui-left-search-wrap="true"] input {
  opacity: 1 !important;
  transition: none !important;
}

html[data-mui-plus="on"][data-mui-left-anim="collapsing"] [data-mui-left-search-wrap="true"] input {
  opacity: 0 !important;
  pointer-events: none !important;
  transition-property: opacity !important;
  transition-duration: 120ms !important;
  transition-timing-function: ease-out !important;
}

html[data-mui-plus="on"][data-mui-left-anim="pre-expand"] [data-mui-left-search-wrap="true"] {
  position: relative !important;
  width: var(--mui-ls-search-h, 36px) !important;
  min-width: var(--mui-ls-search-h, 36px) !important;
  max-width: var(--mui-ls-search-h, 36px) !important;
  height: var(--mui-ls-search-h, 36px) !important;
  margin-left: 10px !important;
  border-radius: 50% !important;
  overflow: hidden !important;
  transition: none !important;
}

html[data-mui-plus="on"][data-mui-left-anim="pre-expand"] [data-mui-left-search-wrap="true"] svg {
  position: absolute !important;
  /* Not 50%: of a pill that is still growing or shrinking, it would carry the icon out and back */
  left: calc(var(--mui-ls-search-h, 36px) / 2) !important;
  top: 50% !important;
  transform: translate(-50%, -50%) !important;
  margin: 0 !important;
  transition: none !important;
}

html[data-mui-plus="on"][data-mui-left-anim="pre-expand"] [data-mui-left-search-wrap="true"] input {
  opacity: 0 !important;
  transition: none !important;
}

html[data-mui-plus="on"][data-mui-left-anim="expanding"] [data-mui-left-search-wrap="true"] {
  position: relative !important;
  width: var(--mui-ls-search-w, 328px) !important;
  min-width: var(--mui-ls-search-w, 328px) !important;
  max-width: var(--mui-ls-search-w, 328px) !important;
  height: var(--mui-ls-search-h, 36px) !important;
  margin-left: 0 !important;
  border-radius: 999px !important;
  overflow: hidden !important;
  transition-property: width, min-width, max-width, margin-left, border-radius !important;
  transition-duration: 460ms !important;
  transition-timing-function: var(--mui-spring-ease) !important;
}

html[data-mui-plus="on"][data-mui-left-anim="expanding"] [data-mui-left-search-wrap="true"] svg {
  position: absolute !important;
  left: var(--mui-ls-search-svg-left, 12px) !important;
  top: 50% !important;
  transform: translate(0, -50%) !important;
  margin: 0 !important;
  transition-property: left, transform !important;
  transition-duration: 460ms !important;
  transition-timing-function: var(--mui-spring-ease) !important;
}

html[data-mui-plus="on"][data-mui-left-anim="expanding"] [data-mui-left-search-wrap="true"] input {
  opacity: 1 !important;
  transition-property: opacity !important;
  transition-duration: 240ms !important;
  transition-delay: 150ms !important;
  transition-timing-function: ease-out !important;
}

/* Search pill settled collapsed state (matches collapsing end-frame 1:1) */
html[data-mui-plus="on"][data-mui-left-collapsed="true"]:not([data-mui-left-anim="collapsing"]) [data-mui-left-search-wrap="true"] {
  position: relative !important;
  width: var(--mui-ls-search-h, 36px) !important;
  min-width: var(--mui-ls-search-h, 36px) !important;
  max-width: var(--mui-ls-search-h, 36px) !important;
  height: var(--mui-ls-search-h, 36px) !important;
  margin-left: 10px !important;
  margin-right: auto !important;
  padding: 0 !important;
  border-radius: 50% !important;
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  cursor: pointer !important;
  overflow: hidden !important;
}

html[data-mui-plus="on"][data-mui-left-collapsed="true"]:not([data-mui-left-anim="collapsing"]) [data-mui-left-search-wrap="true"] > *:not(input) {
  position: static !important;
  padding: 0 !important;
  margin: 0 !important;
}

html[data-mui-plus="on"][data-mui-left-collapsed="true"]:not([data-mui-left-anim="collapsing"]) [data-mui-left-search-wrap="true"] svg {
  position: absolute !important;
  /* Not 50%: of a pill that is still growing or shrinking, it would carry the icon out and back */
  left: calc(var(--mui-ls-search-h, 36px) / 2) !important;
  top: 50% !important;
  transform: translate(-50%, -50%) !important;
  margin: 0 !important;
  padding: 0 !important;
}

html[data-mui-plus="on"][data-mui-left-collapsed="true"]:not([data-mui-left-anim="collapsing"]) [data-mui-left-search-input="true"],
html[data-mui-plus="on"][data-mui-left-collapsed="true"]:not([data-mui-left-anim="collapsing"]) [data-mui-left-search-wrap="true"] input {
  position: absolute !important;
  inset: 0 !important;
  opacity: 0 !important;
  pointer-events: none !important;
  width: 100% !important;
  height: 100% !important;
  padding: 0 !important;
  margin: 0 !important;
}

/* Conversation rows: NEVER alter row padding/margin/height or avatar left/top offsets!
   Clip card & link width to exact measured height (--mui-ls-card-h, 1:1 square) while
   keeping avatar-box flex-shrink: 0 and hidden text siblings at opacity: 0 (in-flow)! */
html[data-mui-plus="on"][data-mui-left-collapsed="true"]:not([data-mui-left-anim="collapsing"]) [role="navigation"] [data-mui-chat-card="true"],
html[data-mui-plus="on"][data-mui-left-collapsed="true"]:not([data-mui-left-anim="collapsing"]) [role="navigation"] [role="row"][data-mui-chat-card="true"] {
  width: var(--mui-ls-card-h, 72px) !important;
  min-width: var(--mui-ls-card-h, 72px) !important;
  max-width: var(--mui-ls-card-h, 72px) !important;
  padding-right: 0 !important;
  border-radius: 14px !important;
  overflow: hidden !important;
  box-sizing: border-box !important;
}

html[data-mui-plus="on"][data-mui-left-collapsed="true"]:not([data-mui-left-anim="collapsing"]) [data-mui-chat-card="true"] a {
  width: var(--mui-ls-card-h, 72px) !important;
  min-width: var(--mui-ls-card-h, 72px) !important;
  max-width: var(--mui-ls-card-h, 72px) !important;
  padding-right: 0 !important;
  border-radius: 14px !important;
  overflow: hidden !important;
  box-sizing: border-box !important;
}

html[data-mui-plus="on"][data-mui-left-collapsed="true"]:not([data-mui-left-anim="collapsing"]) [data-mui-chat-flex="true"] {
  flex-wrap: nowrap !important;
}

html[data-mui-plus="on"][data-mui-left-collapsed="true"]:not([data-mui-left-anim="collapsing"]) [data-mui-avatar-box="true"] {
  flex-shrink: 0 !important;
}

/* Also animate SVG masked avatars on hover! */
html[data-mui-plus="on"][data-mui-hover="on"] [data-mui-chat-card="true"] svg {
  transition-property: transform;
  transition-duration: 210ms;
  transition-timing-function: var(--mui-spring-ease);
}

html[data-mui-plus="on"][data-mui-hover="on"] [data-mui-chat-card="true"]:hover svg {
  transform: scale(1.06);
}

/* ==========================================================================
   Focus / Zen Mode: Hide or Auto-Hide Facebook Top Navigation Bar
   Reclaims the 56px banner slot cleanly for full-height Messenger workspace
   ========================================================================== */
html[data-mui-plus="on"][data-mui-topbar="hidden"],
html[data-mui-plus="on"][data-mui-topbar="hidden"] .__fb-dark-mode,
html[data-mui-plus="on"][data-mui-topbar="hidden"] .__fb-light-mode,
html[data-mui-plus="on"][data-mui-topbar="auto-hide"],
html[data-mui-plus="on"][data-mui-topbar="auto-hide"] .__fb-dark-mode,
html[data-mui-plus="on"][data-mui-topbar="auto-hide"] .__fb-light-mode {
  --header-height: 0px !important;
}

html[data-mui-plus="on"][data-mui-topbar="hidden"] [data-mui-fb-banner-spacer="true"],
html[data-mui-plus="on"][data-mui-topbar="auto-hide"] [data-mui-fb-banner-spacer="true"] {
  display: none !important;
  height: 0 !important;
  min-height: 0 !important;
}

html[data-mui-plus="on"][data-mui-topbar="hidden"] [data-mui-fb-banner-shell="true"],
html[data-mui-plus="on"][data-mui-topbar="auto-hide"] [data-mui-fb-banner-shell="true"] {
  height: 0 !important;
  min-height: 0 !important;
  margin: 0 !important;
  padding: 0 !important;
  overflow: visible !important;
}

html[data-mui-plus="on"][data-mui-topbar="hidden"] [data-mui-fb-workspace-top="true"],
html[data-mui-plus="on"][data-mui-topbar="auto-hide"] [data-mui-fb-workspace-top="true"] {
  top: 0 !important;
  margin-top: 0 !important;
  padding-top: 0 !important;
}

html[data-mui-plus="on"][data-mui-topbar="hidden"] [data-mui-fb-workspace-fullh="true"],
html[data-mui-plus="on"][data-mui-topbar="auto-hide"] [data-mui-fb-workspace-fullh="true"] {
  height: 100vh !important;
  min-height: 100vh !important;
  max-height: 100vh !important;
}

html[data-mui-plus="on"][data-mui-topbar="hidden"] [role="banner"] {
  display: none !important;
}

html[data-mui-plus="on"][data-mui-topbar="auto-hide"] [role="banner"],
html[data-mui-plus="on"][data-mui-topbar="auto-hide"] [role="banner"] .__fb-dark-mode,
html[data-mui-plus="on"][data-mui-topbar="auto-hide"] [role="banner"] .__fb-light-mode,
html[data-mui-plus="on"][data-mui-topbar="hidden"] [role="dialog"],
html[data-mui-plus="on"][data-mui-topbar="auto-hide"] [role="dialog"],
html[data-mui-plus="on"][data-mui-topbar="hidden"] [data-mui-lightbox-root="true"],
html[data-mui-plus="on"][data-mui-topbar="auto-hide"] [data-mui-lightbox-root="true"] {
  --header-height: var(--mui-topbar-h, 56px) !important;
}

html[data-mui-plus="on"][data-mui-topbar="auto-hide"] [role="banner"] {
  position: fixed !important;
  top: 0 !important;
  left: 0 !important;
  right: 0 !important;
  height: var(--mui-topbar-h, 56px) !important;
  min-height: var(--mui-topbar-h, 56px) !important;
  max-height: var(--mui-topbar-h, 56px) !important;
  background-color: var(--nav-bar-background, #242526) !important;
  border-bottom: 1px solid rgba(255, 255, 255, 0.09);
  z-index: 2147482800 !important;
  transform: translateY(calc(-1 * var(--mui-topbar-h, 56px) - 12px)) !important;
  opacity: 0 !important;
  visibility: hidden !important;
  pointer-events: none !important;
  will-change: transform, opacity;
  transition:
    transform 460ms var(--mui-spring-ease),
    opacity 380ms ease,
    visibility 0ms linear 460ms,
    box-shadow 360ms ease !important;
}

html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"])[data-mui-topbar="auto-hide"] [role="banner"] {
  background-color: var(--mui-skin-banner) !important;
}

html[data-mui-plus="on"][data-mui-topbar="auto-hide"][data-mui-topbar-revealed="true"] [role="banner"] {
  transform: translateY(0) !important;
  opacity: 1 !important;
  visibility: visible !important;
  pointer-events: auto !important;
  box-shadow: 0 12px 34px rgba(0, 0, 0, 0.48) !important;
  transition:
    transform 300ms var(--mui-spring-ease),
    opacity 200ms ease,
    visibility 0ms linear 0ms,
    box-shadow 260ms ease !important;
}

#mui-topbar-hotzone {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: 10px;
  z-index: 2147482799;
  background: transparent;
  pointer-events: auto;
}

/* ==========================================================================
   Collapsed Left Rail Floating Tooltip
   Matches real Facebook sidebar gray in Native+ and turns OLED black in OLED mode
   ========================================================================== */
#mui-rail-tooltip {
  position: fixed;
  z-index: 2147483000;
  pointer-events: none;
  max-width: 248px;
  padding: 7px 11px;
  border-radius: 10px;
  background: rgba(36, 37, 38, 0.96);
  color: #e4e6eb;
  border: 1px solid rgba(255, 255, 255, 0.12);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.42);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif;
  line-height: 1.32;
  opacity: 0;
  transform: translate(-6px, -50%) scale(0.96);
  transition-property: opacity, transform, top;
  transition-duration: 140ms, 160ms, 110ms;
  transition-timing-function: ease-out, var(--mui-spring-ease), ease-out;
  will-change: transform, opacity, top;
}

#mui-rail-tooltip[data-visible="true"] {
  opacity: 1;
  transform: translate(0, -50%) scale(1);
}

#mui-rail-tooltip::before {
  content: '';
  position: absolute;
  left: -5px;
  top: 50%;
  width: 8px;
  height: 8px;
  background: rgba(36, 37, 38, 0.96);
  border-left: 1px solid rgba(255, 255, 255, 0.12);
  border-bottom: 1px solid rgba(255, 255, 255, 0.12);
  transform: translateY(-50%) rotate(45deg);
}

html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]) #mui-rail-tooltip {
  background: var(--mui-skin-overlay);
  color: #f4f4f5;
  border-color: rgba(255, 255, 255, 0.12);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.65);
}

html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]) #mui-rail-tooltip::before {
  background: var(--mui-skin-overlay);
  border-left-color: rgba(255, 255, 255, 0.12);
  border-bottom-color: rgba(255, 255, 255, 0.12);
}

html[data-mui-plus="on"][data-mui-theme="light"][data-mui-skin="native-plus"] #mui-rail-tooltip {
  background: rgba(255, 255, 255, 0.97);
  color: #111827;
  border-color: rgba(15, 23, 42, 0.1);
  box-shadow: 0 10px 26px rgba(15, 23, 42, 0.14);
}

html[data-mui-plus="on"][data-mui-theme="light"][data-mui-skin="native-plus"] #mui-rail-tooltip::before {
  background: rgba(255, 255, 255, 0.97);
  border-left-color: rgba(15, 23, 42, 0.1);
  border-bottom-color: rgba(15, 23, 42, 0.1);
}

#mui-rail-tooltip .mui-rt-title-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

#mui-rail-tooltip .mui-rt-name {
  font-size: 12.5px;
  font-weight: 600;
  letter-spacing: -0.01em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

#mui-rail-tooltip .mui-rt-online {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #22c55e;
  box-shadow: 0 0 0 2px rgba(34, 197, 94, 0.22);
  flex-shrink: 0;
}

#mui-rail-tooltip .mui-rt-unread {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #3b82f6;
  flex-shrink: 0;
  margin-left: auto;
}

#mui-rail-tooltip .mui-rt-snippet {
  margin-top: 2px;
  font-size: 11.5px;
  font-weight: 400;
  color: #a1a1aa;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

html[data-mui-plus="on"][data-mui-theme="light"][data-mui-skin="native-plus"] #mui-rail-tooltip .mui-rt-snippet {
  color: #64748b;
}

/* ==========================================================================
   Like Button Confirmation (Anti-Misclick Quick Like)
   ========================================================================== */
@keyframes mui-like-wiggle {
  0% { transform: scale(1) rotate(0deg); }
  25% { transform: scale(1.12) rotate(-10deg); }
  55% { transform: scale(1.12) rotate(9deg); }
  80% { transform: scale(1.04) rotate(-4deg); }
  100% { transform: scale(1) rotate(0deg); }
}

html[data-mui-plus="on"] [data-mui-like-armed="true"] {
  animation: mui-like-wiggle 280ms var(--mui-spring-ease);
  box-shadow: 0 0 0 2px rgba(250, 250, 250, 0.55) !important;
  border-radius: 999px !important;
}

html[data-mui-plus="on"][data-mui-theme="light"] [data-mui-like-armed="true"] {
  box-shadow: 0 0 0 2px rgba(15, 23, 42, 0.35) !important;
}

#mui-like-confirm-pill {
  position: fixed;
  z-index: 2147483000;
  pointer-events: none;
  padding: 5px 10px;
  border-radius: 999px;
  background: rgba(36, 37, 38, 0.96);
  color: #e4e6eb;
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.42);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif;
  font-size: 11.5px;
  font-weight: 550;
  white-space: nowrap;
  opacity: 0;
  transform: translateY(6px) scale(0.95);
  transition: opacity 140ms ease, transform 160ms var(--mui-spring-ease);
}

#mui-like-confirm-pill[data-visible="true"] {
  opacity: 1;
  transform: translateY(0) scale(1);
}

html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]) #mui-like-confirm-pill {
  background: var(--mui-skin-overlay);
  color: #fafafa;
}

html[data-mui-plus="on"][data-mui-theme="light"][data-mui-skin="native-plus"] #mui-like-confirm-pill {
  background: rgba(255, 255, 255, 0.97);
  color: #111827;
  border-color: rgba(15, 23, 42, 0.12);
  box-shadow: 0 8px 22px rgba(15, 23, 42, 0.14);
}

/* ==========================================================================
   Privacy Shield (Blur conversations, messages, header & right sidebar independently;
   unblur cleanly on hover using filter: none so position: fixed is NEVER trapped!)
   ========================================================================== */
html[data-mui-plus="on"][data-mui-privacy="on"] [role="navigation"] [role="row"] a,
html[data-mui-plus="on"][data-mui-privacy="on"] [role="main"] [role="row"],
html[data-mui-plus="on"][data-mui-privacy="on"] [role="main"] [data-mui-privacy-msgs="true"],
html[data-mui-plus="on"][data-mui-privacy="on"] [role="main"] [data-mui-chat-header="true"],
html[data-mui-plus="on"][data-mui-privacy="on"] [role="main"] [role="textbox"],
html[data-mui-plus="on"][data-mui-privacy="on"] [data-mui-right-sidebar="true"] > * {
  filter: blur(8px) !important;
  transition: filter 170ms ease-out !important;
}

html[data-mui-plus="on"][data-mui-privacy="on"] [role="main"] [role="textbox"] {
  filter: blur(5px) !important;
}

html[data-mui-plus="on"][data-mui-privacy="on"]:not([data-mui-privacy-auto]) [role="navigation"] [role="row"]:hover a,
html[data-mui-plus="on"][data-mui-privacy="on"]:not([data-mui-privacy-auto]) [role="main"] [role="row"]:hover,
html[data-mui-plus="on"][data-mui-privacy="on"]:not([data-mui-privacy-auto]) [role="main"] [data-mui-privacy-msgs="true"]:hover,
html[data-mui-plus="on"][data-mui-privacy="on"]:not([data-mui-privacy-auto]) [role="main"] [data-mui-chat-header="true"]:hover,
html[data-mui-plus="on"][data-mui-privacy="on"]:not([data-mui-privacy-auto]) [role="main"] [role="textbox"]:hover,
html[data-mui-plus="on"][data-mui-privacy="on"]:not([data-mui-privacy-auto]) [role="main"] [role="textbox"]:focus,
html[data-mui-plus="on"][data-mui-privacy="on"]:not([data-mui-privacy-auto]) [data-mui-right-sidebar="true"]:hover > *,
html[data-mui-plus="on"][data-mui-privacy="on"]:not([data-mui-privacy-auto]) [data-mui-right-sidebar="true"]:hover [role="row"] {
  filter: none !important;
}

#mui-privacy-toast {
  position: fixed;
  top: 16px;
  left: 50%;
  z-index: 2147483001;
  pointer-events: none;
  padding: 6px 14px;
  border-radius: 999px;
  background: rgba(36, 37, 38, 0.96);
  color: #e4e6eb;
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: -0.01em;
  opacity: 0;
  transform: translate(-50%, -8px) scale(0.96);
  transition: opacity 150ms ease, transform 180ms var(--mui-spring-ease);
}

#mui-privacy-toast[data-visible="true"] {
  opacity: 1;
  transform: translate(-50%, 0) scale(1);
}

html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]) #mui-privacy-toast {
  background: var(--mui-skin-overlay);
  color: #fafafa;
}

html[data-mui-plus="on"][data-mui-theme="light"][data-mui-skin="native-plus"] #mui-privacy-toast {
  background: rgba(255, 255, 255, 0.97);
  color: #111827;
  border-color: rgba(15, 23, 42, 0.12);
}

/* ==========================================================================
   Context Menus & Emote Popovers: Smooth Pop-In & Ghost Fade-Out Animations
   Uses individual CSS scale/translate so Facebook's transform positioning is untouched
   ========================================================================== */
@keyframes mui-popover-enter {
  0% {
    opacity: 0;
    scale: 0.93;
    translate: 0 -4px;
  }
  100% {
    opacity: 1;
    scale: 1;
    translate: 0 0;
  }
}

@keyframes mui-emote-popover-enter {
  0% {
    opacity: 0;
    scale: 0.92;
    translate: 0 4px;
  }
  100% {
    opacity: 1;
    scale: 1;
    translate: 0 0;
  }
}

html[data-mui-plus="on"] [role="menu"],
html[data-mui-plus="on"] [data-mui-emote-popover="true"] {
  animation: mui-popover-enter 165ms var(--mui-spring-ease) both;
  transform-origin: top center;
}

html[data-mui-plus="on"] [role="menu"][aria-orientation="horizontal"] {
  animation: mui-emote-popover-enter 155ms var(--mui-spring-ease) both;
  transform-origin: bottom center;
}

/* A popup opened by right-click is moved from beside its button to the cursor. The individual
   translate property adds to the page's own transform instead of replacing it */
html[data-mui-plus="on"] [data-mui-at-cursor] {
  translate: var(--mui-cursor-dx, 0px) var(--mui-cursor-dy, 0px) !important;
}

/* Never double-animate nested [role="menu"] inside [role="menu"] (e.g. FB message More actions) */
html[data-mui-plus="on"] [role="menu"] [role="menu"],
html[data-mui-plus="on"] [role="menu"] [data-mui-emote-popover="true"],
html[data-mui-plus="on"] [data-mui-emote-popover="true"] [role="menu"] {
  animation: none !important;
}

[data-mui-popover-ghost="true"],
[data-mui-popover-ghost="true"] * {
  animation: none !important;
}

[data-mui-popover-ghost="true"] {
  position: fixed !important;
  box-sizing: border-box !important;
  margin: 0 !important;
  min-width: 0 !important;
  min-height: 0 !important;
  max-width: none !important;
  max-height: none !important;
  transform-origin: top center !important;
  pointer-events: none !important;
  z-index: 2147482950 !important;
  opacity: 1;
  scale: 1;
  translate: 0 0;
  transition:
    opacity 125ms ease-out,
    scale 125ms ease-out,
    translate 125ms ease-out !important;
  will-change: opacity, scale, translate;
}

[data-mui-popover-ghost="true"][data-mui-ghost-origin="bottom"] {
  transform-origin: bottom center !important;
}

[data-mui-popover-ghost="true"][data-mui-ghost-out="true"] {
  opacity: 0 !important;
  scale: 0.94 !important;
  translate: 0 -4px !important;
}

[data-mui-popover-ghost="true"][data-mui-ghost-origin="bottom"][data-mui-ghost-out="true"] {
  translate: 0 3px !important;
}

/* ==========================================================================
   Centered Reading Width (keeps wide-screen chat streams comfortable to read)
   Uses padding-free centered max-width on message rows & stream wrappers while
   keeping the chat theme background full-bleed and the scrollbar at the far edge
   ========================================================================== */
html[data-mui-plus="on"][data-mui-reading-width="comfortable"] {
  --mui-reading-max-w: 720px;
}

html[data-mui-plus="on"][data-mui-reading-width="compact"] {
  --mui-reading-max-w: 580px;
}

html[data-mui-plus="on"][data-mui-reading-width="comfortable"] [role="main"] [role="row"],
html[data-mui-plus="on"][data-mui-reading-width="compact"] [role="main"] [role="row"],
html[data-mui-plus="on"][data-mui-reading-width="comfortable"] [data-mui-msg-stream="true"] > div,
html[data-mui-plus="on"][data-mui-reading-width="compact"] [data-mui-msg-stream="true"] > div {
  max-width: var(--mui-reading-max-w) !important;
  width: 100% !important;
  margin-left: auto !important;
  margin-right: auto !important;
  box-sizing: border-box !important;
}

html[data-mui-plus="on"][data-mui-reading-width="comfortable"] [data-mui-right-sidebar="true"] [role="row"],
html[data-mui-plus="on"][data-mui-reading-width="compact"] [data-mui-right-sidebar="true"] [role="row"],
html[data-mui-plus="on"][data-mui-reading-width="comfortable"] [data-mui-right-sidebar="true"] [data-mui-msg-stream="true"] > div,
html[data-mui-plus="on"][data-mui-reading-width="compact"] [data-mui-right-sidebar="true"] [data-mui-msg-stream="true"] > div {
  max-width: none !important;
  margin-left: 0 !important;
  margin-right: 0 !important;
}

/* A chat without a theme paints the bubbles' gradient behind the whole list, to show through holes
   in solid rows. Narrowed rows would leave it showing beside them, so it is painted their width */
html[data-mui-plus="on"][data-mui-reading-width="comfortable"] [data-mui-bubble-gradient="true"],
html[data-mui-plus="on"][data-mui-reading-width="compact"] [data-mui-bubble-gradient="true"] {
  background-size: var(--mui-reading-max-w) 100% !important;
  background-position: calc(50% + var(--mui-bubble-shift, 0px)) top !important;
  background-repeat: no-repeat !important;
}

/* A blurred row fades at its edges, which would let that gradient show around it as a frame. It is
   painted at no size rather than removed, so that it can still be told by its background */
html[data-mui-plus="on"][data-mui-privacy="on"] [data-mui-bubble-gradient="true"] {
  background-size: 0 0 !important;
  background-repeat: no-repeat !important;
}

/* A row revealed by hand takes its bubbles' colour back */
html[data-mui-plus="on"][data-mui-privacy="on"]:not([data-mui-privacy-auto]) [data-mui-bubble-gradient="true"] [role="row"]:hover {
  background: var(--mui-bubble-gradient) fixed !important;
}

/* Without rows, hovering reveals the whole list, so the whole gradient comes back */
html[data-mui-plus="on"][data-mui-privacy="on"]:not([data-mui-privacy-auto]) [data-mui-bubble-gradient="true"]:not(:has([role="row"])):hover {
  background-size: var(--mui-reading-max-w, 100%) 100% !important;
}

/* ==========================================================================
   Zoom and rotate on Facebook's own photo viewer (the rail and the photo it moves)
   ========================================================================== */
[data-mui-lightbox-img="true"][data-mui-lightbox-zoomed="true"] {
  cursor: grab !important;
}

[data-mui-lightbox-img="true"][data-mui-lightbox-dragging="true"] {
  cursor: grabbing !important;
  user-select: none !important;
}

#mui-media-controls {
  --mui-mc-radius: 16px;
  --mui-mc-border: 1px;
  --mui-mc-pad: 9px;
  position: fixed;
  top: 76px;
  right: 18px;
  z-index: 2147483002;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  width: 60px;
  padding: var(--mui-mc-pad) 7px;
  border-radius: var(--mui-mc-radius);
  background: rgba(24, 24, 27, 0.92);
  color: #f4f4f5;
  border: var(--mui-mc-border) solid rgba(255, 255, 255, 0.15);
  box-shadow: 0 14px 34px rgba(0, 0, 0, 0.54);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  font-family: -apple-system, BlinkMacSystemFont, 'Inter', 'Segoe UI', Roboto, sans-serif;
}

html[data-mui-plus="on"][data-mui-skin]:not([data-mui-skin="native-plus"]) #mui-media-controls {
  background: var(--mui-skin-controls);
  color: #fafafa;
}

#mui-media-controls .mui-ml-btn {
  border: none;
  background: transparent;
  color: inherit;
  font-family: inherit;
  width: 46px;
  height: 40px;
  padding: 0;
  border-radius: max(
    var(--mui-mc-radius) / 2,
    var(--mui-mc-radius) - var(--mui-mc-border) - var(--mui-mc-pad)
  );
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background-color 120ms ease, opacity 120ms ease, transform 90ms ease;
}

#mui-media-controls .mui-ml-btn svg {
  width: 21px;
  height: 21px;
  display: block;
}

#mui-media-controls .mui-ml-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.14);
}

#mui-media-controls .mui-ml-btn:active:not(:disabled) {
  transform: scale(0.94);
}

#mui-media-controls .mui-ml-btn:disabled {
  opacity: 0.32;
  cursor: not-allowed;
}

#mui-media-controls .mui-ml-zoom {
  width: 100%;
  text-align: center;
  font-size: 12.5px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  opacity: 0.92;
  line-height: 1.2;
  padding: 3px 0;
}

#mui-media-controls .mui-ml-sep {
  width: 30px;
  height: 1px;
  background: rgba(255, 255, 255, 0.16);
  margin: 3px 0;
}

/* ==========================================================================
   "More animation" switched off (the default when the system asks for reduced motion).
   Turns off slide, fade and pop animations: left rail, top bar, tooltips, popovers, like pill,
   privacy toast and the image viewer. Hover motion and tactile press have their own switches
   (data-mui-hover / data-mui-press), so chat cards, the info button and right-sidebar tabs are
   deliberately NOT listed here. The right sidebar slide is gated by data-mui-sidebar-anim, and the
   left rail phases (data-mui-left-anim) are skipped in JS. The lightbox zoom/rotate transition is
   set inline from JS (applyTransform), so !important is required to beat it.
   ========================================================================== */
html[data-mui-plus="on"][data-mui-more-anim="off"] [data-mui-left-column="true"],
html[data-mui-plus="on"][data-mui-more-anim="off"] [data-mui-left-surface="true"]::before,
html[data-mui-plus="on"][data-mui-more-anim="off"] [data-mui-left-surface="true"]::after,
html[data-mui-plus="on"][data-mui-more-anim="off"] [data-mui-left-hide-collapsed="true"],
html[data-mui-plus="on"][data-mui-more-anim="off"] [data-mui-left-fade-collapsed="true"],
html[data-mui-plus="on"][data-mui-more-anim="off"] [data-mui-chats-heading="true"],
html[data-mui-plus="on"][data-mui-more-anim="off"] [data-mui-chats-heading="true"] > *,
html[data-mui-plus="on"][data-mui-more-anim="off"] [data-mui-chats-heading="true"]::before,
html[data-mui-plus="on"][data-mui-more-anim="off"] [data-mui-chats-heading="true"]::after,
html[data-mui-plus="on"][data-mui-more-anim="off"] [data-mui-left-search-wrap="true"],
html[data-mui-plus="on"][data-mui-more-anim="off"] [data-mui-left-search-wrap="true"] svg,
html[data-mui-plus="on"][data-mui-more-anim="off"] [data-mui-left-search-wrap="true"] input,
html[data-mui-plus="on"][data-mui-more-anim="off"][data-mui-topbar="auto-hide"] [role="banner"],
html[data-mui-plus="on"][data-mui-more-anim="off"] #mui-rail-tooltip,
html[data-mui-plus="on"][data-mui-more-anim="off"] #mui-like-confirm-pill,
html[data-mui-plus="on"][data-mui-more-anim="off"] #mui-privacy-toast,
html[data-mui-plus="on"][data-mui-more-anim="off"] [data-mui-like-armed="true"],
html[data-mui-plus="on"][data-mui-more-anim="off"] [role="menu"],
html[data-mui-plus="on"][data-mui-more-anim="off"] [data-mui-emote-popover="true"],
html[data-mui-plus="on"][data-mui-more-anim="off"] [data-mui-popover-ghost="true"],
html[data-mui-plus="on"][data-mui-more-anim="off"] [data-mui-lightbox-img="true"],
html[data-mui-plus="on"][data-mui-more-anim="off"] #mui-media-controls .mui-ml-btn {
  transition: none !important;
  animation: none !important;
}

html[data-mui-plus="on"][data-mui-more-anim="off"] #mui-media-controls .mui-ml-btn:active:not(:disabled) {
  transform: none !important;
}
`;

export function injectPolishStyles(doc: Document = document): void {
  let styleEl = doc.getElementById(POLISH_STYLE_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = doc.createElement('style');
    styleEl.id = POLISH_STYLE_ID;
    (doc.head ?? doc.documentElement).appendChild(styleEl);
  }
  if (styleEl.textContent !== POLISH_STYLES) {
    styleEl.textContent = POLISH_STYLES;
  }
}

export function removePolishStyles(doc: Document = document): void {
  doc.getElementById(POLISH_STYLE_ID)?.remove();
}
