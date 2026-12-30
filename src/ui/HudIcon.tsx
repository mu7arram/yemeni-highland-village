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
} as const;

export type HudIconName = keyof typeof ICON_PATHS;

/** Decorative line icon for buttons that already have an accessible name. */
export function HudIcon({ name }: { readonly name: HudIconName }) {
  return (
    <svg
      className="hud-icon"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  );
}
