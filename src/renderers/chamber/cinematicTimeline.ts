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
  keyIntensity: 0.22,
  fillIntensity: 0.1,
  bounceIntensity: 0.04,
  backIntensity: 0.05,
  hemiIntensity: 0.16,
  ambientIntensity: 0.06,
  rimIntensity: 0.18,
  worldGlow: 0.05,
  bloom: 0.22,
  envSweep: 0.42,
  shaftGain: 0.12,
  poolGain: 0.03,
  lampGain: 0,
  clerestoryGain: 0.18,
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
      fillIntensity: 0.22,
      hemiIntensity: 0.28,
      rimIntensity: 0.36,
      shaftGain: 0.32,
      clerestoryGain: 0.42,
      worldGlow: 0.16,
      envSweep: 0.62,
      bank: 0.16,
      duration: BEATS.ascension,
    },
    0,
  );

  tl.to(
    state,
    {
      keyIntensity: 1.28,
      fillIntensity: 0.48,
      bounceIntensity: 0.12,
      backIntensity: 0.16,
      hemiIntensity: 0.38,
      ambientIntensity: 0.12,
      rimIntensity: 0.58,
      shaftGain: 0.55,
      clerestoryGain: 0.7,
      worldGlow: 0.28,
      bloom: 0.32,
      envSweep: 0.92,
      poolGain: 0.08,
      bank: 0.42,
      duration: BEATS.flight - BEATS.ascension,
    },
    BEATS.ascension,
  );

  tl.to(
    state,
    {
      keyIntensity: 1.05,
      fillIntensity: 0.36,
      rimIntensity: 0.82,
      envSweep: 0.78,
      shaftGain: 0.4,
      poolGain: 0.1,
      bloom: 0.3,
      featherT: 0.58,
      bank: -0.12,
      duration: BEATS.feather - BEATS.flight,
    },
    BEATS.flight,
  );

  tl.to(
    state,
    {
      keyIntensity: 1.18,
      fillIntensity: 0.44,
      rimIntensity: 0.5,
      envSweep: 1.28,
      worldGlow: 0.62,
      bloom: 0.36,
      shaftGain: 0.48,
      clerestoryGain: 0.86,
      featherT: 0.84,
      bank: 0.28,
      duration: BEATS.infinity - BEATS.feather,
    },
    BEATS.feather,
  );

  tl.to(
    state,
    {
      keyIntensity: 1.55,
      fillIntensity: 0.3,
      bounceIntensity: 0.08,
      rimIntensity: 0.38,
      envSweep: 0.88,
      worldGlow: 1,
      bloom: 0.3,
      shaftGain: 0.22,
      poolGain: 0.06,
      lampGain: 0.18,
      clerestoryGain: 0.4,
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
