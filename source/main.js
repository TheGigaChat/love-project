import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { setUpInkBleed } from './ink-bleed.js';
import { setUpPlayback } from './playback.js';
import { setUpSoundtrack } from './soundtrack.js';

gsap.registerPlugin(ScrollTrigger);

const start = document.querySelector('[data-start]');
const playbackControl = document.querySelector('[data-playback]');
const status = document.querySelector('[data-playback-status]');
const chapterOne = document.querySelector('#month-one');
const chapterTwo = document.querySelector('#month-two');

function activateOpeningControl() {
  if (playbackControl.hidden) return;
  const focused = document.activeElement === start;
  const origin = start.parentElement;
  origin.dataset.started = 'true';
  if (focused) playbackControl.focus({ preventScroll: true });
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const glow = origin.querySelector('.cover__afterglow');
  const ease = gsap.parseEase('expo.inOut');

  function positionControl({ progress }) {
    const at = ease(progress);
    const remaining = 1 - at;
    // Crossfade the halo into the scroll-driven copy while the button is still centered.
    const handoff = Math.min(progress / 0.03, 1);
    const box = origin.getBoundingClientRect();
    const centerX = playbackControl.offsetLeft + playbackControl.offsetWidth / 2;
    const centerY = playbackControl.offsetTop + playbackControl.offsetHeight / 2;
    gsap.set(playbackControl, {
      x: (box.left + box.width / 2 - centerX) * remaining,
      y: (box.top + box.height / 2 - centerY) * remaining,
      scale: 1 + (box.width / playbackControl.offsetWidth - 1) * remaining,
      '--control-fill': at,
    });
    origin.style.setProperty('--glow-visibility', 1 - handoff);
    gsap.set(glow, {
      opacity: 0.65 * (1 - progress) * handoff,
      scale: 1 + 1.25 * progress,
      filter: `blur(${8 + 34 * progress}px)`,
    });
  }

  const cue = ScrollTrigger.create({
    start: 0,
    end: () => Math.round(origin.closest('.cover').offsetHeight * 0.28),
    onUpdate: positionControl,
    onRefresh: positionControl,
  });
  positionControl(cue);
}

setUpPlayback({
  start,
  control: playbackControl,
  status,
  openingPhoto: document.querySelector('[data-opening-photo]'),
});

start.addEventListener('click', activateOpeningControl, { once: true });

const soundtrack = setUpSoundtrack({
  start,
  control: document.querySelector('[data-music-toggle]'),
  elements: [...document.querySelectorAll('[data-soundtrack]')],
  onUnavailable() {
    status.textContent = 'Не удалось включить музыку для этой главы.';
  },
});

function selectChapterSoundtrack(trigger) {
  const month = chapterCues.findLastIndex((cue) => cue.progress > 0);
  soundtrack.select(month);
}

const chapterCues = [chapterOne, chapterTwo].map((chapter) => ScrollTrigger.create({
  trigger: chapter,
  start: 'top center',
  end: 'max',
  onUpdate: () => queueMicrotask(selectChapterSoundtrack),
  onRefresh: () => queueMicrotask(selectChapterSoundtrack),
}));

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

  return setUpInkBleed(document.querySelector('.opening-memory'), chapterOne);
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
