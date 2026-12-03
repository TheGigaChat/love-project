import { gsap } from 'gsap';

const travelMs = 1500;
const easeTravel = gsap.parseEase('sine.inOut');

const scrollKeys = new Set([
  'ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' ',
]);

export function setUpPlayback({ start, control, status, openingReady, stops, onStart, onPause }) {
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
  let travelStartedAt;
  let holdUntil;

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

  function bottom() {
    const scroller = document.scrollingElement;
    return scroller.scrollHeight - scroller.clientHeight;
  }

  function hasManualOffset() {
    // A touch browser can report our own scroll after the read below.
    return finePointer.matches && Math.abs(window.scrollY - expectedY) > 1;
  }

  function scrollTo(y) {
    window.scrollTo({ top: y, behavior: 'instant' });
    expectedY = window.scrollY;
  }

  function screenTop(screen) {
    return Math.min(screen.getBoundingClientRect().top + window.scrollY, bottom());
  }

  function advanceToStop(time) {
    const { screen, holdMs } = stops[stopIndex];
    const end = screenTop(screen);

    if (Math.abs(window.scrollY - end) < 1) {
      holdUntil ??= time + holdMs;
      if (time < holdUntil) return;

      stopIndex += 1;
      if (stopIndex === stops.length) {
        pause();
        return;
      }

      targetY = window.scrollY;
      travelStartedAt = undefined;
      holdUntil = undefined;
      return;
    }

    holdUntil = undefined;
    travelStartedAt ??= time;
    const progress = reducedMotion.matches ? 1 : Math.min((time - travelStartedAt) / travelMs, 1);
    scrollTo(targetY + (end - targetY) * easeTravel(progress));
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
    const end = bottom();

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

    if (window.scrollY >= bottom() - 1) {
      status.textContent = 'Пролистай немного назад, чтобы продолжить.';
      return;
    }

    playing = true;
    targetY = window.scrollY;
    expectedY = targetY;
    previousTime = undefined;
    travelStartedAt = undefined;
    holdUntil = undefined;
    const lastStop = stops.at(-1);
    stopIndex = lastStop && targetY < screenTop(lastStop.screen) - 1
      ? stops.findIndex(({ screen }) => targetY <= screenTop(screen) + 1)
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
      return playing && stops[stopIndex]?.screen === screen && Math.abs(window.scrollY - screenTop(screen)) >= 1;
    },
  };
}
