import { expect, test } from '@playwright/test';

test('the first-kiss sprite draws the sheet in order, pauses offscreen, and honors reduced motion', async ({ page }) => {
  await page.addInitScript(() => {
    window.spriteDraws = [];
    const drawImage = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (sheet, x, y, ...rest) {
      if (this.canvas.matches('[data-kiss-sprite]')) window.spriteDraws.push({ x, y, time: performance.now() });
      return drawImage.call(this, sheet, x, y, ...rest);
    };
  });

  await page.goto('/');
  const sprite = page.locator('[data-kiss-sprite]');
  const draws = () => page.evaluate(() => window.spriteDraws);
  await expect.poll(async () => (await draws()).length).toBe(1);
  expect((await draws())[0]).toMatchObject({ x: 0, y: 0 });
  await expect(sprite).toHaveCSS('image-rendering', 'pixelated');

  await sprite.evaluate((canvas) => canvas.closest('section').scrollIntoView());
  await expect.poll(async () => (await draws()).length).toBeGreaterThanOrEqual(13);
  const frames = await draws();
  expect(frames.slice(0, 13).map(({ x, y }) => [x, y])).toEqual([
    [0, 0], [64, 0], [128, 0], [192, 0],
    [0, 85], [64, 85], [128, 85], [192, 85],
    [0, 170], [64, 170], [128, 170], [192, 170], [0, 0],
  ]);
  const loopMs = frames[12].time - frames[1].time + 2000 / 12;
  expect(loopMs).toBeGreaterThan(1900);
  expect(loopMs).toBeLessThan(2100);

  await page.evaluate(async () => {
    window.scrollTo(0, 0);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  const offscreenDraws = (await draws()).length;
  await page.waitForTimeout(300);
  expect((await draws()).length).toBe(offscreenDraws);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await sprite.evaluate((canvas) => canvas.closest('section').scrollIntoView());
  await expect.poll(async () => (await draws()).length).toBe(1);
  await page.waitForTimeout(300);
  expect(await draws()).toEqual([expect.objectContaining({ x: 0, y: 0 })]);
});
