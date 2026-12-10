import { expect, test } from '@playwright/test';

for (const screenId of ['first-hearts', 'first-love-you']) {
  test(`the drawn frame and doodle loop on ${screenId} and honor reduced motion`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 667 });
    await page.goto('/');
    const screen = page.locator(`[data-story-screen="${screenId}"]`);
    const picture = screen.locator('img');
    const frame = screen.locator('.memory-screenshot__ink');
    const doodle = screen.locator('.memory-screenshot__doodle');
    const opacities = (drawing) => drawing.locator('.memory-screenshot__stroke').evaluateAll((strokes) =>
      strokes.map((stroke) => Number(getComputedStyle(stroke).opacity)));

    await screen.evaluate((element) => element.scrollIntoView());
    await expect(screen).toHaveCSS('background-color', 'rgb(53, 35, 65)');
    await expect(picture).toBeInViewport();
    await expect.poll(() => picture.evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);

    const frames = await frame.evaluate(async (svg) => {
      const strokes = [...svg.querySelectorAll('.memory-screenshot__stroke')];
      const doodles = [...svg.nextElementSibling.querySelectorAll('.memory-screenshot__stroke')];
      const indexes = [];
      const start = performance.now();

      while (performance.now() - start < 900) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const visible = strokes.map((stroke, index) => Number(getComputedStyle(stroke).opacity) ? index : -1)
          .filter((index) => index >= 0);
        if (visible.length !== 1) throw new Error('Exactly one frame stroke should be visible.');
        const visibleDoodles = doodles.filter((doodle) => Number(getComputedStyle(doodle).opacity));
        if (visibleDoodles.length !== 1 || visibleDoodles[0] !== doodles[visible[0]]) {
          throw new Error('The doodle should advance with the frame.');
        }
        if (visible[0] !== indexes.at(-1)) indexes.push(visible[0]);
      }

      return indexes;
    });

    expect(new Set(frames)).toEqual(new Set([0, 1, 2]));
    expect(frames.slice(1).every((index, previous) => index === (frames[previous] + 1) % 3)).toBe(true);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect.poll(() => opacities(frame)).toEqual([1, 0, 0]);
    await expect.poll(() => opacities(doodle)).toEqual([1, 0, 0]);
    await expect(frame.locator('g').first()).toHaveCSS('animation-name', 'none');
  });
}
