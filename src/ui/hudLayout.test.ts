import appTsx from '../App.tsx?raw';
import appearanceTsx from './AppearanceSection.tsx?raw';
import trayTsx from './VillagerActionTray.tsx?raw';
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

function extractBlock(css: string, header: string): string {
  const start = css.indexOf(header);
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

describe('Direction C Village Management HUD & responsive layout constraints', () => {
  it('uses a single interactive top-left Day control and removes the permanent bottom navigation dock', () => {
    // Only one persistent Day opener button exists (top-left inside hud-status-ribbon)
    const dayMatches = appTsx.match(/panelOpenerRefs\.current\.set\('day'/g) ?? [];
    expect(dayMatches).toHaveLength(1);
    expect(appTsx).toContain('status-day-button');
    expect(appTsx).toContain("aria-expanded={openPanel === 'day'}");
    expect(appTsx).toContain("aria-controls={openPanel === 'day' ? 'hud-drawer' : undefined}");

    // All five management panels remain reachable via panelOpenerRefs
    for (const panel of ['goals', 'villagers', 'build', 'day', 'menu'] as const) {
      expect(appTsx).toContain(`panelOpenerRefs.current.set('${panel}'`);
    }

    // Old permanent bottom dock is gone
    expect(appTsx).not.toContain('className="hud-dock"');
    expect(appTsx).not.toContain('hud-bottom-left');

    // Escape closes the open panel and restores focus to its opener via panelFocus helpers
    expect(appTsx).toContain('attachPanelEscapeListener');
    expect(appTsx).toContain('focusDrawerOnOpen');
    expect(appTsx).toContain('restoreOpenerFocusAfterClose');
    expect(appTsx).toContain('panelOpenerRefs.current.get(returnPanel)');
  });

  it('keeps the collapsible onboarding objective beside Goals and avoids duplicate shortage warnings', () => {
    expect(appTsx).toContain('goalCard.mode === \'active\' && goalCard.activeStep');
    expect(appTsx).toContain('objective-chip');
    expect(appTsx).toContain('aria-expanded={goalExpanded}');
    expect(appTsx).toContain('aria-controls="goal-details"');
    expect(appTsx).toContain('Skip guide');
    expect(appTsx).toContain('renderMapCallout()');
    expect(appTsx).toContain('if (dawnWarning && (!hasChapterCallout || chapterUi.isShortageCallout))');
  });

  it('keeps explicit Stop working, Next idle, and accessible task toggles on desktop and mobile', () => {
    expect(appTsx).toContain('<VillagerActionTray');
    expect(appTsx).toContain('deriveSequentialVillagerTarget');
    expect(appTsx).toContain("window.matchMedia('(max-width: 760px), (max-height: 520px)').matches");

    expect(trayTsx).toContain('action-bar-next');
    expect(trayTsx).toContain('action-button-stop');
    expect(trayTsx).toContain('aria-label="Stop working"');
    expect(trayTsx).toContain("aria-pressed={villager.activeTaskKind === 'gather-water'}");
    expect(trayTsx).toContain("aria-pressed={villager.activeTaskKind === 'gather-stone'}");
    expect(trayTsx).toContain("aria-pressed={villager.activeTaskKind === 'tend-plot'}");
    expect(trayTsx).toContain("aria-pressed={villager.activeTaskKind === 'construct-building'}");

    // Stop button must stay visible on mobile portrait and landscape (never display: none)
    const mobileBlock = extractBlock(appCss, '@media (max-width: 760px)');
    expect(mobileBlock).toMatch(/\.action-button-stop\s*\{[^}]*min-block-size:\s*44px;/);
    expect(mobileBlock).not.toMatch(/\.action-button-stop\s*\{[^}]*display:\s*none;/);
    const landscapeBlock = extractBlock(appCss, '@media (max-height: 520px)');
    expect(landscapeBlock).not.toMatch(/\.action-button-stop\s*\{[^}]*display:\s*none;/);
  });

  it('includes an accessible Appearance selector with System, Light, and Dark options inside Menu', () => {
    expect(appTsx).toContain('<AppearanceSection');
    expect(appearanceTsx).toContain('role="radiogroup"');
    expect(appearanceTsx).toContain('role="radio"');
    expect(appearanceTsx).toContain("value: 'system', label: 'System'");
    expect(appearanceTsx).toContain("value: 'light', label: 'Light'");
    expect(appearanceTsx).toContain("value: 'dark', label: 'Dark'");
    expect(appearanceTsx).toContain('aria-checked={isSelected}');

    // Both light and dark semantic theme palettes exist without continuous backdrop-filter blur
    expect(appCss).toContain(':root[data-theme="light"]');
    expect(appCss).toContain(':root[data-theme="dark"]');
    expect(appCss).not.toContain('backdrop-filter');
  });

  it('preserves responsive portrait, landscape, 200% enlarged-text, safe-area, and Village View protections', () => {
    expect(appCss).toMatch(/\.game-screen\s*\{[^}]*block-size:\s*100dvh;/);
    expect(appCss).toMatch(/\.game-screen\s*\{[^}]*container:\s*hud-viewport\s*\/\s*size;/);
    expect(appCss).toContain('env(safe-area-inset-top');
    expect(appCss).toContain('env(safe-area-inset-bottom');
    expect(appCss).toContain('env(safe-area-inset-left');
    expect(appCss).toContain('env(safe-area-inset-right');

    const narrowPortrait = extractBlock(appCss, '@media (max-width: 540px)');
    expect(narrowPortrait).toMatch(/\.hud-status-ribbon\s*\{[^}]*display:\s*grid;/);
    expect(narrowPortrait).toMatch(/\.hud-resources\s*\{/);

    const landscapeBlock = extractBlock(appCss, '@media (max-height: 520px)');
    expect(landscapeBlock).toMatch(/\.hud-drawer[^{]*\{[^}]*inline-size:\s*min\(26rem/);
    expect(landscapeBlock).toMatch(/\.hud-panel-open\s+\.hud-bottom-center/);

    const enlargedBlock = extractBlock(appCss, '@container hud-viewport (max-block-size: 32.5rem)');
    expect(enlargedBlock).toMatch(/\.hud-drawer[^{]*\{[^}]*inset-block-start:\s*var\(--hud-inset-top\)/);
    expect(enlargedBlock).toMatch(/\.chapter-banner\.objective-chip\s*\{[^}]*overflow-y:\s*auto;/);

    const narrowEnlargedBlock = extractBlock(appCss, '@container hud-viewport (max-inline-size: 16rem)');
    expect(narrowEnlargedBlock).toMatch(/\.hud\s*\{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;[^}]*overflow-y:\s*auto;/);
    expect(narrowEnlargedBlock).toMatch(/\.hud-status-ribbon\s*\{[^}]*display:\s*flex;[^}]*flex-wrap:\s*wrap;/);
    expect(narrowEnlargedBlock).not.toMatch(/\.hud-right-edge\s*\{[^}]*display:\s*none;/);

    // PR #67 Village View safeguards
    expect(appTsx).toContain('VILLAGE_VIEW_EXIT_LABEL');
    expect(appTsx).toContain('deriveVillageViewEntryControlState');
    expect(appTsx).toContain('aria-disabled={villageViewControl.ariaDisabled || undefined}');
    expect(appTsx).toContain('className="hud hud-village-view"');
    expect(appTsx).toContain('villageViewStatusMessage');
    expect(appCss).toMatch(/\.hud\.hud-village-view\s*\{[^}]*align-items:\s*flex-start;[^}]*justify-content:\s*flex-end;[^}]*pointer-events:\s*none;/);
    expect(appCss).toMatch(/\.village-view-restore\s*\{[^}]*min-inline-size:\s*44px;[^}]*min-block-size:\s*44px;/);

    const reducedMotionBlock = extractBlock(appCss, '@media (prefers-reduced-motion: reduce)');
    expect(reducedMotionBlock).toMatch(/\.hud-fade-in\s*\{\s*animation:\s*none;\s*\}/);
  });
});
