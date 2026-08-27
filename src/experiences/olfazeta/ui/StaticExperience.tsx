import { useEffect, useRef } from 'react';
import { PerfumeScene } from '../scene/PerfumeScene';
import { PRODUCT, PRODUCT_PARTS, PRODUCT_SPECS } from '../data/product';
import { CAPTIONS } from '../data/narrative';
import styles from '../OlfazetaExperience.module.css';

interface StaticExperienceProps {
  reason: 'reduced-motion' | 'no-webgl';
}

/**
 * Non-animated, fully accessible presentation used when the visitor prefers
 * reduced motion or has no WebGL. Every piece of information in the scroll
 * experience is present here as plain, readable HTML. When WebGL is available
 * we still show a single static render of the assembled bottle.
 */
export function StaticExperience({ reason }: StaticExperienceProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (reason === 'no-webgl') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    let scene: PerfumeScene | null = null;
    try {
      scene = new PerfumeScene({ canvas, lowPower: true });
      const render = () => scene?.renderOnce(0);
      render();
      window.addEventListener('resize', render);
      return () => {
        window.removeEventListener('resize', render);
        scene?.dispose();
      };
    } catch (error) {
      console.error('[olfazeta] static render failed', error);
      scene?.dispose();
    }
    return undefined;
  }, [reason]);

  return (
    <div className={styles.root}>
      <header className={styles.topbar}>
        <span className={styles.wordmark}>{PRODUCT.brand}</span>
        <div className={styles.topRight}>
          <span>{PRODUCT.line}</span>
          <span>{PRODUCT.volume}</span>
        </div>
      </header>

      {reason === 'reduced-motion' ? (
        <div
          style={{ position: 'relative', height: '72svh', width: '100%' }}
          aria-hidden="true"
        >
          <canvas ref={canvasRef} className={styles.canvas} />
        </div>
      ) : null}

      <div className={styles.staticDoc}>
        <h1>
          The Architecture of <em>Scent</em>
        </h1>
        <p style={{ color: 'var(--olf-muted)', maxWidth: '52ch' }}>
          {PRODUCT.brand} {PRODUCT.line}. {PRODUCT.volume} · {PRODUCT.volumeImperial}. A study of
          five components — cap, collar, spray mechanism, neck and bottle — engineered to be
          experienced.
        </p>

        {CAPTIONS.map((caption) => (
          <section key={caption.phaseId} className={styles.staticSection}>
            <span className={styles.staticIndex}>{caption.index.split(' / ')[0]}</span>
            <div>
              <h3>{caption.title}</h3>
              <p>{caption.body}</p>
            </div>
          </section>
        ))}

        <section className={styles.staticSection}>
          <span className={styles.staticIndex}>SPEC</span>
          <dl className={styles.techSpecs} style={{ position: 'static', transform: 'none' }}>
            {PRODUCT_SPECS.map((spec) => (
              <div key={spec.label}>
                <dt>{spec.label}</dt>
                <dd>{spec.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className={styles.staticSection}>
          <span className={styles.staticIndex}>PARTS</span>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 10 }}>
            {PRODUCT_PARTS.map((part) => (
              <li key={part.id} style={{ color: 'var(--olf-muted)' }}>
                <span style={{ color: 'var(--olf-copper)', marginRight: 12 }}>{part.index}</span>
                {part.name} — {part.material}, {part.finish}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
