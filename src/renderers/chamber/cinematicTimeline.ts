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
  keyIntensity: 0.55,
  fillIntensity: 0.22,
  bounceIntensity: 0.1,
  backIntensity: 0.08,
  hemiIntensity: 0.32,
  ambientIntensity: 0.14,
  rimIntensity: 0.2,
  worldGlow: 0.1,
  bloom: 0.2,
  envSweep: 0.55,
  shaftGain: 0.22,
  poolGain: 0.04,
  lampGain: 0,
  clerestoryGain: 0.28,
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
      keyIntensity: 1.05,
      fillIntensity: 0.38,
      hemiIntensity: 0.42,
      rimIntensity: 0.32,
      shaftGain: 0.48,
      clerestoryGain: 0.55,
      worldGlow: 0.2,
      envSweep: 0.78,
      bank: 0.16,
      duration: BEATS.ascension,
    },
    0,
  );

  tl.to(
    state,
    {
      keyIntensity: 2.15,
      fillIntensity: 0.72,
      bounceIntensity: 0.22,
      backIntensity: 0.2,
      hemiIntensity: 0.52,
      ambientIntensity: 0.2,
      rimIntensity: 0.4,
      shaftGain: 0.72,
      clerestoryGain: 0.82,
      worldGlow: 0.28,
      bloom: 0.28,
      envSweep: 1.05,
      poolGain: 0.08,
      bank: 0.34,
      duration: BEATS.flight - BEATS.ascension,
    },
    BEATS.ascension,
  );

  tl.to(
    state,
    {
      keyIntensity: 1.45,
      fillIntensity: 0.48,
      rimIntensity: 0.55,
      envSweep: 0.92,
      shaftGain: 0.5,
      poolGain: 0.08,
      bloom: 0.26,
      featherT: 0.58,
      bank: -0.1,
      duration: BEATS.feather - BEATS.flight,
    },
    BEATS.flight,
  );

  tl.to(
    state,
    {
      keyIntensity: 1.55,
      fillIntensity: 0.55,
      rimIntensity: 0.36,
      envSweep: 1.35,
      worldGlow: 0.48,
      bloom: 0.3,
      shaftGain: 0.58,
      clerestoryGain: 0.9,
      featherT: 0.84,
      bank: 0.22,
      duration: BEATS.infinity - BEATS.feather,
    },
    BEATS.feather,
  );

  tl.to(
    state,
    {
      keyIntensity: 1.95,
      fillIntensity: 0.4,
      bounceIntensity: 0.14,
      rimIntensity: 0.28,
      envSweep: 0.95,
      worldGlow: 0.92,
      bloom: 0.26,
      shaftGain: 0.28,
      poolGain: 0.05,
      lampGain: 0.12,
      clerestoryGain: 0.45,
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
