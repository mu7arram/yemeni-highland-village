import type { ReactNode } from 'react';

const ICON_PATHS = {
  goals: 'M6 21V4M6 4h11l-2.5 4L17 12H6',
  villagers:
    'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M15.5 4.4a3.5 3.5 0 0 1 0 6.2M18 14.6c2.1.9 3.5 2.9 3.5 5.4',
  build: 'M5 21V7l2-2h10l2 2v14ZM5 12h14M10 21v-5h4v5M9 8.5h1M14 8.5h1',
  day: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M5 5l1.7 1.7M17.3 17.3 19 19M5 19l1.7-1.7M17.3 6.7 19 5',
  menu: 'M4 6h16M4 12h16M4 18h16',
  sound: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5ZM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11',
  muted: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5ZM16 9.5l5 5M21 9.5l-5 5',
  expand: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  shrink: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  center: 'M12 3v4M12 17v4M3 12h4M17 12h4M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  close: 'M6 6l12 12M18 6 6 18',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  eye: 'M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12ZM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  eyeOff:
    'M3 3l18 18M10.6 10.7a3 3 0 0 0 3.7 3.7M9.4 5.8A10.7 10.7 0 0 1 12 5.5c6.5 0 10 6.5 10 6.5a17.5 17.5 0 0 1-3.1 4M6.2 7.5A17.6 17.6 0 0 0 2 12s3.5 6.5 10 6.5a10.6 10.6 0 0 0 3.2-.5',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  stop: 'M7 7h10v10H7z',
  sun: 'M12 15.8a3.8 3.8 0 1 0 0-7.6 3.8 3.8 0 0 0 0 7.6ZM12 2.8v2M12 19.2v2M4.8 4.8l1.5 1.5M17.7 17.7l1.5 1.5M2.8 12h2M19.2 12h2M4.8 19.2l1.5-1.5M17.7 6.3l1.5-1.5',
  moon: 'M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z',
  alert: 'M12 4L3 19.5h18L12 4ZM12 10v4.2M12 17.2h.01',
} as const;

const ILLUSTRATED_ICONS = {
  towerHouse: (
    <>
      <rect x="5" y="7" width="14" height="14" rx="1.2" fill="#E8CFA8" stroke="#4D2D18" strokeWidth="1.4" />
      <path d="M5 7V5h2.5v2h2.2V5h2.6v2h2.2V5H19v2" fill="#F3E1C3" stroke="#4D2D18" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M5 12h14" stroke="#F6EFE2" strokeWidth="1.4" />
      <path d="M10 21v-4.2a2 2 0 0 1 4 0V21" fill="#6F4023" stroke="#4D2D18" strokeWidth="1.2" />
      <rect x="7.5" y="9" width="2.4" height="2" rx="0.4" fill="#3B5B4E" />
      <rect x="14.1" y="9" width="2.4" height="2" rx="0.4" fill="#3B5B4E" />
      <path d="M7.5 15.2a1.2 1.2 0 0 1 2.4 0v1.3H7.5Z" fill="#FAF4E8" />
      <path d="M14.1 15.2a1.2 1.2 0 0 1 2.4 0v1.3h-2.4Z" fill="#FAF4E8" />
    </>
  ),
  waterVessel: (
    <>
      <path
        d="M9.5 4h5l-0.8 2.6c2.6 1.2 4.3 3.7 4.3 6.9 0 3.7-2.6 6.5-6 6.5s-6-2.8-6-6.5c0-3.2 1.7-5.7 4.3-6.9L9.5 4Z"
        fill="currentColor"
        fillOpacity="0.22"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M8.5 4h7" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M9.2 13.5c0 2 1.3 3.3 2.8 3.3s2.8-1.3 2.8-3.3c0-1.6-2.8-4.2-2.8-4.2s-2.8 2.6-2.8 4.2Z" fill="currentColor" />
    </>
  ),
  stoneBlocks: (
    <>
      <polygon
        points="4,15 11.5,11.5 19,15 11.5,18.5"
        fill="currentColor"
        fillOpacity="0.24"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <polygon
        points="6.5,9.5 12,6.5 17.5,9.5 12,12.5"
        fill="currentColor"
        fillOpacity="0.4"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M4 15v3.2l7.5 3.3 7.5-3.3V15" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </>
  ),
  grainSheaf: (
    <>
      <path d="M12 20.5V5.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path
        d="M12 8.8c-2.6 0-4.6-1.5-5-4 2.6 0 4.6 1.5 5 4ZM12 8.8c2.6 0 4.6-1.5 5-4-2.6 0-4.6 1.5-5 4ZM12 13.8c-2.8 0-4.8-1.5-5.2-4 2.8 0 4.8 1.5 5.2 4ZM12 13.8c2.8 0 4.8-1.5 5.2-4-2.8 0-4.8 1.5-5.2 4Z"
        fill="currentColor"
        fillOpacity="0.3"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </>
  ),
  scrollGoal: (
    <>
      <path
        d="M6.5 5.5A2.5 2.5 0 0 1 9 3h9.5v13.5a2.5 2.5 0 0 1-2.5 2.5H6.5V5.5Z"
        fill="var(--accent-clay)"
        fillOpacity="0.18"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path d="M6.5 5.5a2 2 0 1 0 0 4h2V5.5h-2ZM9.5 8.5h6M9.5 12h4.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="15.2" cy="14.6" r="1.8" fill="var(--accent-clay)" />
    </>
  ),
  villagerPortrait: (
    <>
      <circle cx="12" cy="8.5" r="3.4" fill="var(--accent-clay)" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.7" />
      <path d="M8.7 7.6c1.1-1.3 5.5-1.3 6.6 0" stroke="var(--accent-clay)" strokeWidth="1.8" strokeLinecap="round" />
      <path
        d="M5.5 20c0-3.7 2.9-6 6.5-6s6.5 2.3 6.5 6"
        fill="var(--accent-primary)"
        fillOpacity="0.18"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </>
  ),
  eveningSun: (
    <>
      <path d="M6.5 15a5.5 5.5 0 0 1 11 0" fill="currentColor" fillOpacity="0.26" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M3.5 15h17M6.5 18.2h11M12 4.5v2.2M5.8 7.5l1.5 1.5M18.2 7.5l-1.5 1.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </>
  ),
  system: (
    <>
      <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.8" />
      <path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type HudIconName = keyof typeof ICON_PATHS | keyof typeof ILLUSTRATED_ICONS;

interface HudIconProps {
  readonly name: HudIconName;
  readonly size?: number;
  readonly className?: string;
}

/** Decorative original SVG icon for controls that already carry accessible text or aria-labels. */
export function HudIcon({ name, size = 20, className }: HudIconProps) {
  const mergedClass = className ? `hud-icon ${className}` : 'hud-icon';

  if (name in ILLUSTRATED_ICONS) {
    return (
      <svg
        className={mergedClass}
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill="none"
        aria-hidden="true"
      >
        {ILLUSTRATED_ICONS[name as keyof typeof ILLUSTRATED_ICONS]}
      </svg>
    );
  }

  return (
    <svg
      className={mergedClass}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICON_PATHS[name as keyof typeof ICON_PATHS]} />
    </svg>
  );
}
