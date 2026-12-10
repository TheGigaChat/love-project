import { expect, test } from '@playwright/test';
import { startButton, playbackButton, tracks, scrollPosition, playhead, placeMonthTwo } from '../helpers.js';

async function swipe(page, positions, { steps = 8, delay = 25 } = {}) {
  const session = await page.context().newCDPSession(page);
  const touchPoints = (y) => [{ x: 120, y }];
  try {
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touchPoints(positions[0]) });
    for (let i = 1; i < positions.length; i += 1) {
      const from = positions[i - 1];
      const to = positions[i];
      for (let step = 1; step <= steps; step += 1) {
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: touchPoints(from + (to - from) * step / steps),
        });
        if (delay) await page.waitForTimeout(delay);
      }
    }
    // Release after a brief hold so momentum does not affect the next action.
    await page.waitForTimeout(100);
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await session.detach();
  }
}

test('Start, Pause and Resume work with swipes in either direction', async ({ page }) => {
  await page.goto('/');
  const playback = playbackButton(page);
  const music = page.locator('[data-soundtrack="pulse"]');
  await expect(playback).toBeHidden();
  await expect(music).toHaveJSProperty('paused', true);

  await startButton(page).tap();
  await expect.poll(() => scrollPosition(page)).toBeGreaterThan(20);
  await expect(music).toHaveJSProperty('paused', true);
  await playback.dispatchEvent('click');
  await expect(playback).toHaveAccessibleName('Продолжить');
  await expect(playback).toHaveText('');
  await expect(page.locator('[data-start] [data-label]')).toBeHidden();
  const pausedAt = await scrollPosition(page);
  await expect(music).toHaveJSProperty('paused', true);
  expect(await scrollPosition(page)).toBe(pausedAt);

  await playback.tap();
  await expect.poll(() => scrollPosition(page)).toBeGreaterThan(pausedAt + 10);
  await swipe(page, [620, 370]);
  await expect(playback).toHaveAccessibleName('Продолжить');
  const afterForwardSwipe = await scrollPosition(page);
  expect(afterForwardSwipe).toBeGreaterThan(pausedAt + 100);

  await playback.tap();
  await expect.poll(() => scrollPosition(page)).toBeGreaterThan(afterForwardSwipe + 10);
  const beforeBackwardSwipe = await scrollPosition(page);
  await swipe(page, [280, 610], { steps: 6, delay: 0 });
  await expect(playback).toHaveAccessibleName('Продолжить');
  expect(await scrollPosition(page)).toBeLessThan(beforeBackwardSwipe - 60);
});

test('autoplay visits when-it-was before first kiss, then reveals and crossfades in order', async ({ page }) => {
  const response = await page.request.get('/story-config.json');
  const { screens } = await response.json();
  const holds = new Map(screens.map(({ id, holdSeconds = 0 }) => [id, holdSeconds * 1000]));
  const totalHoldMs = [...holds.values()].reduce((total, hold) => total + hold, 0);
  test.setTimeout(totalHoldMs + 15000);
  const kissHoldMs = holds.get('first-kiss');

  const reveals = new Map(screens.map(({ id, reveals = [] }) => {
    let endMs = 0;
    const timings = reveals.map(({ target, delaySeconds, durationSeconds }) => {
      const startMs = endMs + delaySeconds * 1000;
      const durationMs = durationSeconds * 1000;
      endMs = startMs + durationMs;
      return [target, { startMs, durationMs, endMs }];
    });
    return [id, new Map(timings)];
  }));

  const assertionSlackMs = 1200;

  async function expectRevealStart(locator, { startMs }, elapsed) {
    await expect(locator).toHaveAttribute('data-reveal-state', 'running', { timeout: startMs + assertionSlackMs });
    const observedMs = await elapsed();
    expect(observedMs).toBeGreaterThan(startMs - 200);
    expect(observedMs).toBeLessThan(startMs + 600);
  }

  async function expectRevealFinish(locator, { durationMs }) {
    await expect(locator).not.toHaveAttribute('data-reveal-state', /pending|running/, {
      timeout: durationMs + assertionSlackMs,
    });
  }
  await page.goto('/');
  const kiss = page.locator('[data-story-screen="first-kiss"]');
  const [first, second, last] = await kiss.locator('[data-reveal-target]').all();
  const pulse = page.locator('[data-soundtrack="pulse"]');
  const happiness = page.locator('[data-soundtrack="happiness"]');

  const chat = page.locator('[data-story-screen="when-it-was"]');
  const cover = page.locator('[data-story-screen="intro"]');
  const background = await cover.evaluate((screen) => getComputedStyle(screen).backgroundColor);
  await expect(chat).toHaveCSS('background-color', background);
  await expect(kiss).toHaveCSS('background-color', background);

  await startButton(page).tap();
  await expect.poll(() => chat.evaluate((screen) => Math.abs(screen.getBoundingClientRect().top))).toBeLessThan(1);
  await expect(chat.locator('img')).toBeInViewport();
  await expect(pulse).toHaveJSProperty('paused', false);
  const chatDateTiming = reveals.get('when-it-was').get('date');
  await expect(chat.locator('[data-reveal-target="date"]')).not.toHaveAttribute('data-reveal-state', /pending|running/, {
    timeout: chatDateTiming.endMs + assertionSlackMs,
  });
  const arrival = await page.waitForFunction(() => {
    const top = document.querySelector('.first-kiss').getBoundingClientRect().top;
    return Math.abs(top) < 1 && { y: window.scrollY, time: performance.now() };
  });
  const { y: settledAt, time: holdStarted } = await arrival.jsonValue();
  const timeInScene = () => page.evaluate((start) => performance.now() - start, holdStarted);
  const kissReveals = reveals.get('first-kiss');
  const firstTiming = kissReveals.get('first-kiss-line');
  const secondTiming = kissReveals.get('language-of-love');
  const lastTiming = kissReveals.get('thats-better');
  await expect(kiss.locator('canvas')).toBeInViewport();
  await expect(first).toHaveAttribute('data-reveal-state', 'pending');
  await expect(pulse).toHaveJSProperty('paused', false);
  await expectRevealStart(first, firstTiming, timeInScene);
  await expect(first.locator('span')).toHaveCSS('filter', /first-kiss-reveal-filter/);
  await expect(second).toHaveAttribute('data-reveal-state', 'pending');

  await expectRevealStart(second, secondTiming, timeInScene);
  await expectRevealFinish(first, firstTiming);
  await expect(last).toHaveAttribute('data-reveal-state', 'pending');
  await expect(happiness).toHaveJSProperty('paused', true);

  await expectRevealFinish(second, secondTiming);
  await expect(happiness).toHaveJSProperty('paused', false);
  await expect(pulse).toHaveJSProperty('paused', false);
  await expect.poll(() => playhead(happiness)).toBeGreaterThan(0.1);

  await expectRevealStart(last, lastTiming, timeInScene);
  await expect(last).toHaveText('Так-то лучше');
  await expectRevealFinish(last, lastTiming);
  expect(await scrollPosition(page)).toBe(settledAt);

  await page.waitForFunction((y) => window.scrollY > y + 1, settledAt);
  expect(await timeInScene()).toBeGreaterThan(kissHoldMs - 100);
  expect(await timeInScene()).toBeLessThan(kissHoldMs + 500);

  const hearts = page.locator('[data-story-screen="first-hearts"]');
  const caption = hearts.locator('figcaption');
  const heartsArrival = await page.waitForFunction(() => {
    const top = document.querySelector('.first-hearts').getBoundingClientRect().top;
    return Math.abs(top) < 1 && performance.now();
  });
  const heartsSettledAt = await heartsArrival.jsonValue();
  await expect(hearts.locator('img')).toBeInViewport();
  await expect(hearts.locator('img')).toHaveJSProperty('complete', true);
  await expect(caption.locator('span')).toHaveCSS('opacity', '0');
  const captionTiming = reveals.get('first-hearts').get('hearts-caption');
  const timeInHeartsScene = () => page.evaluate((start) => performance.now() - start, heartsSettledAt);
  await expectRevealStart(caption, captionTiming, timeInHeartsScene);
  await expect(caption.locator('span')).toHaveCSS('filter', /first-hearts-reveal-filter/);
  await expect(caption).toHaveText('Наши первые сердечки💘');
  await expectRevealFinish(caption, captionTiming);

  const love = page.locator('[data-story-screen="first-love-you"]');
  const message = love.locator('[data-reveal-target="love-message"]');
  const date = love.locator('[data-reveal-target="love-date"]');
  const loveArrival = await page.waitForFunction(() => {
    const top = document.querySelector('.first-love-you').getBoundingClientRect().top;
    return Math.abs(top) < 1 && performance.now();
  });
  const loveSettledAt = await loveArrival.jsonValue();
  const timeInLoveScene = () => page.evaluate((start) => performance.now() - start, loveSettledAt);
  await expect(love.locator('img')).toBeInViewport();
  await expect.poll(() => love.locator('img').evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
  await expect(message).toHaveAttribute('data-reveal-state', 'pending');
  await expect(date).toHaveAttribute('data-reveal-state', 'pending');
  await expect(happiness).toHaveJSProperty('paused', false);

  const loveReveals = reveals.get('first-love-you');
  await expectRevealStart(message, loveReveals.get('love-message'), timeInLoveScene);
  await expect(message.locator('span')).toHaveCSS('filter', /first-love-you-reveal-filter/);
  await expect(message).toHaveText('Ты первая сказала «Я тебя люблю». Это очень важно для меня.', { useInnerText: true });
  await expect(date).toHaveAttribute('data-reveal-state', 'pending');

  const loveDateTiming = loveReveals.get('love-date');
  await expectRevealStart(date, loveDateTiming, timeInLoveScene);
  await expect(date).toHaveText('7 сентября');
  await expectRevealFinish(date, loveDateTiming);

  const closer = page.locator('[data-story-screen="getting-closer"]');
  const closerCaption = closer.locator('figcaption');
  const closerArrival = await page.waitForFunction(() => {
    const top = document.querySelector('.getting-closer').getBoundingClientRect().top;
    return Math.abs(top) < 1 && performance.now();
  });
  const closerSettledAt = await closerArrival.jsonValue();
  for (const screenshot of await closer.locator('img').all()) {
    await expect(screenshot).toBeInViewport({ ratio: 1 });
    await expect.poll(() => screenshot.evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
  }
  await expect(closer.locator('.getting-closer__drawing')).toHaveCount(4);
  await expect(closer.locator('.getting-closer__frame')).toHaveCount(2);
  await expect(closer.locator('.getting-closer__frame .memory-screenshot__stroke')).toHaveCount(6);
  await expect(closerCaption).toHaveAttribute('data-reveal-state', 'pending');
  const closerTiming = reveals.get('getting-closer').get('closer-caption');
  const timeInCloserScene = () => page.evaluate((start) => performance.now() - start, closerSettledAt);
  await expectRevealStart(closerCaption, closerTiming, timeInCloserScene);
  await expect(closerCaption.locator('span')).toHaveCSS('filter', /getting-closer-reveal-filter/);
  await expect(closerCaption).toHaveText('Мы очень быстро стали сближаться', { useInnerText: true });
  await expectRevealFinish(closerCaption, closerTiming);

  const reaction = page.locator('[data-story-screen="love-reaction"]');
  const drawing = reaction.locator('.love-reaction__art img');
  await page.waitForFunction(() => Math.abs(document.querySelector('.love-reaction').getBoundingClientRect().top) < 1);
  await expect(drawing).toBeInViewport();
  await expect.poll(() => drawing.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
  await expect(reaction.locator('[data-reveal-target]')).toHaveCount(0);
  const clip = reaction.locator('video');
  await expect(clip).toHaveJSProperty('muted', true);
  await expect(clip).toHaveJSProperty('paused', false);
  const reactionVideo = await clip.elementHandle();
  await page.waitForFunction(video => video.currentTime > video.duration - 0.6, reactionVideo);
  await page.waitForFunction(video => !video.paused && video.currentTime < 1, reactionVideo);

  const happinessMemory = page.locator('[data-story-screen="happiness-memory"]');
  const happinessArrival = await page.waitForFunction(() => {
    const top = document.querySelector('.happiness-memory').getBoundingClientRect().top;
    return Math.abs(top) < 1 && performance.now();
  });
  const happinessSettledAt = await happinessArrival.jsonValue();
  const timeInHappiness = () => page.evaluate((start) => performance.now() - start, happinessSettledAt);
  for (const photo of await happinessMemory.locator('img').all()) {
    await expect(photo).toBeInViewport();
    await expect.poll(() => photo.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
  }
  await expect(happinessMemory.locator('video')).toHaveJSProperty('paused', false);
  const firstLine = happinessMemory.locator('[data-reveal-target="my-happiness"]');
  const secondLine = happinessMemory.locator('[data-reveal-target="together-caption"]');
  const happinessReveals = reveals.get('happiness-memory');
  await expect(firstLine).toHaveAttribute('data-reveal-state', 'pending');
  await expectRevealStart(firstLine, happinessReveals.get('my-happiness'), timeInHappiness);
  await expect(firstLine.locator('span')).toHaveCSS('filter', /happiness-memory-reveal-filter/);
  await expect(firstLine).toHaveText('Счастье моё');
  await expect(secondLine).toHaveAttribute('data-reveal-state', 'pending');
  const togetherTiming = happinessReveals.get('together-caption');
  await expectRevealStart(secondLine, togetherTiming, timeInHappiness);
  await expect(secondLine).toHaveText('Быть с тобой вдвоём', { useInnerText: true });
  await expectRevealFinish(secondLine, togetherTiming);
  await expect(playbackButton(page)).toHaveAccessibleName('Продолжить', {
    timeout: holds.get('happiness-memory') + assertionSlackMs,
  });
  await expect(pulse).toHaveJSProperty('paused', true);
  await expect(happiness).toHaveJSProperty('paused', false);
  await expect(page.locator('#month-one, #month-two, [data-soundtrack="save-me"]')).toHaveCount(0);
});

test('reloading picks up changed hold, reveal and music settings from the runtime JSON', async ({ page }) => {
  await page.goto('/');
  await page.route('**/story-config.json', async (route) => {
    const response = await route.fetch();
    const config = await response.json();
    const chat = config.screens.find(({ id }) => id === 'when-it-was');
    chat.holdSeconds = 1.5;
    const question = chat.reveals.find(({ target }) => target === 'question');
    question.delaySeconds = 0.1;
    question.durationSeconds = 0.1;
    const date = chat.reveals.find(({ target }) => target === 'date');
    date.delaySeconds = 0.1;
    date.durationSeconds = 0.1;
    config.musicCues.find(({ track }) => track === 'pulse').screen = 'first-kiss';
    await route.fulfill({ json: config });
  });
  await page.reload();
  await startButton(page).tap();

  const date = page.locator('#opening-memory-date');
  await expect(date).toHaveAttribute('data-reveal-state', 'pending');
  const arrival = await page.waitForFunction(() => {
    const top = document.querySelector('.opening-memory').getBoundingClientRect().top;
    return Math.abs(top) < 1 && { y: window.scrollY, time: performance.now() };
  });
  const { y, time } = await arrival.jsonValue();
  const pulse = page.locator('[data-soundtrack="pulse"]');
  await expect(pulse).toHaveJSProperty('paused', true);
  await expect(date).not.toHaveAttribute('data-reveal-state', /pending|running/);
  expect(await scrollPosition(page)).toBe(y);

  await page.waitForFunction((position) => window.scrollY > position + 1, y, { timeout: 3500 });
  const hold = await page.evaluate((arrivedAt) => performance.now() - arrivedAt, time);
  expect(hold).toBeGreaterThan(1300);
  expect(hold).toBeLessThan(2300);
  await expect(pulse).toHaveJSProperty('paused', false);
});

test('a native swipe before the first Play tap lets playback start from the corner', async ({ page }) => {
  await page.goto('/');
  await expect(startButton(page)).toBeEnabled();
  const playback = playbackButton(page);
  const musicToggle = page.locator('[data-music-toggle]');
  const first = tracks(page).first();

  await swipe(page, [620, 370]);
  await expect.poll(() => scrollPosition(page)).toBeGreaterThan(100);
  await expect(playback).toHaveAccessibleName('Начать');
  await expect.poll(async () => (await playback.boundingBox()).y).toBeLessThan(35);
  await expect(musicToggle).toBeHidden();
  await expect(first).toHaveJSProperty('paused', true);

  const at = await scrollPosition(page);
  await playback.tap();
  await expect(playback).toHaveAccessibleName('Пауза');
  await expect.poll(() => scrollPosition(page)).toBeGreaterThan(at + 10);
  await expect(musicToggle).toBeVisible();
  await expect(first).toHaveJSProperty('paused', true);

  await playback.tap();
  await expect(playback).toHaveAccessibleName('Продолжить');
  await page.locator('[data-story-screen="when-it-was"]').evaluate((screen) => screen.scrollIntoView());
  await expect(first).toHaveJSProperty('paused', false);
});

test('a quick swipe away and back finishes the outward trip before returning to center', async ({ page }) => {
  await page.goto('/');
  const start = page.locator('[data-start]');
  const playback = playbackButton(page);
  await expect(start).toBeEnabled();
  const origin = await start.boundingBox();

  // Sample each frame so the brief arrival at the corner is recorded.
  await playback.evaluate((button) => {
    window.controlPositions = [];
    function sample() {
      const { top } = button.getBoundingClientRect();
      window.controlPositions.push({ top, scroll: window.scrollY, visible: !button.hidden });
      if (window.controlPositions.length < 240) requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  });
  await swipe(page, [620, 410, 720], { steps: 4, delay: 0 });
  await expect.poll(() => scrollPosition(page)).toBe(0);
  await expect(start).toBeVisible();
  await expect(playback).toBeHidden();

  const positions = await page.evaluate(() => window.controlPositions);
  const returnedToTop = positions.findIndex(({ scroll, visible, top }) =>
    scroll === 0 && visible && top > 35);
  expect(returnedToTop).toBeGreaterThanOrEqual(0);
  const finishedOutward = positions.findIndex(({ visible, top }, i) =>
    i > returnedToTop && visible && top < 35);
  expect(finishedOutward).toBeGreaterThan(returnedToTop);
  expect(positions.slice(finishedOutward).some(({ visible, top }) =>
    visible && Math.abs(top - origin.y) < 2)).toBe(true);
});

test('the muted inline clip plays only while in view', async ({ page }) => {
  test.skip(true, 'The prototype video page is commented out.');
  await page.goto('/');
  const clip = page.locator('video');
  await expect(clip).toHaveJSProperty('muted', true);
  await expect(clip).toHaveJSProperty('playsInline', true);
  await expect(clip).toHaveJSProperty('paused', true);

  await clip.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await expect.poll(() => playhead(clip)).toBeGreaterThan(0.1);
  await placeMonthTwo(page, 0);
  await expect(clip).toHaveJSProperty('paused', true);

  await clip.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await expect(clip).toHaveJSProperty('paused', false);
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(clip).toHaveJSProperty('paused', true);
});

test('the visual entrance follows scroll in both directions', async ({ page }) => {
  test.skip(true, 'The prototype second chapter is commented out.');
  await page.goto('/');
  const entrance = page.locator('[data-chapter-entrance]');
  const clipPath = () => entrance.evaluate((element) => getComputedStyle(element).clipPath);

  await placeMonthTwo(page, 0.85);
  const entrancePath = await clipPath();
  await placeMonthTwo(page, 0.45);
  await expect.poll(clipPath).not.toBe(entrancePath);
  const halfwayPath = await clipPath();
  await placeMonthTwo(page, 0);
  await expect.poll(clipPath).toBe('inset(0%)');

  await placeMonthTwo(page, 0.45);
  await expect.poll(clipPath).toBe(halfwayPath);
  await placeMonthTwo(page, 0.85);
  await expect.poll(clipPath).toBe(entrancePath);
});

test('the intro stays silent and the soundtrack crossfades at first kiss', async ({ page }) => {
  await page.addInitScript(() => {
    const fadeStarts = new WeakMap();
    const setValue = AudioParam.prototype.setValueAtTime;
    const ramp = AudioParam.prototype.linearRampToValueAtTime;
    window.fadeDurations = [];
    AudioParam.prototype.setValueAtTime = function (value, time) {
      fadeStarts.set(this, time);
      return setValue.call(this, value, time);
    };
    AudioParam.prototype.linearRampToValueAtTime = function (value, time) {
      if (value > 0) window.fadeDurations.push(Math.round((time - fadeStarts.get(this)) * 1000));
      return ramp.call(this, value, time);
    };
  });
  await page.goto('/');
  const first = page.locator('[data-soundtrack="pulse"]');
  const second = page.locator('[data-soundtrack="happiness"]');
  const fades = () => page.evaluate(() => window.fadeDurations);
  await expect(first).toHaveJSProperty('paused', true);
  await expect(second).toHaveJSProperty('paused', true);

  await startButton(page).tap();
  await playbackButton(page).dispatchEvent('click');
  await expect(first).toHaveJSProperty('paused', true);
  await expect(second).toHaveJSProperty('paused', true);
  expect(await fades()).toEqual([]);

  await page.getByRole('region', { name: '5 сентября' }).evaluate(async (scene) => {
    scene.scrollIntoView({ block: 'start' });
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await expect(first).toHaveJSProperty('paused', false);
  await expect(second).toHaveJSProperty('paused', true);
  expect(decodeURIComponent(await first.getAttribute('src'))).toBe('/media/month-01/music/GRILLYAZH - Пульс.mp3');
  await expect.poll(fades).toContain(3000);
  const audioAt = await playhead(first);
  await expect.poll(() => playhead(first)).toBeGreaterThan(audioAt + 0.15);

  await page.locator('.first-kiss').evaluate((screen) => screen.scrollIntoView());
  await expect(second).toHaveJSProperty('paused', false, { timeout: 6500 });
  await expect(first).toHaveJSProperty('paused', false);
  await expect(first).toHaveJSProperty('paused', true);
  const firstPlayhead = await playhead(first);
  expect(firstPlayhead).toBeGreaterThan(2);

  await page.locator('.opening-memory').evaluate((screen) => screen.scrollIntoView());
  await expect(first).toHaveJSProperty('paused', false);
  expect(await playhead(first)).toBeLessThan(firstPlayhead - 1);
  await expect(second).toHaveJSProperty('paused', true);

  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(first).toHaveJSProperty('paused', true);
  await expect(second).toHaveJSProperty('paused', true);
});
