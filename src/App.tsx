import { useEffect, useRef, useState } from 'react';
import { createGame } from './game/createGame';

export default function App() {
  const gameContainer = useRef<HTMLDivElement>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    const container = gameContainer.current;
    if (!container) return;

    let game: ReturnType<typeof createGame> | null = null;
    try {
      game = createGame(container);
    } catch {
      setPreviewError('The technical preview canvas could not start in this browser.');
    }

    return () => {
      game?.destroy(true);
      container.replaceChildren();
    };
  }, []);

  return (
    <div className="app-shell">
      <header className="site-header">
        <a className="wordmark" href="#home" aria-label="Yemeni Highland Village home">
          <span className="wordmark-mark" aria-hidden="true">Y</span>
          <span>Yemeni Highland Village</span>
        </a>
        <span className="phase-badge">Foundation phase</span>
      </header>

      <main id="home" className="page-content">
        <section className="intro" aria-labelledby="page-title">
          <p className="eyebrow">A small world in the making</p>
          <h1 id="page-title">A village takes shape, one gentle task at a time.</h1>
          <p className="intro-copy">
            A cozy isometric village-building game inspired by Yemen’s western highlands.
          </p>
        </section>

        <section className="world-panel" aria-labelledby="world-heading">
          <div className="world-panel-heading">
            <div>
              <p className="eyebrow">World preview</p>
              <h2 id="world-heading">The highland village</h2>
            </div>
            <span className="preview-label">Preview scene</span>
          </div>
          <div className="game-frame">
            <div
              ref={gameContainer}
              className="game-canvas"
              hidden={Boolean(previewError)}
            />
            {previewError ? (
              <p className="game-fallback" role="status">
                {previewError}
              </p>
            ) : null}
          </div>
          <p className="world-caption">
            This is a technical preview. The village is not playable yet.
          </p>
        </section>
      </main>

      <footer className="site-footer">
        <span>Inspired by the landscapes and life of Yemen’s western highlands.</span>
        <span>Early development</span>
      </footer>
    </div>
  );
}
