import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { BEATS } from './cinematicCamera';

gsap.registerPlugin(ScrollTrigger);

/**
 * One master cinematic clock. Scroll position is film time.
 * Spatial paths stay authored; GSAP owns the scrub, lighting,
 * atmosphere, banking and the hero-feather cue.
 */

export interface CinematicState {
  time: number;
  keyIntensity: number;
  fillIntensity: number;
  bounceIntensity: number;
  backIntensity: number;
  hemiIntensity: number;
  ambientIntensity: number;
  rimIntensity: number;
  worldGlow: number;
  bloom: number;
  envSweep: number;
  shaftGain: number;
  poolGain: number;
  lampGain: number;
  clerestoryGain: number;
  bank: number;
  featherT: number;
}

export interface CinematicClock {
  state: CinematicState;
  hasScrollTrigger: boolean;
  seek: (time: number) => void;
  refresh: () => void;
  kill: () => void;
}

const AWAKEN: Omit<CinematicState, 'time'> = {
  keyIntensity: 0.38,
  fillIntensity: 0.2,
  bounceIntensity: 0.06,
  backIntensity: 0.06,
  hemiIntensity: 0.28,
  ambientIntensity: 0.1,
  rimIntensity: 0.12,
  worldGlow: 0.08,
  bloom: 0.14,
  envSweep: 0.48,
  shaftGain: 0.35,
  poolGain: 0.02,
  lampGain: 0,
  clerestoryGain: 0.4,
  bank: 0.05,
  featherT: 0,
};

export function createCinematicState(): CinematicState {
  return { time: 0, ...AWAKEN };
}

export function createMasterTimeline(options: {
  trigger: Element | null;
  scroller: Element | string | undefined;
  portrait: boolean;
  still: boolean;
  compact: boolean;
  forced: boolean;
  state: CinematicState;
}): CinematicClock {
  const { trigger, scroller, portrait, still, compact, forced, state } = options;
  gsap.set(state, { time: 0, ...AWAKEN });

  const tl = gsap.timeline({ paused: true, defaults: { ease: 'none' } });
  tl.to(state, { time: 1, duration: 1 }, 0);

  tl.to(
    state,
    {
      keyIntensity: 0.72,
      fillIntensity: 0.32,
      hemiIntensity: 0.36,
      rimIntensity: 0.18,
      shaftGain: 0.7,
      clerestoryGain: 0.75,
      worldGlow: 0.16,
      envSweep: 0.7,
      bank: 0.16,
      duration: BEATS.ascension,
    },
    0,
  );

  tl.to(
    state,
    {
      keyIntensity: 1.05,
      fillIntensity: 0.48,
      bounceIntensity: 0.1,
      backIntensity: 0.12,
      hemiIntensity: 0.4,
      ambientIntensity: 0.14,
      rimIntensity: 0.22,
      shaftGain: 1,
      clerestoryGain: 1,
      worldGlow: 0.22,
      bloom: 0.16,
      envSweep: 0.95,
      poolGain: 0.08,
      bank: 0.34,
      duration: BEATS.flight - BEATS.ascension,
    },
    BEATS.ascension,
  );

  tl.to(
    state,
    {
      keyIntensity: 0.85,
      fillIntensity: 0.36,
      rimIntensity: 0.28,
      envSweep: 0.82,
      shaftGain: 0.85,
      poolGain: 0.04,
      bloom: 0.14,
      featherT: 0.58,
      bank: -0.1,
      duration: BEATS.feather - BEATS.flight,
    },
    BEATS.flight,
  );

  tl.to(
    state,
    {
      keyIntensity: 0.95,
      fillIntensity: 0.42,
      rimIntensity: 0.2,
      envSweep: 1.15,
      worldGlow: 0.4,
      bloom: 0.18,
      shaftGain: 0.9,
      clerestoryGain: 1.05,
      featherT: 0.84,
      bank: 0.22,
      duration: BEATS.infinity - BEATS.feather,
    },
    BEATS.feather,
  );

  tl.to(
    state,
    {
      keyIntensity: 1.15,
      fillIntensity: 0.3,
      bounceIntensity: 0.08,
      rimIntensity: 0.16,
      envSweep: 0.85,
      worldGlow: 0.88,
      bloom: 0.16,
      shaftGain: 0.4,
      poolGain: 0.03,
      lampGain: 0.08,
      clerestoryGain: 0.55,
      featherT: 1,
      bank: 0.04,
      duration: 1 - BEATS.infinity,
    },
    BEATS.infinity,
  );

  let triggerInst: ScrollTrigger | null = null;
  const canScrub = Boolean(trigger) && !still && !compact && !forced;
  if (canScrub && trigger) {
    triggerInst = ScrollTrigger.create({
      id: 'phoenix-master',
      trigger,
      scroller: scroller ?? window,
      start: 'top top',
      end: 'bottom bottom',
      scrub: portrait ? 0.36 : 0.55,
      animation: tl,
      invalidateOnRefresh: true,
    });
  }

  return {
    state,
    hasScrollTrigger: Boolean(triggerInst),
    seek(time) {
      tl.progress(Math.min(1, Math.max(0, time)));
    },
    refresh() {
      ScrollTrigger.refresh();
    },
    kill() {
      triggerInst?.kill();
      tl.kill();
    },
  };
}

export function findFilmTrigger(node: HTMLElement): Element | null {
  return node.closest('[data-chamber-film]') ?? node.closest('article');
}

export function findFilmScroller(node: HTMLElement): Element | undefined {
  const scroller = node.closest('[data-preview-scroller]');
  return scroller ?? undefined;
}
