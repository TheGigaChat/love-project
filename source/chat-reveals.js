import { gsap } from 'gsap';
import { storyViewport } from './story-viewport.js';

export function setUpScreenReveals(screen, reveals, { canReveal, onComplete }) {
  const targets = new Map([...screen.querySelectorAll('[data-reveal-target]')]
    .map((element) => [element.dataset.revealTarget, element]));
  const orderedTargets = new Set(['screenSettled']);
  const steps = [];
  for (const { target, after, delaySeconds, durationSeconds } of reveals) {
    const element = targets.get(target);
    if (!element || !orderedTargets.has(after) || orderedTargets.has(target)) continue;

    orderedTargets.add(target);
    element.dataset.revealState = 'pending';
    steps.push({ target, element, delaySeconds, durationSeconds });
  }
  if (!steps.length) return;

  const content = screen.querySelector('.story-screen__content') ?? screen;
  const blur = screen.querySelector('feGaussianBlur');
  const initialBlur = blur.getAttribute('stdDeviation');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let timer;
  let stepIndex = 0;
  let running = false;

  function isInView() {
    const viewport = storyViewport();
    const { top, bottom, height } = content.getBoundingClientRect();
    const visibleHeight = Math.min(bottom, viewport.top + viewport.height) - Math.max(top, viewport.top);
    // Leave room for mobile browser chrome and rounding when scrolling manually.
    return !document.hidden && canReveal() && visibleHeight >= 0.96 * Math.min(height, viewport.height);
  }

  function reveal() {
    timer = undefined;
    if (!isInView()) return;

    const { target, element, durationSeconds } = steps[stepIndex];

    function finish() {
      delete element.dataset.revealState;
      onComplete(target);
      stepIndex += 1;
      running = false;
      if (stepIndex === steps.length) {
        window.removeEventListener('scroll', syncTimer);
        window.removeEventListener('resize', syncTimer);
        window.visualViewport?.removeEventListener('resize', syncTimer);
        document.removeEventListener('visibilitychange', syncTimer);
      } else {
        syncTimer();
      }
    }

    if (reducedMotion.matches) {
      finish();
      return;
    }

    running = true;
    blur.setAttribute('stdDeviation', initialBlur);
    element.dataset.revealState = 'running';
    gsap.to(blur, {
      attr: { stdDeviation: 0 },
      duration: durationSeconds,
      ease: 'power2.out',
      onComplete: finish,
    });
  }

  function syncTimer() {
    if (running || stepIndex === steps.length) return;

    if (isInView()) {
      timer ??= window.setTimeout(reveal, steps[stepIndex].delaySeconds * 1000);
    } else {
      window.clearTimeout(timer);
      timer = undefined;
    }
  }

  window.addEventListener('scroll', syncTimer, { passive: true });
  window.addEventListener('resize', syncTimer);
  window.visualViewport?.addEventListener('resize', syncTimer);
  document.addEventListener('visibilitychange', syncTimer);
  syncTimer();
  return syncTimer;
}
