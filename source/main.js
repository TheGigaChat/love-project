import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { setUpScreenReveals } from './chat-reveals.js';
import { setUpKissSprite } from './kiss-sprite.js';
import { setUpInkBleed } from './ink-bleed.js';
import { setUpOpeningControl } from './opening-control.js';
import { setUpPlayback } from './playback.js';
import { setUpSoundtrack } from './soundtrack.js';
import { setUpStoryViewport } from './story-viewport.js';

gsap.registerPlugin(ScrollTrigger);

const start = document.querySelector('[data-start]');
const playbackControl = document.querySelector('[data-playback]');
const status = document.querySelector('[data-playback-status]');

const openingReady = Promise.allSettled([
  document.querySelector('[data-opening-photo]').decode(),
  setUpKissSprite(document.querySelector('[data-kiss-sprite]')),
]);

setUpOpeningControl({ start, control: playbackControl });

async function loadStoryConfig() {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}story-config.json`, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const config = await response.json();
    if (!Array.isArray(config?.screens) || !Array.isArray(config.musicCues) || !config.tracks) {
      throw new Error('В настройках истории отсутствуют обязательные разделы.');
    }
    return config;
  } catch (error) {
    console.error('Не удалось загрузить настройки истории.', error);
    return { screens: [], tracks: {}, musicCues: [] };
  }
}

function setUpConfiguredPlayback(config) {
  const screenElements = new Map([...document.querySelectorAll('[data-story-screen]')]
    .map((element) => [element.dataset.storyScreen, element]));
  const screens = config.screens.filter(({ id }) => screenElements.has(id));
  const stops = screens.filter(({ holdSeconds }) => Number.isFinite(holdSeconds))
    .map(({ id, holdSeconds }) => ({ screen: screenElements.get(id), holdMs: holdSeconds * 1000 }));

  const trackIndexes = new Map();
  const audioElements = Object.entries(config.tracks).map(([id, { src }], index) => {
    const audio = document.createElement('audio');
    audio.preload = 'none';
    audio.loop = true;
    audio.src = src;
    audio.dataset.soundtrack = id;
    trackIndexes.set(id, index);
    return audio;
  });
  document.body.append(...audioElements);

  const soundtrack = setUpSoundtrack({
    control: document.querySelector('[data-music-toggle]'),
    elements: audioElements,
    onUnavailable() {
      status.textContent = 'Не удалось включить музыку для этой главы.';
    },
  });

  const completedReveals = new Map();
  const cueScreens = screens.flatMap(({ id }) => {
    const cues = config.musicCues.filter(({ screen, track }) => screen === id && trackIndexes.has(track));
    if (!cues.length) return [];

    return [{
      id,
      cues,
      trigger: ScrollTrigger.create({
        trigger: screenElements.get(id),
        start: 'top center',
        end: 'max',
        onUpdate: () => queueMicrotask(selectChapterSoundtrack),
        onRefresh: () => queueMicrotask(selectChapterSoundtrack),
      }),
    }];
  });

  function selectChapterSoundtrack() {
    for (let index = cueScreens.length - 1; index >= 0; index -= 1) {
      const { id, cues, trigger } = cueScreens[index];
      if (trigger.progress <= 0) continue;

      const completed = completedReveals.get(id);
      const cue = cues.findLast(({ afterReveal }) => completed?.has(afterReveal))
        ?? cues.findLast(({ afterReveal }) => afterReveal === undefined);
      if (cue) {
        soundtrack.select(trackIndexes.get(cue.track));
        return;
      }
    }
    soundtrack.select(-1);
  }

  selectChapterSoundtrack();
  const revealTimers = [];
  const syncReveals = () => revealTimers.forEach((sync) => sync());
  const playback = setUpPlayback({
    start,
    control: playbackControl,
    status,
    openingReady,
    stops,
    screenStop: setUpStoryViewport([...screenElements.values()]),
    onStart: soundtrack.start,
    onArrive: syncReveals,
    onPause: syncReveals,
  });

  for (const { id, reveals } of screens) {
    if (!reveals?.length) continue;

    const screen = screenElements.get(id);
    const waitForStop = ['first-kiss', 'first-hearts', 'first-love-you', 'getting-closer', 'happiness-memory'].includes(id);
    const completed = new Set();
    completedReveals.set(id, completed);
    const sync = setUpScreenReveals(screen, reveals, {
      canReveal: () => !waitForStop || !playback.isApproachingStop(screen),
      onComplete(target) {
        completed.add(target);
        selectChapterSoundtrack();
      },
    });
    if (sync) revealTimers.push(sync);
  }
}

void loadStoryConfig().then(setUpConfiguredPlayback);

const chapterOne = document.querySelector('#month-one');
const chapterTwo = document.querySelector('#month-two');
const firstKiss = document.querySelector('.first-kiss');
const inkDestination = document.querySelector('.first-hearts') ?? chapterOne;
const motion = gsap.matchMedia();

if (firstKiss && inkDestination) {
  const foreground = firstKiss.querySelector('.first-kiss__closing');
  const opening = inkDestination.querySelector('.memory-screenshot__ink, .chapter-one__opening') ?? inkDestination;

  motion.add('(prefers-reduced-motion: no-preference)', () =>
    setUpInkBleed(firstKiss, inkDestination, foreground, opening));
}

// The archived prototype initializes only when both chapter sections are present.
if (chapterOne && chapterTwo) {

  motion.add('(prefers-reduced-motion: no-preference)', () => {
    const entrance = chapterTwo.querySelector('[data-chapter-entrance]');
    const photo = chapterTwo.querySelector('[data-chapter-photo]');

    gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: chapterTwo,
        start: 'top 95%',
        end: 'top 12%',
        scrub: true,
      },
    })
      .fromTo(entrance, { clipPath: 'inset(8% 6% 0% 6% round 28px)' },
        { clipPath: 'inset(0% 0% 0% 0% round 0px)' })
      .fromTo(photo, { scale: 1.16 }, { scale: 1 }, '<');
  });

}

for (const clip of document.querySelectorAll('[data-memory-clip]')) {
  let clipInView = false;

  function loadClip() {
    if (clip.hasAttribute('src')) return;

    if (clip.dataset.poster) clip.poster = clip.dataset.poster;
    clip.preload = 'metadata';
    clip.src = clip.dataset.src;
  }

  function updateClip() {
    if (!clipInView || document.hidden) {
      clip.pause();
      return;
    }

    loadClip();
    if (clip.ended) clip.currentTime = 0;
    clip.play().catch(() => {
      // When autoplay is denied, the poster remains visible.
    });
  }

  const preloadObserver = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;

    loadClip();
    preloadObserver.disconnect();
  }, { rootMargin: '450px 0px' });

  const visibilityObserver = new IntersectionObserver(([entry]) => {
    clipInView = entry.isIntersecting && entry.intersectionRatio >= 0.01;
    updateClip();
  }, { threshold: 0.01 });

  if (clip.hasAttribute('data-repeat-while-visible')) {
    clip.addEventListener('ended', updateClip);
  }
  preloadObserver.observe(clip);
  visibilityObserver.observe(clip);
  document.addEventListener('visibilitychange', updateClip);
}
