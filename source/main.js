import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { setUpDateReveal } from './date-reveal.js';
import { setUpInkBleed } from './ink-bleed.js';
import { setUpOpeningControl } from './opening-control.js';
import { setUpPlayback } from './playback.js';
import { setUpSoundtrack } from './soundtrack.js';

gsap.registerPlugin(ScrollTrigger);

const start = document.querySelector('[data-start]');
const playbackControl = document.querySelector('[data-playback]');
const status = document.querySelector('[data-playback-status]');
const chapterOne = document.querySelector('#month-one');
const chapterTwo = document.querySelector('#month-two');
const openingMemory = document.querySelector('.opening-memory');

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

  const cueTracks = new Map(config.musicCues.map(({ screen, track }) => [screen, track]));
  const chapterCues = screens.filter(({ id }) => cueTracks.has(id)).map(({ id }) => ({
    trackIndex: trackIndexes.get(cueTracks.get(id)) ?? -1,
    trigger: ScrollTrigger.create({
      trigger: screenElements.get(id),
      start: 'top center',
      end: 'max',
      onUpdate: () => queueMicrotask(selectChapterSoundtrack),
      onRefresh: () => queueMicrotask(selectChapterSoundtrack),
    }),
  }));

  function selectChapterSoundtrack() {
    const cue = chapterCues.findLast(({ trigger }) => trigger.progress > 0);
    soundtrack.select(cue?.trackIndex ?? -1);
  }

  selectChapterSoundtrack();
  setUpPlayback({
    start,
    control: playbackControl,
    status,
    openingPhoto: document.querySelector('[data-opening-photo]'),
    stops,
    onStart: soundtrack.start,
  });

  const chat = screens.find(({ id }) => id === openingMemory.dataset.storyScreen);
  const date = chat?.reveals?.find(({ target, after }) => target === 'date' && after === 'screenSettled');
  if (date) setUpDateReveal(openingMemory, date);
}

void loadStoryConfig().then(setUpConfiguredPlayback);

const motion = gsap.matchMedia();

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

  return setUpInkBleed(openingMemory, chapterOne);
});

const clip = document.querySelector('[data-memory-clip]');
let clipInView = false;

function loadClip() {
  if (clip.hasAttribute('src')) return;

  clip.poster = clip.dataset.poster;
  clip.preload = 'metadata';
  clip.src = clip.dataset.src;
}

function updateClip() {
  if (!clipInView || document.hidden) {
    clip.pause();
    return;
  }

  loadClip();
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

preloadObserver.observe(clip);
visibilityObserver.observe(clip);
document.addEventListener('visibilitychange', updateClip);
