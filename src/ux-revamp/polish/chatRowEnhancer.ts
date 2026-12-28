// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

import { findChatRowCards } from '../messenger/domDetector';
import { threadLinkSelector } from '../messenger/site';

export interface ChatRowEnhancer {
  start: () => void;
  sync: () => number;
  destroy: () => void;
}

export function createChatRowEnhancer(doc: Document = document): ChatRowEnhancer {
  let started = false;
  let taggedCards = new Set<HTMLElement>();
  let activePressCard: HTMLElement | null = null;

  const clearPressing = (): void => {
    if (activePressCard) {
      activePressCard.removeAttribute('data-mui-pressing');
      activePressCard = null;
    }
  };

  const onPointerDown = (event: Event): void => {
    const target = event.target as HTMLElement | null;
    const card = target?.closest?.<HTMLElement>('[data-mui-chat-card="true"]');
    if (!card) return;

    // Do not squish the conversation row when clicking its "..." menu button or right-clicking
    const pe = event as MouseEvent;
    if (pe.button === 2) return;
    const clickedBtn = target?.closest?.<HTMLElement>('button, [role="button"]');
    if (clickedBtn && !clickedBtn.closest(threadLinkSelector())) return;

    const rect = card.getBoundingClientRect();
    const x = Math.round(pe.clientX - rect.left);
    const y = Math.round(pe.clientY - rect.top);

    card.style.setProperty('--mui-px', `${x}px`);
    card.style.setProperty('--mui-py', `${y}px`);
    clearPressing();
    card.setAttribute('data-mui-pressing', 'true');
    activePressCard = card;
  };

  const onPointerRelease = (): void => {
    clearPressing();
  };

  const sync = (): number => {
    const refs = findChatRowCards(doc);
    const nextCards = new Set<HTMLElement>();

    for (const ref of refs) {
      nextCards.add(ref.card);
      if (ref.card.getAttribute('data-mui-chat-card') !== 'true') {
        ref.card.setAttribute('data-mui-chat-card', 'true');
      }
      const nextActive = ref.isActive ? 'true' : 'false';
      if (ref.card.getAttribute('data-mui-chat-active') !== nextActive) {
        ref.card.setAttribute('data-mui-chat-active', nextActive);
      }
    }

    for (const oldCard of taggedCards) {
      if (!nextCards.has(oldCard)) {
        oldCard.removeAttribute('data-mui-chat-card');
        oldCard.removeAttribute('data-mui-chat-active');
        oldCard.removeAttribute('data-mui-pressing');
        oldCard.style.removeProperty('--mui-px');
        oldCard.style.removeProperty('--mui-py');
      }
    }

    taggedCards = nextCards;
    return refs.length;
  };

  return {
    start() {
      if (started) {
        sync();
        return;
      }
      started = true;
      doc.addEventListener('pointerdown', onPointerDown, true);
      window.addEventListener('pointerup', onPointerRelease, true);
      window.addEventListener('pointercancel', onPointerRelease, true);
      window.addEventListener('blur', onPointerRelease);
      sync();
    },

    sync,

    destroy() {
      if (started) {
        doc.removeEventListener('pointerdown', onPointerDown, true);
        window.removeEventListener('pointerup', onPointerRelease, true);
        window.removeEventListener('pointercancel', onPointerRelease, true);
        window.removeEventListener('blur', onPointerRelease);
        started = false;
      }
      clearPressing();
      for (const card of taggedCards) {
        card.removeAttribute('data-mui-chat-card');
        card.removeAttribute('data-mui-chat-active');
        card.removeAttribute('data-mui-pressing');
        card.style.removeProperty('--mui-px');
        card.style.removeProperty('--mui-py');
      }
      taggedCards.clear();
    },
  };
}
