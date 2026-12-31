import { describe, expect, it, vi } from 'vitest';
import {
  attachPanelEscapeListener,
  focusDrawerOnOpen,
  isElementVisibleForFocus,
  restoreOpenerFocusAfterClose,
  type FocusableElementLike,
} from './panelFocus';

function makeControl(visible = true): FocusableElementLike & { focusSpy: ReturnType<typeof vi.fn> } {
  const focusSpy = vi.fn();
  return {
    focus: focusSpy,
    focusSpy,
    disabled: false,
    isConnected: true,
    getClientRects: () => ({ length: visible ? 1 : 0 }),
  };
}

describe('panelFocus — narrow-viewport drawer focus and Escape handling', () => {
  it('detects when an opener is hidden by responsive display:none rules', () => {
    const visibleBtn = makeControl(true);
    const hiddenBtn = makeControl(false);
    const disabledBtn = { ...makeControl(true), disabled: true };
    const detachedBtn = { ...makeControl(true), isConnected: false };

    expect(isElementVisibleForFocus(visibleBtn, null)).toBe(true);
    expect(isElementVisibleForFocus(hiddenBtn, null)).toBe(false);
    expect(isElementVisibleForFocus(disabledBtn, null)).toBe(false);
    expect(isElementVisibleForFocus(detachedBtn, null)).toBe(false);
    expect(isElementVisibleForFocus(null, null)).toBe(false);
  });

  it('transfers focus into the drawer close button or first focusable control on open', () => {
    const closeBtn = makeControl(true);
    const fallbackBtn = makeControl(true);
    const drawer = {
      ...makeControl(true),
      querySelector: () => fallbackBtn,
    };

    expect(focusDrawerOnOpen(drawer, closeBtn)).toBe(true);
    expect(closeBtn.focusSpy).toHaveBeenCalledWith({ preventScroll: true });

    // Falls back to first focusable inside drawer when preferred target is hidden
    const hiddenClose = makeControl(false);
    expect(focusDrawerOnOpen(drawer, hiddenClose)).toBe(true);
    expect(fallbackBtn.focusSpy).toHaveBeenCalledWith({ preventScroll: true });

    // Falls back to drawer container itself when no child focusable is visible
    const emptyDrawer = { ...makeControl(true), querySelector: () => null };
    expect(focusDrawerOnOpen(emptyDrawer, hiddenClose)).toBe(true);
    expect(emptyDrawer.focusSpy).toHaveBeenCalledWith({ preventScroll: true });
  });

  it('restores focus to each panel opener only once the opener is visible again after close', () => {
    const hiddenOpener = makeControl(false);
    expect(restoreOpenerFocusAfterClose(hiddenOpener)).toBe(false);
    expect(hiddenOpener.focusSpy).not.toHaveBeenCalled();

    const panels = ['day', 'goals', 'villagers', 'build', 'menu'] as const;
    const restoredPanels: string[] = [];
    for (const panel of panels) {
      const visibleOpener = makeControl(true);
      expect(restoreOpenerFocusAfterClose(visibleOpener)).toBe(true);
      expect(visibleOpener.focusSpy).toHaveBeenCalledWith({ preventScroll: true });
      restoredPanels.push(panel);
    }
    expect(restoredPanels).toEqual(['day', 'goals', 'villagers', 'build', 'menu']);
  });

  it('closes an open panel on global Escape even if focus fell to document.body, while yielding to Village View', () => {
    let listener: ((event: KeyboardEvent) => void) | undefined;
    const removeSpy = vi.fn();
    const target = {
      addEventListener: (_type: 'keydown', fn: (event: KeyboardEvent) => void) => {
        listener = fn;
      },
      removeEventListener: removeSpy,
    };

    let panelOpen = true;
    let villageView = false;
    const onClose = vi.fn(() => {
      panelOpen = false;
    });

    const detach = attachPanelEscapeListener(
      target,
      () => panelOpen,
      () => villageView,
      onClose,
    );

    const makeKeyEvent = (key: string) => ({
      key,
      defaultPrevented: false,
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
    }) as unknown as KeyboardEvent;

    // Non-Escape keys do nothing
    const enterEvt = makeKeyEvent('Enter');
    listener!(enterEvt);
    expect(onClose).not.toHaveBeenCalled();

    // When Village View is active, panel Escape yields to Village View
    villageView = true;
    const vvEsc = makeKeyEvent('Escape');
    listener!(vvEsc);
    expect(onClose).not.toHaveBeenCalled();

    // When panel is open and Village View is inactive, Escape closes the panel immediately
    villageView = false;
    const escEvt = makeKeyEvent('Escape');
    listener!(escEvt);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(escEvt.preventDefault).toHaveBeenCalledTimes(1);
    expect(escEvt.stopPropagation).toHaveBeenCalledTimes(1);

    detach();
    expect(removeSpy).toHaveBeenCalledTimes(1);
  });
});
