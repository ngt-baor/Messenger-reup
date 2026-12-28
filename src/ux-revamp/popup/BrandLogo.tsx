// SPDX-FileCopyrightText: 2026 Judas Desloria
// SPDX-License-Identifier: MIT

/** The extension logo in reversed colors (white bubble, black face) for the dark panel. */
export function BrandLogo() {
  return (
    <svg class="popup-logo" viewBox="147 147 686 686" aria-hidden="true">
      <path
        fill="#fff"
        d="M490 147C684 147 833 289 833 480C833 671 684 812 490 812C455 812 421 807 390 799Q380 797 370 801L305 830A27.5 27.5 0 0 1 266 805L264 745Q263 733 255 725C187 664 147 578 147 480C147 289 296 147 490 147Z"
      />
      <path
        fill="none"
        stroke="#000"
        stroke-width="74"
        stroke-linecap="round"
        stroke-linejoin="round"
        transform="translate(490 404) scale(.9) translate(-490 -474)"
        d="M287 386V486A76 76 0 0 0 439 486V386M543 386L693 562M693 386L543 562"
      />
      <path
        fill="#000"
        transform="translate(490 640) scale(.5) translate(-490 -490)"
        d="M284 577L385 418C401 393 434 385 460 404L540 463Q552 471 564 463L672 382C688 370 705 388 696 403L596 562C580 587 546 595 520 576L441 517Q429 509 417 517L308 598C292 609 275 592 284 577Z"
      />
    </svg>
  );
}
