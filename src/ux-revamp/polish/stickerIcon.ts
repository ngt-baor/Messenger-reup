// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

let maskCounter = 0;

/**
 * The "add sticker" icon, redrawn as vector from the picture the user supplied: a rounded square with a
 * face, a bite taken out of the lower right corner and a circled plus in that gap. It paints with
 * `currentColor`, so the tab picks up the colour the surrounding CSS gives it.
 */
export function stickerLibraryIconSvg(size = 28): string {
  maskCounter += 1;
  const id = `mui-st-mask-${maskCounter}`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" ` +
    `aria-hidden="true" focusable="false">` +
    `<defs><mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">` +
    `<rect width="24" height="24" fill="#fff"/>` +
    `<circle cx="18.2" cy="18.2" r="6.7" fill="#000"/>` +
    `<ellipse cx="8.4" cy="9.3" rx="1.15" ry="1.55" fill="#000"/>` +
    `<ellipse cx="14.1" cy="9.3" rx="1.15" ry="1.55" fill="#000"/>` +
    `<path d="M7.4 13.6c1.5 2.2 4.4 2.8 6.4 1.2" fill="none" stroke="#000" stroke-width="1.6" stroke-linecap="round"/>` +
    `</mask></defs>` +
    `<rect x="2.2" y="2.2" width="17.6" height="17.6" rx="4.8" fill="currentColor" mask="url(#${id})"/>` +
    `<circle cx="18.2" cy="18.2" r="4.7" fill="none" stroke="currentColor" stroke-width="1.5"/>` +
    `<path d="M18.2 16.1v4.2M16.1 18.2h4.2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>` +
    `</svg>`
  );
}

/** A plain plus, used for the first tile of the sticker grid. */
export function plusIconSvg(size = 32): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" ` +
    `aria-hidden="true" focusable="false">` +
    `<path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>` +
    `</svg>`
  );
}

function stroked(inner: string, size: number): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" ` +
    `fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ` +
    `aria-hidden="true" focusable="false">${inner}</svg>`
  );
}

export function rotateLeftIconSvg(size = 20): string {
  return stroked('<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.7"/><path d="M4 4v4.7h4.7"/>', size);
}

export function rotateRightIconSvg(size = 20): string {
  return stroked('<path d="M20 12a8 8 0 1 1-2.4-5.7L20 8.7"/><path d="M20 4v4.7h-4.7"/>', size);
}

/** "Original": a framed picture. */
export function originalIconSvg(size = 28): string {
  return stroked(
    '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="m4.5 17 4.6-4.4 3.3 3 3-2.6 4.6 4"/>',
    size,
  );
}

const SUBJECT =
  '<circle cx="12" cy="8.6" r="3.7"/><path d="M5 20c0-3.9 3.1-6.6 7-6.6s7 2.7 7 6.6z"/>';

/** "No outline": the subject on its own. */
export function cutoutIconSvg(size = 28): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" ` +
    `fill="currentColor" aria-hidden="true" focusable="false">${SUBJECT}</svg>`
  );
}

/** "Outlined": the same subject with a ring around it. */
export function outlinedIconSvg(size = 28): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" ` +
    `fill="currentColor" aria-hidden="true" focusable="false">${SUBJECT}` +
    `<g transform="translate(12 12) scale(1.22) translate(-12 -12)" fill="none" stroke="currentColor" ` +
    `stroke-width="1.2" stroke-linejoin="round">${SUBJECT}</g></svg>`
  );
}

/** A small sparkle, for the "remove the background" row. Paints with `currentColor`. */
export function sparkleIconSvg(size = 20): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="${size}" height="${size}" ` +
    `aria-hidden="true" focusable="false">` +
    `<path d="M10 3.2l1.6 4.7 4.7 1.6-4.7 1.6L10 15.8l-1.6-4.7L3.7 9.5l4.7-1.6z" fill="currentColor"/>` +
    `<path d="M18 13.5l.9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9z" fill="currentColor"/>` +
    `</svg>`
  );
}

/**
 * Safely mounts an SVG string into an element using DOMParser (avoids Facebook TrustedHTML CSP errors).
 */
export function setSvgContent(el: Element, svgMarkup: string, extraText?: string): void {
  const doc = el.ownerDocument;
  if (typeof DOMParser !== 'undefined') {
    const parsed = new DOMParser().parseFromString(svgMarkup, 'image/svg+xml');
    const svgNode = parsed.documentElement;
    if (svgNode && svgNode.nodeName.toLowerCase() === 'svg') {
      const nodes: Node[] = [doc.importNode(svgNode, true)];
      if (extraText !== undefined) {
        const span = doc.createElement('span');
        span.textContent = extraText;
        nodes.push(span);
      }
      el.replaceChildren(...nodes);
      return;
    }
  }
  el.textContent = extraText ?? '';
}
