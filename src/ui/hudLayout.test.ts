import appTsx from '../App.tsx?raw';
import { beforeAll, describe, expect, it } from 'vitest';

let appCss = '';

beforeAll(async () => {
  // Load raw CSS without changing tsconfig/vitest config (Vitest stubs `.css?raw` when `css: false`).
  const fsModuleId = 'node:fs';
  const fsModule = (await import(/* @vite-ignore */ fsModuleId)) as {
    readFileSync: (path: URL, encoding: 'utf8') => string;
  };
  appCss = fsModule.readFileSync(new URL('../App.css', import.meta.url), 'utf8');
});

function extractMediaBlock(css: string, mediaHeader: string): string {
  const start = css.indexOf(mediaHeader);
  if (start === -1) return '';
  const openBrace = css.indexOf('{', start);
  if (openBrace === -1) return '';
  let depth = 1;
  let index = openBrace + 1;
  while (index < css.length && depth > 0) {
    if (css[index] === '{') depth += 1;
    else if (css[index] === '}') depth -= 1;
    index += 1;
  }
  return css.slice(openBrace + 1, index - 1);
}

describe('HUD responsive layout constraints', () => {
  it('separates day counter from supplies and keeps portrait resources on a full-width second row', () => {
    // day-counter sits directly inside .hud-top before .hud-resources
    const hudTopStart = appTsx.indexOf('<div className="hud-top">');
    const resourcesStart = appTsx.indexOf('<div className="hud-resources"', hudTopStart);
    const dayCounterStart = appTsx.indexOf('className="resource-counter day-counter"', hudTopStart);
    expect(hudTopStart).toBeGreaterThan(-1);
    expect(dayCounterStart).toBeGreaterThan(hudTopStart);
    expect(dayCounterStart).toBeLessThan(resourcesStart);

    // Portrait media query spans supplies across row 2 with nowrap compact pills
    const portraitBlock = extractMediaBlock(appCss, '@media (max-width: 540px)');
    expect(portraitBlock).toMatch(/\.hud-top\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+auto/);
    expect(portraitBlock).toMatch(/\.hud-top\s*>\s*\.day-counter\s*\{[^}]*grid-column:\s*1;[^}]*grid-row:\s*1;/);
    expect(portraitBlock).toMatch(/\.hud-tools\s*\{[^}]*grid-column:\s*2;[^}]*grid-row:\s*1;/);
    expect(portraitBlock).toMatch(/\.hud-resources\s*\{[^}]*grid-column:\s*1\s*\/\s*-1;[^}]*grid-row:\s*2;/);
    expect(portraitBlock).toMatch(/\.hud-resources\s+\.resource-counter\s*\{[^}]*white-space:\s*nowrap;/);
    expect(portraitBlock).toMatch(/\.hud-resources\s+\.resource-counter\s*>\s*span:not\(\[class\]\)\s*\{\s*display:\s*none;\s*\}/);

    // Desktop/default rules keep day-counter clickable and use dynamic viewport height
    expect(appCss).toMatch(/\.game-screen\s*\{[^}]*block-size:\s*100dvh;/);
    expect(appCss).toMatch(/\.day-counter,\s*\.hud-resources/);
  });

  it('prevents landscape HUD overlap across goal card, toast, zoom controls, drawer, and dock', () => {
    // .hud-toast is a direct grid child of .hud, outside .hud-bottom
    const toastIndex = appTsx.indexOf('className="hud-toast"');
    const bottomIndex = appTsx.indexOf('<div className="hud-bottom">');
    expect(toastIndex).toBeGreaterThan(-1);
    expect(toastIndex).toBeLessThan(bottomIndex);

    const portraitWidthIndex = appCss.indexOf('@media (max-width: 760px)');
    const narrowPortraitIndex = appCss.indexOf('@media (max-width: 540px)');
    const landscapeIndex = appCss.indexOf('@media (max-height: 520px)');
    expect(landscapeIndex).toBeGreaterThan(portraitWidthIndex);
    expect(landscapeIndex).toBeGreaterThan(narrowPortraitIndex);

    const landscapeBlock = extractMediaBlock(appCss, '@media (max-height: 520px)');
    expect(landscapeBlock).toMatch(/\.hud\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+minmax\(0,\s*1fr\);/);
    expect(landscapeBlock).toMatch(/\.hud-goal\s*\{[^}]*grid-column:\s*1;/);
    expect(landscapeBlock).toMatch(/\.hud-goal\s*\{[^}]*overflow-y:\s*auto;/);
    expect(landscapeBlock).toMatch(/\.hud-toast\s*\{[^}]*grid-column:\s*2;[^}]*grid-row:\s*2;[^}]*align-self:\s*start;[^}]*justify-self:\s*end;/);
    expect(landscapeBlock).toMatch(/\.hud-zoom\s*\{[^}]*grid-auto-flow:\s*column;/);
    expect(landscapeBlock).toMatch(/\.dock-button\s*\{[^}]*min-block-size:\s*2\.25rem;/);
    expect(landscapeBlock).toMatch(/\.hud-drawer\s*\{[^}]*z-index:\s*2;[^}]*grid-row:\s*1\s*\/\s*3;/);
    expect(landscapeBlock).toMatch(/\.hud-panel-open\s+\.action-bar,\s*\.hud-panel-open\s+\.hud-toast\s*\{\s*display:\s*none;\s*\}/);
  });

  it('includes sequential villager switcher and accessible active task indicator in the action bar', () => {
    expect(appTsx).toContain('deriveSequentialVillagerTarget');
    expect(appTsx).toContain("window.matchMedia('(max-width: 760px), (max-height: 520px)').matches");
    expect(appTsx).toContain('className="control-button action-bar-next"');
    expect(appTsx).toContain('aria-pressed={selectedVillager.activeTaskKind === \'gather-water\'}');
    expect(appTsx).toContain('aria-pressed={selectedVillager.activeTaskKind === \'gather-stone\'}');
    expect(appTsx).toContain('aria-pressed={selectedVillager.activeTaskKind === \'tend-plot\'}');
    expect(appTsx).toContain('aria-pressed={selectedVillager.activeTaskKind === \'construct-building\'}');
    expect(appCss).toMatch(/\.control-button\.action-button-active\s*\{/);
  });

  it('keeps HUD drawer, zoom controls, and guidance usable at enlarged text sizes and narrow viewports', () => {
    expect(appCss).toMatch(/\.game-screen\s*\{[^}]*container:\s*hud-viewport\s*\/\s*size;/);
    expect(appCss).toMatch(/\.hud-goal\s*\{[^}]*overflow-y:\s*auto;/);
    expect(appCss).toMatch(/\.hud-goal\s*\{[^}]*scroll-padding-block:/);
    expect(appCss).toMatch(/\.hud-goal\s*\{[^}]*pointer-events:\s*auto;/);
    expect(appCss).toMatch(/\.drawer-body\s*\{[^}]*scroll-padding-block:/);

    const narrowBlock = extractMediaBlock(appCss, '@media (max-width: 760px)');
    expect(narrowBlock).toMatch(/\.hud-panel-open\s+\.action-bar,\s*\.hud-panel-open\s+\.hud-toast\s*\{\s*display:\s*none;\s*\}/);

    const enlargedBlock = extractMediaBlock(appCss, '@container hud-viewport (max-block-size: 32.5rem)');
    expect(enlargedBlock).toMatch(/\.hud-goal\s*\{[^}]*grid-column:\s*1;[^}]*overflow-y:\s*auto;/);
    expect(enlargedBlock).toMatch(/\.hud-toast\s*\{[^}]*grid-column:\s*2;[^}]*grid-row:\s*2;[^}]*align-self:\s*start;[^}]*justify-self:\s*end;/);
    expect(enlargedBlock).toMatch(/\.hud-zoom\s*\{[^}]*grid-auto-flow:\s*column;/);
    expect(enlargedBlock).toMatch(/\.hud-drawer\s*\{[^}]*grid-row:\s*1\s*\/\s*3;[^}]*align-self:\s*stretch;/);
    expect(enlargedBlock).toMatch(/\.hud-panel-open\s+\.action-bar,\s*\.hud-panel-open\s+\.hud-toast\s*\{\s*display:\s*none;\s*\}/);
  });

  it('supports accessible Village View entry/restore controls, reduced motion, safe-area padding, and narrow enlarged text', () => {
    expect(appTsx).toContain('VILLAGE_VIEW_EXIT_LABEL');
    expect(appTsx).toContain('deriveVillageViewEntryControlState');
    expect(appTsx).toContain('aria-disabled={villageViewControl.ariaDisabled || undefined}');
    expect(appTsx).toContain('className="hud hud-village-view"');
    expect(appTsx).toContain('villageViewStatusMessage');

    expect(appCss).toMatch(/\.hud\.hud-village-view\s*\{[^}]*align-items:\s*flex-start;[^}]*justify-content:\s*flex-end;[^}]*pointer-events:\s*none;/);
    expect(appCss).toMatch(/\.village-view-restore\s*\{[^}]*min-inline-size:\s*44px;[^}]*min-block-size:\s*44px;/);

    const reducedMotionBlock = extractMediaBlock(appCss, '@media (prefers-reduced-motion: reduce)');
    expect(reducedMotionBlock).toMatch(/\.hud-fade-in\s*\{\s*animation:\s*none;\s*\}/);

    const narrowEnlargedBlock = extractMediaBlock(appCss, '@container hud-viewport (max-inline-size: 16rem)');
    expect(narrowEnlargedBlock).toMatch(/\.hud-top\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\);/);
    expect(narrowEnlargedBlock).toMatch(/\.hud-tools\s*\{[^}]*grid-row:\s*2;/);
    expect(narrowEnlargedBlock).toMatch(/\.hud-resources\s*\{[^}]*grid-row:\s*3;/);
  });
});
