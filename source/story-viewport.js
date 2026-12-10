export function storyViewport() {
  const visual = window.visualViewport;
  if (visual && visual.scale === 1) {
    return { top: visual.offsetTop, height: visual.height, width: visual.width };
  }
  return { top: 0, height: document.documentElement.clientHeight, width: document.documentElement.clientWidth };
}

export function storyScrollLimit(viewport = storyViewport()) {
  const scroller = document.scrollingElement;
  return Math.max(0, scroller.scrollHeight - Math.max(scroller.clientHeight, viewport.height));
}

export function setUpStoryViewport(screens) {
  const contentBoxes = new Map(screens.map((screen) =>
    [screen, screen.querySelector('.story-screen__content') ?? screen]));
  const edgeScreens = new Set([screens[0], screens.at(-1)].filter(Boolean));

  function centeredStop(screen, viewport, maximum) {
    const { top } = screen.getBoundingClientRect();
    const { height } = contentBoxes.get(screen).getBoundingClientRect();
    const midpoint = top + window.scrollY + (height - viewport.height) / 2 - viewport.top;
    const stop = Math.round(Math.max(0, Math.min(midpoint, maximum)));
    return { midpoint, stop };
  }

  function syncEdgeOffsets() {
    const viewport = storyViewport();
    const maximum = storyScrollLimit(viewport);
    for (const screen of edgeScreens) {
      const { midpoint, stop } = centeredStop(screen, viewport, maximum);
      // The first and last stops can be clamped by the document edges.
      const offset = Math.round(stop - midpoint);
      const value = offset ? `0 ${offset}px` : '';
      screen.style.setProperty('--story-center-offset', value);
    }
  }

  const geometry = new ResizeObserver(syncEdgeOffsets);
  for (const screen of edgeScreens) geometry.observe(screen);
  window.addEventListener('resize', syncEdgeOffsets);
  window.visualViewport?.addEventListener('resize', syncEdgeOffsets);
  window.addEventListener('pageshow', syncEdgeOffsets);
  syncEdgeOffsets();

  return (screen) => {
    const viewport = storyViewport();
    return centeredStop(screen, viewport, storyScrollLimit(viewport)).stop;
  };
}
