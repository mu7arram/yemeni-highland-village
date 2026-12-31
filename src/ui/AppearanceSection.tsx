import { useRef, type KeyboardEvent } from 'react';
import { HudIcon, type HudIconName } from './HudIcon';
import type { ResolvedTheme, ThemePreference } from './themePreferences';

interface ThemeOption {
  readonly value: ThemePreference;
  readonly label: string;
  readonly icon: HudIconName;
}

const THEME_OPTIONS: readonly ThemeOption[] = [
  { value: 'system', label: 'System', icon: 'system' },
  { value: 'light', label: 'Light', icon: 'sun' },
  { value: 'dark', label: 'Dark', icon: 'moon' },
];

interface AppearanceSectionProps {
  readonly preference: ThemePreference;
  readonly resolvedTheme: ResolvedTheme;
  readonly onChange: (next: ThemePreference) => void;
}

/** Accessible appearance selector stored independently of village saves and the day cycle. */
export function AppearanceSection({
  preference,
  resolvedTheme,
  onChange,
}: AppearanceSectionProps) {
  const optionRefs = useRef<Map<ThemePreference, HTMLButtonElement>>(new Map());

  const handleRadioKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (index + 1) % THEME_OPTIONS.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (index - 1 + THEME_OPTIONS.length) % THEME_OPTIONS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = THEME_OPTIONS.length - 1;
    }

    if (nextIndex === null) return;
    event.preventDefault();
    const target = THEME_OPTIONS[nextIndex];
    onChange(target.value);
    optionRefs.current.get(target.value)?.focus();
  };

  const activeBadgeText =
    preference === 'system'
      ? `System (${resolvedTheme === 'dark' ? 'Dark' : 'Light'})`
      : preference === 'dark'
        ? 'Dark'
        : 'Light';

  return (
    <section
      className="menu-section appearance-section"
      aria-labelledby="appearance-heading"
    >
      <div className="appearance-header">
        <h3 id="appearance-heading" className="villager-name">
          Appearance
        </h3>
        <span className="status-badge status-badge-walkable">
          <HudIcon name="check" size={13} />
          <span>{activeBadgeText}</span>
        </span>
      </div>

      <div
        className="theme-segmented"
        role="radiogroup"
        aria-label="Interface appearance"
      >
        {THEME_OPTIONS.map((option, index) => {
          const isSelected = preference === option.value;
          return (
            <button
              key={option.value}
              ref={(el) => {
                if (el) optionRefs.current.set(option.value, el);
                else optionRefs.current.delete(option.value);
              }}
              type="button"
              role="radio"
              aria-checked={isSelected}
              tabIndex={isSelected ? 0 : -1}
              className={
                isSelected ? 'theme-option theme-option-selected' : 'theme-option'
              }
              onClick={() => onChange(option.value)}
              onKeyDown={(event) => handleRadioKeyDown(event, index)}
            >
              <HudIcon name={option.icon} size={16} />
              <span>{option.label}</span>
            </button>
          );
        })}
      </div>

      <p className="appearance-note">
        Follows your device by default. Changes apply immediately, stay independent of the
        village morning, midday, evening, and night cycle, and are saved separately from village
        progress.
      </p>
    </section>
  );
}
