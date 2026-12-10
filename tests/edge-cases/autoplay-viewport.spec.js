import { expect, test } from '@playwright/test';
import { startButton } from '../helpers.js';

test('autoplay locks each destination and recenters once after a toolbar change', async ({ page }) => {
  await page.addInitScript(() => {
    const readHeight = Object.getOwnPropertyDescriptor(VisualViewport.prototype, 'height').get;
    Object.defineProperty(visualViewport, 'height', {
      get: () => readHeight.call(visualViewport) + window.toolbarHeightChange,
    });
    window.toolbarHeightChange = -60;
    window.scrollCommands = [];
    const scrollTo = window.scrollTo.bind(window);
    window.scrollTo = (options) => {
      if (options?.behavior === 'instant') window.scrollCommands.push(options.top);
      scrollTo(options);
    };
  });

  await page.route('**/story-config.json', async (route) => {
    const response = await route.fetch();
    const config = await response.json();
    for (const screen of config.screens) {
      if (screen.holdSeconds !== undefined) screen.holdSeconds = 1.5;
    }
    await route.fulfill({ json: config });
  });

  await page.goto('/');
  const chat = page.locator('[data-story-screen="when-it-was"]');
  const kiss = page.locator('[data-story-screen="first-kiss"]');
  const viewportCenter = () => page.evaluate(() => visualViewport.height / 2);
  const position = (screen) => screen.locator('.story-screen__content').evaluate((content) => {
    const { top, height } = content.getBoundingClientRect();
    return { documentCenter: top + scrollY + height / 2, viewportCenter: top + height / 2 };
  });
  const commands = () => page.evaluate(() => window.scrollCommands);
  const setHeightChange = (offset) => page.evaluate((height) => {
    window.toolbarHeightChange = height;
    visualViewport.dispatchEvent(new Event('resize'));
  }, offset);

  const lockedChat = Math.round((await position(chat)).documentCenter - await viewportCenter());
  await startButton(page).tap();
  await page.waitForFunction(() => window.scrollCommands.at(-1) > 500);
  await setHeightChange(0);
  await page.waitForFunction(() => window.scrollCommands.at(-1) > 700);
  await setHeightChange(-40);
  await page.waitForFunction(() => window.scrollCommands.at(-1) > 850);
  await setHeightChange(0);

  const centeredChat = Math.round((await position(chat)).documentCenter - await viewportCenter());
  await expect.poll(async () => (await commands()).at(-1)).toBe(centeredChat);
  const firstTrip = await commands();
  const backward = firstTrip.filter((y, index) => index > 0 && y < firstTrip[index - 1] - 0.5);
  expect(backward).toEqual([centeredChat]);
  expect(Math.abs(firstTrip.at(-2) - lockedChat)).toBeLessThan(1);

  await setHeightChange(-40);
  await page.waitForTimeout(300);
  expect((await commands()).at(-1)).toBe(centeredChat);

  const nextStop = Math.round((await position(kiss)).documentCenter - await viewportCenter());
  await expect.poll(async () => (await commands()).at(-1)).toBeCloseTo(nextStop, 0);
  expect((await position(kiss)).viewportCenter).toBeCloseTo(await viewportCenter(), 0);
});
