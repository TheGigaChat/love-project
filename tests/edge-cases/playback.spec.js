import { expect, test } from '@playwright/test';
import { startButton, playbackButton, scrollPosition, playhead, placeMonthTwo } from '../helpers.js';

test('late scroll updates do not pause touch playback', async ({ page }) => {
  await page.addInitScript(() => {
    const scrollTo = window.scrollTo.bind(window);
    window.scrollTo = (...args) => {
      if (args[0]?.behavior === 'instant') {
        if (window.allowAutoplayScroll) setTimeout(() => scrollTo(...args), 45);
      } else {
        scrollTo(...args);
      }
    };
  });

  await page.goto('/');
  await startButton(page).tap();
  await expect(page.locator('[data-start]')).toHaveAccessibleName('Пауза');
  await expect(playbackButton(page)).toBeHidden();
  expect(await scrollPosition(page)).toBe(0);
  await page.evaluate(() => { window.allowAutoplayScroll = true; });
  await expect.poll(() => scrollPosition(page)).toBeGreaterThan(30);
  await expect(playbackButton(page)).toHaveAccessibleName('Пауза');
});

test('the fixed music button toggles the current chapter soundtrack', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 667 });
  await page.goto('/');
  const musicToggle = page.locator('[data-music-toggle]');
  const playback = playbackButton(page);
  const first = page.locator('[data-soundtrack="pulse"]');
  const second = page.locator('[data-soundtrack="happiness"]');
  await expect(musicToggle).toBeHidden();
  await startButton(page).tap();
  await expect(musicToggle).toHaveText('Выключить музыку');
  await expect(first).toHaveJSProperty('paused', true);
  await expect(second).toHaveJSProperty('paused', true);
  await playback.tap();
  const stopBox = await musicToggle.boundingBox();
  expect(stopBox.x).toBeGreaterThanOrEqual(0);
  expect(stopBox.x + stopBox.width).toBeLessThanOrEqual(320);

  await page.locator('.opening-memory').evaluate((screen) => screen.scrollIntoView());
  await expect(first).toHaveJSProperty('paused', false);
  await page.locator('.first-kiss').evaluate((screen) => screen.scrollIntoView());
  await expect(second).toHaveJSProperty('paused', false, { timeout: 6500 });
  await expect(first).toHaveJSProperty('paused', false);
  await musicToggle.tap();
  await expect(musicToggle).toHaveText('Включить музыку');
  await expect(first).toHaveJSProperty('paused', true);
  await expect(second).toHaveJSProperty('paused', true);

  await page.evaluate(() => window.scrollBy(0, -80));
  const beforeResume = await scrollPosition(page);
  await playback.tap();
  await expect.poll(() => scrollPosition(page)).toBeGreaterThan(beforeResume + 12);
  await expect(first).toHaveJSProperty('paused', true);
  await expect(second).toHaveJSProperty('paused', true);

  await playback.tap();
  await page.locator('.opening-memory').evaluate((screen) => screen.scrollIntoView());
  await musicToggle.tap();
  await expect(musicToggle).toHaveText('Выключить музыку');
  await expect.poll(() => playhead(first)).toBeGreaterThan(0.2);
  await expect(second).toHaveJSProperty('paused', true);
  await expect(playback).toHaveAccessibleName('Продолжить');

  await musicToggle.tap();
  const stoppedAt = await playhead(first);
  await expect(first).toHaveJSProperty('paused', true);
  await musicToggle.tap();
  await expect.poll(() => playhead(first)).toBeGreaterThan(stoppedAt + 0.1);
});

test('the opening control scales up and gathers its dispersed glow during the return trip', async ({ page }) => {
  await page.goto('/');
  const start = page.locator('[data-start]');
  await expect(start).toBeEnabled();
  const origin = await start.boundingBox();
  const playback = playbackButton(page);
  const glow = page.locator('.cover__afterglow');

  await page.evaluate(() => window.scrollTo(0, 1));
  await expect(start).toBeHidden();
  await expect.poll(async () => Number(await glow.evaluate((element) =>
    getComputedStyle(element).opacity))).toBeGreaterThan(0.1);
  const expandedGlow = await glow.boundingBox();
  expect(expandedGlow.width).toBeGreaterThan(origin.width);
  expect(expandedGlow.x + expandedGlow.width / 2).toBeCloseTo(origin.x + origin.width / 2);

  await expect(glow).toHaveCSS('opacity', '0');
  await expect.poll(async () => (await playback.boundingBox()).y).toBeLessThan(35);
  const corner = await playback.boundingBox();
  expect(corner.x + corner.width).toBeGreaterThan(360);
  expect(await scrollPosition(page)).toBe(1);

  const returnFrames = await playback.evaluate(async (button) => {
    const glow = document.querySelector('.cover__afterglow');
    const icon = button.querySelector('.play-icon');
    const frames = [];
    const deadline = performance.now() + 4000;
    window.scrollTo(0, 0);

    while (!button.hidden && performance.now() < deadline) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      if (button.hidden) break;

      const { opacity, filter } = getComputedStyle(glow);
      const { width } = button.getBoundingClientRect();
      const iconWidth = parseFloat(getComputedStyle(icon, '::before').borderLeftWidth);
      frames.push({
        width,
        iconWidth: iconWidth * width / parseFloat(getComputedStyle(button).width),
        opacity: Number(opacity),
        blur: parseFloat(filter.slice(5)),
      });
    }

    return frames;
  });

  const grownBy = (width) => (width - corner.width) / (origin.width - corner.width);
  expect(returnFrames.some(({ width }) => grownBy(width) > 0.2 && grownBy(width) < 0.4)).toBe(true);
  expect(returnFrames.some(({ width }) => grownBy(width) > 0.6 && grownBy(width) < 0.8)).toBe(true);
  expect(Math.abs(returnFrames.at(-1).width - origin.width)).toBeLessThan(1);

  const diffuse = returnFrames.findIndex(({ opacity, blur }) => opacity > 0.08 && blur > 35);
  expect(diffuse).toBeGreaterThanOrEqual(0);
  expect(returnFrames.slice(diffuse + 1).some(({ opacity, blur }) => opacity > 0.25 && blur < 15)).toBe(true);

  await expect(start).toBeVisible();
  await expect(playback).toBeHidden();
  await expect(start).toHaveAccessibleName('Начать');
  await expect(glow).toHaveCSS('opacity', '0');
  await expect(page.locator('.cover__control')).toHaveCSS('--glow-visibility', '1');
  expect((await start.boundingBox()).y).toBeCloseTo(origin.y);
  const introIconWidth = await start.locator('.play-icon').evaluate((icon) =>
    parseFloat(getComputedStyle(icon, '::before').borderLeftWidth));
  expect(Math.abs(returnFrames.at(-1).iconWidth - introIconWidth)).toBeLessThan(1.6);
});

test('leaving the top during the return trip still lets the control reach the center first', async ({ page }) => {
  await page.goto('/');
  const start = page.locator('[data-start]');
  const playback = playbackButton(page);
  await expect(start).toBeEnabled();
  const origin = await start.boundingBox();
  const top = async () => (await playback.boundingBox()).y;

  await page.evaluate(() => window.scrollTo(0, 1));
  await expect(playback).toBeVisible();
  await expect.poll(top).toBeLessThan(35);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForFunction(() => document.querySelector('[data-playback]').getBoundingClientRect().top > 50);
  await page.evaluate(() => window.scrollTo(0, 1));
  await expect.poll(top, { intervals: [20] }).toBeGreaterThan(origin.y - 2);
  await expect.poll(top).toBeLessThan(35);
  await expect(start).toBeHidden();
});

test('reduced motion moves the control immediately in both directions', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const start = page.locator('[data-start]');
  const playback = playbackButton(page);
  await expect(start).toBeEnabled();
  const moveTo = (top) => page.evaluate(async (y) => {
    window.scrollTo(0, y);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, top);

  await moveTo(1);
  expect((await playback.boundingBox()).y).toBeLessThan(35);
  expect(await start.isVisible()).toBe(false);
  await moveTo(0);
  expect(await playback.isVisible()).toBe(false);
  expect(await start.isVisible()).toBe(true);
});

test('the chat matches the reference layout and resumes its pending reveal on a revisit', async ({ page }) => {
  await page.goto('/');
  const chat = page.locator('.opening-memory');
  const date = chat.locator('figcaption');
  const text = date.locator('span');
  const question = chat.locator('[data-reveal-target="question"]');
  const photo = chat.locator('img');
  const enter = () => chat.evaluate((screen) => screen.scrollIntoView({ block: 'start' }));
  const leave = () => page.evaluate(() => window.scrollTo(0, 0));

  await enter();
  await expect(photo).toBeInViewport();
  await expect(question).toHaveText('Ты помнишь когда ты это сказала?', { useInnerText: true });
  await expect(text).toHaveCSS('opacity', '0');
  const [screenBox, photoBox, dateBox, questionBox] = await Promise.all(
    [chat.locator('.story-screen__content'), photo, text, question].map((element) => element.boundingBox()),
  );
  expect((photoBox.y - screenBox.y) / screenBox.height).toBeCloseTo(0.227, 2);
  expect((questionBox.y + questionBox.height / 2 - screenBox.y) / screenBox.height).toBeCloseTo(0.5, 2);
  expect(dateBox.y - photoBox.y - photoBox.height).toBeGreaterThan(20);
  expect(dateBox.x + dateBox.width).toBeCloseTo(photoBox.x + photoBox.width);

  await expect(question).toHaveAttribute('data-reveal-state', 'running');
  await expect(question).not.toHaveAttribute('data-reveal-state', /pending|running/);
  await expect(date).toHaveAttribute('data-reveal-state', 'pending');
  await page.waitForTimeout(800);
  await leave();
  await expect(chat).not.toBeInViewport();
  await page.waitForTimeout(1900);
  await expect(date).toHaveAttribute('data-reveal-state', 'pending');

  await enter();
  await expect(question.locator('span')).toHaveCSS('filter', 'none');
  await page.waitForTimeout(1000);
  await expect(date).toHaveAttribute('data-reveal-state', 'pending');
  await page.waitForFunction(() => document.querySelector('#opening-memory-date').dataset.revealState === 'running');
  await expect(text).toHaveCSS('filter', /opening-reveal-filter/);
  await leave();
  await expect(date).not.toHaveAttribute('data-reveal-state', /pending|running/);
  await expect(text).toHaveCSS('filter', 'none');

  await enter();
  await expect(text).toHaveCSS('opacity', '1');
  await expect(text).toBeInViewport();
  await page.reload();
  await expect(text).toHaveCSS('opacity', '0');
});

test('Ink Bleed moves at the first-hearts boundary while scroll stays fixed', async ({ page }) => {
  await page.goto('/');
  const chapter = page.locator('.first-hearts');
  const canvas = chapter.locator('.ink-bleed');
  await expect(canvas).toBeAttached();
  await expect(canvas).not.toBeInViewport();

  await chapter.evaluate((screen) => {
    window.scrollTo(0, screen.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.75);
  });
  const handoffAt = await scrollPosition(page);
  await expect(canvas).toBeInViewport();
  const initial = await canvas.evaluate((surface) => {
    const gl = surface.getContext('webgl2');
    const program = gl.getParameter(gl.CURRENT_PROGRAM);
    return {
      time: performance.now(),
      travel: gl.getUniform(program, gl.getUniformLocation(program, 'uTravel')),
      destination: Array.from(gl.getUniform(program, gl.getUniformLocation(program, 'uChapter')),
        (channel) => Math.round(channel * 255)),
      aboveCaption: surface.getBoundingClientRect().top >= document.querySelector('.first-kiss__closing').getBoundingClientRect().bottom,
      aboveFrame: surface.getBoundingClientRect().bottom <= document.querySelector('.memory-screenshot__ink').getBoundingClientRect().top,
    };
  });
  expect(initial.destination).toEqual([53, 35, 65]);
  expect(initial.aboveCaption).toBe(true);
  expect(initial.aboveFrame).toBe(true);

  await page.waitForFunction(({ time, travel }) => {
    const gl = document.querySelector('.first-hearts .ink-bleed').getContext('webgl2');
    const program = gl.getParameter(gl.CURRENT_PROGRAM);
    const current = gl.getUniform(program, gl.getUniformLocation(program, 'uTravel'));
    return performance.now() - time >= 2000 && current > travel + 300;
  }, initial);
  await expect(canvas).toBeInViewport();
  expect(await scrollPosition(page)).toBe(handoffAt);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(canvas).toHaveCount(0);
});

test('scrolling back through the exact music boundary restores the first track', async ({ page }) => {
  test.skip(true, 'The prototype second-chapter music cue is inactive.');
  await page.goto('/');
  await startButton(page).tap();
  await playbackButton(page).tap();
  await page.evaluate(() => document.fonts.ready);
  const boundary = await page.locator('#month-two').evaluate((chapter) =>
    Math.round(chapter.getBoundingClientRect().top + window.scrollY - window.innerHeight / 2),
  );
  const first = page.locator('[data-soundtrack="pulse"]');
  const second = page.locator('[data-soundtrack="happiness"]');
  const moveTo = (position) => page.evaluate(async (y) => {
    window.scrollTo(0, y);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    return window.scrollY;
  }, position);

  await moveTo(boundary + 20);
  await expect(first).toHaveJSProperty('paused', true);
  await expect(second).toHaveJSProperty('paused', false);

  // A slow return can land exactly at the start before moving outside the trigger.
  expect(await moveTo(boundary)).toBe(boundary);
  expect(await moveTo(boundary - 1)).toBe(boundary - 1);
  await expect(first).toHaveJSProperty('paused', false);
  await expect(second).toHaveJSProperty('paused', true);
});
