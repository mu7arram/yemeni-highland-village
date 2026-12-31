import type { VillagerSnapshot } from '../game/mapBridge';
import { HudIcon } from './HudIcon';
import {
  formatShortActivity,
  type SequentialVillagerTarget,
} from './taskUi';

interface VillagerActionTrayProps {
  readonly villager: VillagerSnapshot;
  readonly swatchIndex: number;
  readonly sequentialTarget: SequentialVillagerTarget;
  readonly onGatherWater: () => void;
  readonly onGatherStone: () => void;
  readonly onTendPlot: () => void;
  readonly onBuildSite: () => void;
  readonly onStopWorking: () => void;
  readonly onSelectNext: () => void;
  readonly onDeselect: () => void;
}

/**
 * Compact contextual villager tray:
 * - Desktop: single compact horizontal row.
 * - Mobile: two compact rows (Row 1: identity + Next idle + close; Row 2: Water | Stone | Tend | Build | Stop).
 * Keeps full accessible names and `>= 44x44` touch targets.
 */
export function VillagerActionTray({
  villager,
  swatchIndex,
  sequentialTarget,
  onGatherWater,
  onGatherStone,
  onTendPlot,
  onBuildSite,
  onStopWorking,
  onSelectNext,
  onDeselect,
}: VillagerActionTrayProps) {
  const hasActiveTask = villager.hasActiveTask;

  return (
    <section
      className={
        hasActiveTask
          ? 'action-bar villager-tray villager-tray-working'
          : 'action-bar villager-tray'
      }
      aria-label="Villager task controls"
    >
      <div className="action-bar-header">
        <div className="action-bar-identity">
          <span
            className={`villager-swatch villager-swatch-villager-${swatchIndex}`}
            aria-hidden="true"
          />
          <p className="villager-activity">
            <strong>{villager.label}</strong>{' '}
            <span className="action-bar-status">
              · {formatShortActivity(villager)}
            </span>
          </p>
        </div>

        <div className="action-bar-header-controls">
          {sequentialTarget.nextVillagerId !== null ? (
            <button
              type="button"
              className="control-button action-bar-next"
              aria-label={
                sequentialTarget.isIdleTarget
                  ? `Select next idle villager (${sequentialTarget.otherIdleCount} idle)`
                  : 'Select next villager'
              }
              onClick={onSelectNext}
            >
              {sequentialTarget.isIdleTarget
                ? `Next idle (${sequentialTarget.otherIdleCount})`
                : 'Next villager'}
            </button>
          ) : null}
          <button
            type="button"
            className="control-button hud-icon-button action-bar-close"
            aria-label="Deselect villager"
            title="Deselect villager"
            onClick={onDeselect}
          >
            <HudIcon name="close" size={16} />
          </button>
        </div>
      </div>

      <div className="action-buttons" role="group" aria-label="Assign villager job">
        <button
          type="button"
          className={
            villager.activeTaskKind === 'gather-water'
              ? 'control-button control-button-primary action-button-active'
              : 'control-button'
          }
          aria-pressed={villager.activeTaskKind === 'gather-water'}
          aria-label="Gather water"
          onClick={onGatherWater}
        >
          {villager.activeTaskKind === 'gather-water' ? (
            <HudIcon name="check" size={14} />
          ) : (
            <HudIcon name="waterVessel" size={15} className="resource-icon-water" />
          )}
          <span>Water</span>
        </button>

        <button
          type="button"
          className={
            villager.activeTaskKind === 'gather-stone'
              ? 'control-button control-button-primary action-button-active'
              : 'control-button'
          }
          aria-pressed={villager.activeTaskKind === 'gather-stone'}
          aria-label="Gather stone"
          onClick={onGatherStone}
        >
          {villager.activeTaskKind === 'gather-stone' ? (
            <HudIcon name="check" size={14} />
          ) : (
            <HudIcon name="stoneBlocks" size={15} className="resource-icon-stone" />
          )}
          <span>Stone</span>
        </button>

        <button
          type="button"
          className={
            villager.activeTaskKind === 'tend-plot'
              ? 'control-button control-button-primary action-button-active'
              : 'control-button'
          }
          aria-pressed={villager.activeTaskKind === 'tend-plot'}
          aria-label="Tend plot"
          onClick={onTendPlot}
        >
          {villager.activeTaskKind === 'tend-plot' ? (
            <HudIcon name="check" size={14} />
          ) : (
            <HudIcon name="grainSheaf" size={15} className="resource-icon-food" />
          )}
          <span>Tend</span>
        </button>

        <button
          type="button"
          className={
            villager.activeTaskKind === 'construct-building'
              ? 'control-button control-button-primary action-button-active'
              : 'control-button'
          }
          aria-pressed={villager.activeTaskKind === 'construct-building'}
          aria-label="Build site"
          onClick={onBuildSite}
        >
          {villager.activeTaskKind === 'construct-building' ? (
            <HudIcon name="check" size={14} />
          ) : (
            <HudIcon name="build" size={15} />
          )}
          <span>Build</span>
        </button>

        {hasActiveTask ? (
          <button
            type="button"
            className="control-button action-button-stop"
            aria-label="Stop working"
            onClick={onStopWorking}
          >
            <HudIcon name="stop" size={14} />
            <span>Stop</span>
          </button>
        ) : null}
      </div>
    </section>
  );
}
