import { gsap } from 'gsap';

const travelDuration = 1.2;
const glowHandoffDuration = 0.2;
const corner = { x: 0, y: 0, scale: 1, '--control-fill': 1 };

export function setUpOpeningControl({ start, control }) {
  const origin = start.parentElement;
  const afterglow = origin.querySelector('.cover__afterglow');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let inCorner = false;
  let movement;

  function centerPosition() {
    const box = origin.getBoundingClientRect();
    const fixedBox = control.getBoundingClientRect();
    return {
      x: box.left + box.width / 2 - (fixedBox.left + fixedBox.width / 2),
      y: box.top + window.scrollY + box.height / 2 - (fixedBox.top + fixedBox.height / 2),
      scale: box.width / fixedBox.width,
      '--control-fill': 0,
    };
  }

  function showFixedControl(show) {
    if (show === !control.hidden) return;

    const focused = document.activeElement === (show ? start : control);
    control.hidden = !show;
    origin.toggleAttribute('data-control-away', show);
    if (focused) (show ? control : start).focus({ preventScroll: true });
  }

  function syncPosition() {
    if (movement) return;

    const toCorner = window.scrollY > 0;
    if (toCorner === inCorner) {
      showFixedControl(inCorner);
      return;
    }

    if (reducedMotion.matches) {
      inCorner = toCorner;
      showFixedControl(inCorner);
      gsap.set(origin, { '--glow-visibility': inCorner ? 0 : 1 });
      if (inCorner) gsap.set(control, { ...corner });
      return;
    }

    showFixedControl(true);
    gsap.set(control, { ...corner });
    const center = centerPosition();
    // Both directions use the same timeline sampled from the centered state.
    gsap.set(control, { ...center, '--control-center-scale': center.scale });
    gsap.set(origin, { '--glow-visibility': 1 });
    gsap.set(afterglow, { opacity: 0, scale: 1, filter: 'blur(8px)' });

    function finishTravel() {
      inCorner = toCorner;
      movement = undefined;
      // Recheck the scroll boundary only after the current trip finishes.
      syncPosition();
    }

    movement = gsap.timeline({
      paused: true,
      defaults: { ease: 'sine.inOut' },
      onComplete: finishTravel,
      onReverseComplete: finishTravel,
    })
      .to(control, { ...corner, duration: travelDuration }, 0)
      .to(origin, { '--glow-visibility': 0, duration: glowHandoffDuration }, 0)
      .to(afterglow, { scale: 2.25, filter: 'blur(42px)', duration: travelDuration }, 0)
      .to(afterglow, { opacity: 0.65, duration: glowHandoffDuration }, 0)
      .to(afterglow, { opacity: 0, duration: travelDuration - glowHandoffDuration }, glowHandoffDuration);

    if (toCorner) movement.play();
    else movement.progress(1, true).reverse();
  }

  window.addEventListener('scroll', syncPosition, { passive: true });
  window.addEventListener('pageshow', syncPosition);
  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches && movement) movement.progress(movement.reversed() ? 0 : 1);
  });
  syncPosition();
}
