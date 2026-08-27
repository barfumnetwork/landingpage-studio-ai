import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useReducedMotion } from '../../renderers/shared/useReducedMotion';
import { isWebGLAvailable } from '../../renderers/shared/webgl';
import { PerfumeScene } from './scene/PerfumeScene';
import { PHASES, SCROLL_LENGTH_VH } from './animation/animationConfig';
import { currentPhase, technicalAmount } from './animation/scrollTimeline';
import { clamp, smoothstep } from './lib/math';
import { CAPTIONS } from './data/narrative';
import { PRODUCT, PRODUCT_PARTS, PRODUCT_SPECS } from './data/product';
import { StaticExperience } from './ui/StaticExperience';
import styles from './OlfazetaExperience.module.css';

gsap.registerPlugin(ScrollTrigger);

/**
 * Drop a real model at `public/models/olfazeta.glb`, set this to
 * '/models/olfazeta.glb', and it replaces the procedural bottle automatically
 * (meshes are matched to parts by name — see scene/partsConfig.ts). If it
 * fails to load, the procedural bottle stays. No other change is required.
 */
const MODEL_URL: string | null = null;

const phaseWindow = (id: string): [number, number] => {
  const phase = PHASES.find((p) => p.id === id);
  return phase ? [phase.start, phase.end] : [0, 1];
};

/** Visibility of a phase caption: fades in/out at the edges of its window. */
function captionOpacity(p: number, id: string): number {
  const [start, end] = phaseWindow(id);
  const span = end - start;
  const fadeIn = smoothstep(start, start + span * 0.28, p);
  const fadeOut = 1 - smoothstep(end - span * 0.22, end, p);
  return clamp(Math.min(fadeIn, fadeOut));
}

export function OlfazetaExperience() {
  const reducedMotion = useReducedMotion();
  const webgl = isWebGLAvailable();
  const staticMode = reducedMotion || !webgl;

  if (staticMode) {
    return <StaticExperience reason={webgl ? 'reduced-motion' : 'no-webgl'} />;
  }
  return <ScrollExperience />;
}

function ScrollExperience() {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const technicalRef = useRef<HTMLDivElement>(null);
  const railWrapRef = useRef<HTMLElement>(null);
  const captionRefs = useRef<(HTMLElement | null)[]>([]);
  const railRefs = useRef<(HTMLElement | null)[]>([]);
  const trackRef = useRef<HTMLDivElement>(null);

  const [loaded, setLoaded] = useState(false);
  const [count, setCount] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    const track = trackRef.current;
    if (!canvas || !track) return;

    const lowPower = window.matchMedia('(max-width: 720px)').matches;
    let scene: PerfumeScene | null = null;
    try {
      scene = new PerfumeScene({ canvas, lowPower, modelUrl: MODEL_URL });
    } catch (error) {
      console.error('[olfazeta] scene init failed, falling back to static', error);
      setLoaded(true);
      return;
    }
    scene.start();

    const paintOverlays = (p: number) => {
      const heroFade = 1 - smoothstep(0, 0.09, p);
      if (heroRef.current) {
        heroRef.current.style.opacity = String(heroFade);
        heroRef.current.style.transform = `translateY(${-p * 40}px)`;
      }
      if (hintRef.current) {
        hintRef.current.style.opacity = String(1 - smoothstep(0, 0.05, p));
      }
      const tech = technicalAmount(p);
      if (technicalRef.current) {
        technicalRef.current.style.opacity = String(tech);
      }
      if (railWrapRef.current) {
        railWrapRef.current.style.opacity = String(1 - tech);
      }
      if (rootRef.current) {
        rootRef.current.classList.toggle(styles.rootLight, tech > 0.5);
      }
      CAPTIONS.forEach((caption, i) => {
        const el = captionRefs.current[i];
        if (!el) return;
        const o = captionOpacity(p, caption.phaseId);
        el.style.opacity = String(o);
        el.style.transform = `translateY(${(1 - o) * 26}px)`;
      });
      const active = currentPhase(p).index;
      railRefs.current.forEach((el, i) => {
        if (!el) return;
        const isActive = i === active;
        el.classList.toggle(styles.railItemActive, isActive);
        if (isActive) el.setAttribute('aria-current', 'step');
        else el.removeAttribute('aria-current');
      });
    };

    const trigger = ScrollTrigger.create({
      trigger: track,
      start: 'top top',
      end: 'bottom bottom',
      scrub: 1,
      onUpdate: (self) => {
        const p = self.progress;
        scene?.setProgress(p);
        paintOverlays(p);
      },
    });

    paintOverlays(0);

    const finePointer = window.matchMedia('(pointer: fine)').matches;
    const onPointer = (e: PointerEvent) => {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = (e.clientY / window.innerHeight) * 2 - 1;
      scene?.setPointer(nx, -ny);
    };
    if (finePointer) window.addEventListener('pointermove', onPointer, { passive: true });

    const onResize = () => scene?.resize();
    window.addEventListener('resize', onResize);

    // Brief, deterministic loader count-up, then reveal.
    const startTime = performance.now();
    const dur = 700;
    let rafId = 0;
    const tick = () => {
      const t = clamp((performance.now() - startTime) / dur);
      setCount(Math.round(t * 100));
      if (t < 1) rafId = requestAnimationFrame(tick);
      else setLoaded(true);
    };
    rafId = requestAnimationFrame(tick);

    ScrollTrigger.refresh();

    return () => {
      cancelAnimationFrame(rafId);
      trigger.kill();
      window.removeEventListener('resize', onResize);
      if (finePointer) window.removeEventListener('pointermove', onPointer);
      scene?.dispose();
    };
  }, []);

  return (
    <div ref={rootRef} className={styles.root}>
      <div className={styles.stage} aria-hidden="true">
        <canvas ref={canvasRef} className={styles.canvas} />
      </div>

      {/* Scroll driver — its height sets the pace of the whole experience. */}
      <div
        ref={trackRef}
        className={styles.scrollTrack}
        style={{ height: `${SCROLL_LENGTH_VH}vh` }}
      />

      {/* Top chrome */}
      <header className={styles.topbar}>
        <span className={styles.wordmark}>{PRODUCT.brand}</span>
        <div className={styles.topRight}>
          <span>{PRODUCT.line}</span>
          <span>{PRODUCT.volume}</span>
        </div>
      </header>

      {/* Hero */}
      <div ref={heroRef} className={styles.hero}>
        <p className={styles.heroKicker}>Extrait De Parfum — 70 ml</p>
        <h1 className={styles.heroTitle}>
          The Architecture
          <br />
          of <em>Scent</em>
        </h1>
        <div className={styles.heroMeta}>
          <span>Form</span>
          <span>Material</span>
          <span>Scent</span>
        </div>
      </div>

      {/* Phase captions */}
      <div className={styles.captions}>
        {CAPTIONS.map((caption, i) => (
          <article
            key={caption.phaseId}
            ref={(el) => {
              captionRefs.current[i] = el;
            }}
            className={styles.caption}
          >
            <p className={styles.captionIndex}>{caption.index}</p>
            <h2 className={styles.captionTitle}>{caption.title}</h2>
            <p className={styles.captionBody}>{caption.body}</p>
            <p className={styles.captionMaterial}>
              {caption.meta.map((m) => (
                <span key={m}>{m}</span>
              ))}
            </p>
          </article>
        ))}
      </div>

      {/* Right rail */}
      <nav ref={railWrapRef} className={styles.rail} aria-label="Experience progress">
        {PHASES.map((phase, i) => (
          <span
            key={phase.id}
            ref={(el) => {
              railRefs.current[i] = el;
            }}
            className={styles.railItem}
          >
            <span className={styles.railLabel}>{phase.label}</span>
            <span className={styles.railTick} />
          </span>
        ))}
      </nav>

      {/* Scroll hint */}
      <div ref={hintRef} className={styles.scrollHint}>
        <span>Scroll to explore</span>
        <span className={styles.scrollHintLine} />
      </div>

      {/* Technical / orthographic overlay */}
      <div ref={technicalRef} className={styles.technical}>
        <div className={styles.techGrid} />
        <div className={styles.techHeader}>
          <p>Orthographic View</p>
          <h2>Component Analysis</h2>
          <ul className={styles.techList}>
            {PRODUCT_PARTS.map((part) => (
              <li key={part.id}>
                <b>{part.index}</b>
                <span>{part.name}</span>
                <i>
                  {part.material} · {part.finish}
                </i>
              </li>
            ))}
          </ul>
        </div>
        <dl className={styles.techSpecs}>
          {PRODUCT_SPECS.map((spec) => (
            <div key={spec.label}>
              <dt>{spec.label}</dt>
              <dd>{spec.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {/* Loader */}
      <div className={`${styles.loader} ${loaded ? styles.loaderHidden : ''}`}>
        <p className={styles.loaderMark}>{PRODUCT.brand}</p>
        <div className={styles.loaderBar}>
          <div className={styles.loaderFill} style={{ transform: `scaleX(${count / 100})` }} />
        </div>
        <p className={styles.loaderCount}>
          {String(count).padStart(3, '0')} — 100
        </p>
      </div>

    </div>
  );
}
