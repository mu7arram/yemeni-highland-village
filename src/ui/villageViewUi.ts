import type { MapController } from '../game/mapBridge';

export const VILLAGE_VIEW_ENTER_LABEL = 'Hide interface';
export const VILLAGE_VIEW_EXIT_LABEL = 'Show interface';
export const VILLAGE_VIEW_PLACEMENT_TOOLTIP =
  'Finish or cancel building placement first';
export const VILLAGE_VIEW_PLACEMENT_DEFERRED_MESSAGE =
  'Confirm or cancel building placement before hiding the interface.';
export const VILLAGE_VIEW_ENTERED_MESSAGE =
  'Village view active. Interface hidden. Press Show interface or Escape to restore controls.';
export const VILLAGE_VIEW_RESTORED_MESSAGE = 'Interface restored.';

export interface VillageViewEnterResult {
  readonly active: boolean;
  readonly deferred: boolean;
  readonly announcement: string;
}

export interface VillageViewExitResult {
  readonly active: false;
  readonly changed: boolean;
  readonly announcement: string | null;
}

export interface VillageViewEntryControlState {
  readonly label: string;
  readonly title: string;
  readonly ariaDisabled: boolean;
}

export type EscapeAction =
  | 'exit-village-view'
  | 'close-panel'
  | 'exit-placement'
  | 'deselect-villager'
  | 'none';

export interface EscapePrecedenceState {
  readonly villageViewActive: boolean;
  readonly openPanel: string | null;
  readonly placementActive: boolean;
  readonly selectedVillagerId: string | null;
}

export interface VillageViewKeyResult {
  readonly handled: boolean;
  readonly blocked: boolean;
}

export type VillageViewRestoreFocusTarget = 'canvas' | 'entry-button';

export function canEnterVillageView(placementActive: boolean): boolean {
  return !placementActive;
}

export function requestEnterVillageView(
  placementActive: boolean,
): VillageViewEnterResult {
  if (!canEnterVillageView(placementActive)) {
    return {
      active: false,
      deferred: true,
      announcement: VILLAGE_VIEW_PLACEMENT_DEFERRED_MESSAGE,
    };
  }
  return {
    active: true,
    deferred: false,
    announcement: VILLAGE_VIEW_ENTERED_MESSAGE,
  };
}

export function requestExitVillageView(
  currentlyActive: boolean,
): VillageViewExitResult {
  if (!currentlyActive) {
    return {
      active: false,
      changed: false,
      announcement: null,
    };
  }
  return {
    active: false,
    changed: true,
    announcement: VILLAGE_VIEW_RESTORED_MESSAGE,
  };
}

export function deriveVillageViewEntryControlState(
  placementActive: boolean,
): VillageViewEntryControlState {
  return {
    label: VILLAGE_VIEW_ENTER_LABEL,
    title: placementActive
      ? VILLAGE_VIEW_PLACEMENT_TOOLTIP
      : VILLAGE_VIEW_ENTER_LABEL,
    ariaDisabled: placementActive,
  };
}

export function resolveEscapeAction(
  state: EscapePrecedenceState,
): EscapeAction {
  if (state.villageViewActive) {
    return 'exit-village-view';
  }
  if (state.openPanel !== null) {
    return 'close-panel';
  }
  if (state.placementActive) {
    return 'exit-placement';
  }
  if (state.selectedVillagerId !== null) {
    return 'deselect-villager';
  }
  return 'none';
}

export function handleVillageViewCanvasKeyDown(
  key: string,
  shiftKey: boolean,
  hasModifier: boolean,
  controller: Pick<MapController, 'panDirection' | 'zoomIn' | 'zoomOut' | 'resetView'>,
  onExit: () => void,
): VillageViewKeyResult {
  if (key === 'Escape') {
    onExit();
    return { handled: true, blocked: false };
  }

  if (hasModifier) {
    return { handled: false, blocked: false };
  }

  switch (key) {
    case 'w':
    case 'W':
      controller.panDirection('up');
      return { handled: true, blocked: false };
    case 's':
    case 'S':
      controller.panDirection('down');
      return { handled: true, blocked: false };
    case 'a':
    case 'A':
      controller.panDirection('left');
      return { handled: true, blocked: false };
    case 'd':
    case 'D':
      controller.panDirection('right');
      return { handled: true, blocked: false };
    case 'ArrowUp':
      if (shiftKey) {
        controller.panDirection('up');
        return { handled: true, blocked: false };
      }
      return { handled: true, blocked: true };
    case 'ArrowDown':
      if (shiftKey) {
        controller.panDirection('down');
        return { handled: true, blocked: false };
      }
      return { handled: true, blocked: true };
    case 'ArrowLeft':
      if (shiftKey) {
        controller.panDirection('left');
        return { handled: true, blocked: false };
      }
      return { handled: true, blocked: true };
    case 'ArrowRight':
      if (shiftKey) {
        controller.panDirection('right');
        return { handled: true, blocked: false };
      }
      return { handled: true, blocked: true };
    case '+':
    case '=':
      controller.zoomIn();
      return { handled: true, blocked: false };
    case '-':
    case '_':
      controller.zoomOut();
      return { handled: true, blocked: false };
    case '0':
    case 'Home':
      controller.resetView();
      return { handled: true, blocked: false };
    case 'b':
    case 'B':
    case 'g':
    case 'G':
    case 't':
    case 'T':
    case 'f':
    case 'F':
    case 'c':
    case 'C':
    case 'v':
    case 'V':
    case '1':
    case '2':
    case '3':
    case '4':
    case '5':
    case '6':
    case '7':
    case '8':
    case '9':
    case 'Enter':
    case ' ':
      return { handled: true, blocked: true };
    default:
      return { handled: false, blocked: false };
  }
}

export interface EscapeListenerTarget {
  addEventListener(type: 'keydown', listener: (event: KeyboardEvent) => void): void;
  removeEventListener(type: 'keydown', listener: (event: KeyboardEvent) => void): void;
}

export function attachVillageViewEscapeListener(
  target: EscapeListenerTarget,
  onExit: () => void,
): () => void {
  const handler = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    onExit();
  };
  target.addEventListener('keydown', handler);
  return () => {
    target.removeEventListener('keydown', handler);
  };
}

export function resolveRestoreFocusTarget(
  exitedVia: 'button' | 'escape',
  canvasWasFocused: boolean,
): VillageViewRestoreFocusTarget {
  return exitedVia === 'escape' && canvasWasFocused ? 'canvas' : 'entry-button';
}
