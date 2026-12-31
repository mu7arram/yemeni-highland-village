export interface FocusableElementLike {
  focus(options?: { preventScroll?: boolean }): void;
  disabled?: boolean;
  isConnected?: boolean;
  getClientRects?: () => { readonly length: number };
}

export interface DrawerContainerLike extends FocusableElementLike {
  querySelector?: (selector: string) => FocusableElementLike | null;
}

export interface PanelEscapeTarget {
  addEventListener(type: 'keydown', listener: (event: KeyboardEvent) => void): void;
  removeEventListener(type: 'keydown', listener: (event: KeyboardEvent) => void): void;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/** Checks whether an element is currently visible and able to receive keyboard focus. */
export function isElementVisibleForFocus(
  el: FocusableElementLike | null | undefined,
  getComputedStyleFn: ((node: Element) => { display: string; visibility: string }) | null = typeof window !== 'undefined' &&
  typeof window.getComputedStyle === 'function'
    ? (node) => window.getComputedStyle(node)
    : null,
): boolean {
  if (!el || el.disabled) {
    return false;
  }
  if (el.isConnected === false) {
    return false;
  }
  if (getComputedStyleFn && typeof Element !== 'undefined' && el instanceof Element) {
    const style = getComputedStyleFn(el);
    if (style.display === 'none' || style.visibility === 'hidden') {
      return false;
    }
  }
  if (typeof el.getClientRects === 'function' && el.getClientRects().length === 0) {
    return false;
  }
  return true;
}

/**
 * Moves focus into an open HUD drawer so focus never falls back to `document.body`
 * or stays behind an obscuring overlay when responsive rules hide the opener.
 */
export function focusDrawerOnOpen(
  drawer: DrawerContainerLike | null | undefined,
  preferredTarget: FocusableElementLike | null | undefined,
): boolean {
  if (isElementVisibleForFocus(preferredTarget)) {
    preferredTarget!.focus({ preventScroll: true });
    return true;
  }
  const firstFocusable = drawer?.querySelector?.(FOCUSABLE_SELECTOR) ?? null;
  if (isElementVisibleForFocus(firstFocusable)) {
    firstFocusable!.focus({ preventScroll: true });
    return true;
  }
  if (drawer) {
    drawer.focus({ preventScroll: true });
    return true;
  }
  return false;
}

/** Restores focus to the panel opener once it is visible again after closing the drawer. */
export function restoreOpenerFocusAfterClose(
  opener: FocusableElementLike | null | undefined,
): boolean {
  if (!isElementVisibleForFocus(opener)) {
    return false;
  }
  opener!.focus({ preventScroll: true });
  return true;
}

/**
 * Attaches a global `Escape` listener while a management panel is open so Escape
 * closes the drawer even if focus is not currently inside `.hud`, while yielding
 * to Village View when active.
 */
export function attachPanelEscapeListener(
  target: PanelEscapeTarget,
  isPanelOpen: () => boolean,
  isVillageViewActive: () => boolean,
  onClose: () => void,
): () => void {
  const handler = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented) {
      return;
    }
    if (isVillageViewActive() || !isPanelOpen()) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    onClose();
  };
  target.addEventListener('keydown', handler);
  return () => {
    target.removeEventListener('keydown', handler);
  };
}
