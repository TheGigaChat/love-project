import { expect, test } from '@playwright/test';

test('the drawn frame loops through three strokes and stays still with reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 667 });
  await page.goto('/');
  const hearts = page.locator('.first-hearts');
  const picture = hearts.locator('img');
  const frame = hearts.locator('.first-hearts__ink');
  const opacities = () => frame.locator('g').evaluateAll((strokes) =>
    strokes.map((stroke) => Number(getComputedStyle(stroke).opacity)));

  await hearts.evaluate((screen) => screen.scrollIntoView());
  await expect(hearts).toHaveCSS('background-color', 'rgb(53, 35, 65)');
  await expect(picture).toBeInViewport();
  await expect.poll(() => picture.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);

  const frames = await frame.evaluate(async (svg) => {
    const strokes = [...svg.querySelectorAll('g')];
    const indexes = [];
    const start = performance.now();

    while (performance.now() - start < 900) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const visible = strokes.map((stroke, index) => Number(getComputedStyle(stroke).opacity) ? index : -1)
        .filter((index) => index >= 0);
      if (visible.length !== 1) throw new Error('Exactly one stroke should be visible.');
      if (visible[0] !== indexes.at(-1)) indexes.push(visible[0]);
    }

    return indexes;
  });

  expect(new Set(frames)).toEqual(new Set([0, 1, 2]));
  expect(frames.slice(1).every((index, previous) => index === (frames[previous] + 1) % 3)).toBe(true);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(opacities).toEqual([1, 0, 0]);
  await expect(frame.locator('g').first()).toHaveCSS('animation-name', 'none');
});
