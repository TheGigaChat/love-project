const FRAME_WIDTH = 64;
const FRAME_HEIGHT = 85;
const FRAME_COUNT = 12;
const FRAME_MS = 2000 / FRAME_COUNT;

export async function setUpKissSprite(canvas) {
  const context = canvas.getContext('2d');
  if (!context) return;

  const sheet = new Image();
  sheet.src = canvas.dataset.kissSprite;
  await sheet.decode();

  const frames = [];
  for (let index = 0; index < FRAME_COUNT; index += 1) {
    frames.push({ x: (index % 4) * FRAME_WIDTH, y: Math.floor(index / 4) * FRAME_HEIGHT });
  }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let inView = false;
  let request;
  let startTime;
  let drawnFrame;

  function draw(index) {
    if (index === drawnFrame) return;

    const { x, y } = frames[index];
    context.clearRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
    context.drawImage(sheet, x, y, FRAME_WIDTH, FRAME_HEIGHT, 0, 0, FRAME_WIDTH, FRAME_HEIGHT);
    drawnFrame = index;
  }

  function tick(time) {
    startTime ??= time;
    draw(Math.floor((time - startTime) / FRAME_MS) % FRAME_COUNT);
    request = requestAnimationFrame(tick);
  }

  function sync() {
    if (inView && !document.hidden && !reducedMotion.matches) {
      request ??= requestAnimationFrame(tick);
      return;
    }

    cancelAnimationFrame(request);
    request = undefined;
    startTime = undefined;
    if (reducedMotion.matches) draw(0);
  }

  context.imageSmoothingEnabled = false;
  draw(0);

  const observer = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    sync();
  });
  observer.observe(canvas);
  document.addEventListener('visibilitychange', sync);
  reducedMotion.addEventListener('change', sync);
}
