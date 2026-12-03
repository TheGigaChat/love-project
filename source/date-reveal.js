import { gsap } from 'gsap';

const delayMs = 2000;
const revealSeconds = 0.9;

export function setUpDateReveal(screen) {
  const date = screen.querySelector('figcaption');
  const blur = date.querySelector('feGaussianBlur');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let timer;

  date.dataset.dateReveal = 'pending';

  function isInView() {
    const viewportHeight = document.documentElement.clientHeight;
    const { top, bottom, height } = screen.getBoundingClientRect();
    const visibleHeight = Math.min(bottom, viewportHeight) - Math.max(top, 0);
    // Wait until the chat fills the screen, with room for mobile browser chrome and rounding.
    return !document.hidden && visibleHeight >= 0.96 * Math.min(height, viewportHeight);
  }

  function finish() {
    delete date.dataset.dateReveal;
  }

  function reveal() {
    timer = undefined;
    if (!isInView()) return;

    window.removeEventListener('scroll', syncTimer);
    window.removeEventListener('resize', syncTimer);
    document.removeEventListener('visibilitychange', syncTimer);

    if (reducedMotion.matches) {
      finish();
      return;
    }

    date.dataset.dateReveal = 'running';
    gsap.to(blur, {
      attr: { stdDeviation: 0 },
      duration: revealSeconds,
      ease: 'power2.out',
      onComplete: finish,
    });
  }

  function syncTimer() {
    if (isInView()) {
      timer ??= window.setTimeout(reveal, delayMs);
    } else {
      window.clearTimeout(timer);
      timer = undefined;
    }
  }

  window.addEventListener('scroll', syncTimer, { passive: true });
  window.addEventListener('resize', syncTimer);
  document.addEventListener('visibilitychange', syncTimer);
  syncTimer();
}
