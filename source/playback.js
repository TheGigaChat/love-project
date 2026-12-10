import { gsap } from 'gsap';
import { storyScrollLimit, storyViewport } from './story-viewport.js';

const travelMs = 1500;
const viewportSettleMs = 120;
const easeTravel = gsap.parseEase('sine.inOut');

const scrollKeys = new Set([
  'ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' ',
]);

export function setUpPlayback({ start, control, status, openingReady, stops, screenStop, onStart, onArrive, onPause }) {
  const startLabel = start.querySelector('[data-label]');
  const finePointer = window.matchMedia('(pointer: fine)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let playing = false;
  let started = false;
  let frame = 0;
  let previousTime;
  let targetY;
  let expectedY;
  let touchStartY;
  let stopIndex;
  let tripEnd;
  let travelStartedAt;
  let holdUntil;
  let viewport;
  let viewportChangedAt;
  let recentered;

  function updateControls(label) {
    startLabel.hidden = true;
    start.setAttribute('aria-label', label);
    control.setAttribute('aria-label', label);
    start.dataset.playing = playing;
    control.dataset.playing = playing;
  }

  function pause(message = 'Просмотр приостановлен.') {
    if (!playing) return;

    playing = false;
    cancelAnimationFrame(frame);
    updateControls('Продолжить');
    status.textContent = message;
    onPause();
  }

  function hasManualOffset() {
    // A touch browser can report our own scroll after the read below.
    return finePointer.matches && Math.abs(window.scrollY - expectedY) > 1;
  }

  function scrollTo(y) {
    window.scrollTo({ top: y, behavior: 'instant' });
    expectedY = window.scrollY;
  }

  function resetStop() {
    tripEnd = undefined;
    travelStartedAt = undefined;
    holdUntil = undefined;
    viewport = undefined;
    viewportChangedAt = undefined;
    recentered = false;
  }

  function trackViewport(time) {
    const current = storyViewport();
    if (viewport && (viewport.height !== current.height || viewport.top !== current.top ||
        viewport.width !== current.width)) {
      viewportChangedAt = time;
    }
    viewport = current;
  }

  function reachedDestination(time) {
    if (Math.abs(window.scrollY - tripEnd) < 1) return true;

    const progress = reducedMotion.matches ? 1 : Math.min((time - travelStartedAt) / travelMs, 1);
    if (progress === 1 && viewportChangedAt !== undefined) {
      // A resize can make the original destination unreachable at the document edge.
      const limit = storyScrollLimit(viewport);
      if (tripEnd > limit && Math.abs(window.scrollY - limit) < 1) return true;
    }

    scrollTo(targetY + (tripEnd - targetY) * easeTravel(progress));
    return false;
  }

  function advanceToStop(time) {
    const { screen, holdMs } = stops[stopIndex];
    trackViewport(time);

    if (tripEnd === undefined) {
      targetY = window.scrollY;
      tripEnd = screenStop(screen);
      travelStartedAt = time;
    }

    if (holdUntil === undefined) {
      if (!reachedDestination(time)) return;

      holdUntil = time + holdMs;
      onArrive();
    }

    if (!recentered && viewportChangedAt !== undefined && time - viewportChangedAt >= viewportSettleMs) {
      const center = screenStop(screen);
      recentered = true;
      if (Math.abs(window.scrollY - center) >= 1) scrollTo(center);
    }

    if (time < holdUntil) return;

    stopIndex += 1;
    if (stopIndex === stops.length) {
      pause();
      return;
    }

    resetStop();
  }

  function advance(time) {
    if (hasManualOffset()) {
      pause();
      return;
    }

    if (stopIndex >= 0) {
      advanceToStop(time);
      if (playing) frame = requestAnimationFrame(advance);
      return;
    }

    const elapsed = Math.min(time - (previousTime ?? time), 50);
    const pixelsPerSecond = Math.min(105, Math.max(65, window.innerWidth * 0.11));
    const end = storyScrollLimit();

    previousTime = time;
    targetY = Math.min(targetY + pixelsPerSecond * elapsed / 1000, end);
    scrollTo(targetY);

    if (targetY >= end) {
      pause('Это конец предварительного просмотра.');
      return;
    }

    frame = requestAnimationFrame(advance);
  }

  function toggle() {
    if (playing) {
      pause();
      return;
    }

    if (window.scrollY >= storyScrollLimit() - 1) {
      status.textContent = 'Пролистай немного назад, чтобы продолжить.';
      return;
    }

    playing = true;
    targetY = window.scrollY;
    expectedY = targetY;
    previousTime = undefined;
    resetStop();
    const lastStop = stops.at(-1);
    stopIndex = lastStop && targetY < screenStop(lastStop.screen) - 1
      ? stops.findIndex(({ screen }) => targetY <= screenStop(screen) + 1)
      : -1;
    updateControls('Пауза');
    status.textContent = 'Просмотр начался.';
    frame = requestAnimationFrame(advance);

    if (!started) {
      started = true;
      onStart();
    }
  }

  start.addEventListener('click', toggle);
  control.addEventListener('click', toggle);

  openingReady.then(() => {
    startLabel.textContent = 'Начать';
    start.disabled = false;
    control.disabled = false;
  });

  window.addEventListener('wheel', (event) => {
    if (event.deltaY && !event.ctrlKey) pause();
  }, { passive: true });

  window.addEventListener('touchstart', (event) => {
    touchStartY = event.touches.length === 1 ? event.touches[0].clientY : undefined;
  }, { passive: true });

  window.addEventListener('touchmove', (event) => {
    if (touchStartY === undefined || event.touches.length !== 1) return;

    if (Math.abs(event.touches[0].clientY - touchStartY) >= 8) pause();
  }, { passive: true });

  window.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || !scrollKeys.has(event.key)) return;
    if (event.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (event.key === ' ' && event.target.closest?.('button')) return;

    pause();
  });

  window.addEventListener('scroll', () => {
    // Catch native desktop scrolling, including scrollbar drags.
    if (playing && hasManualOffset()) pause();
  }, { passive: true });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });

  return {
    isApproachingStop(screen) {
      return playing && stops[stopIndex]?.screen === screen && holdUntil === undefined;
    },
  };
}
