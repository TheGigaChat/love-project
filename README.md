# Love Project

A phone-first memory story in Russian, built with Vite and GSAP.

## Local development

Use Node.js 22.12 or later. In PowerShell, run:

```powershell
Set-Location 'C:\IT Folder\love-project'
npm ci
npm run dev
```

Run `npm ci` on first setup and after the lockfile changes. For everyday development, run `npm run dev` from the project folder. Open the **Local** URL Vite prints, usually `http://localhost:5173`. Vite updates the page as you edit. Press **Ctrl+C** to stop the server.

Edit the story copy in `index.html`, the styles and playback code in `source/`, and the site media in `public/media/`. Use Russian for visitor-facing text.

## Tune playback and music

Edit `public/story-config.json` and reload the page. Each entry in `screens` has a readable name and a stable ID that matches its `data-story-screen` in `index.html`. Keep the list in story order.

- Set `holdSeconds` to hold on a screen before advancing. Omit it for a screen that is part of free scrolling.
- Adjust `delaySeconds` and `durationSeconds` in the chat's `reveals`. The question starts after `screenSettled` and the date's delay starts when the question finishes.
- Put songs in `tracks` and choose their entry screens in `musicCues`. Use `null` as the track for a cue that returns to silence.

Vite includes the JSON as a separate `story-config.json` beside the built page. Replace that deployed file wherever the site is hosted to tune the timing and music without rebuilding the app.

## Test on your iPhone

Start the development server with network access:

```powershell
npm run dev -- --host 0.0.0.0
```

Connect your computer and iPhone to the same Wi-Fi network, then open the **Network** URL Vite prints in Safari. Tap **Начать** to start auto-scroll. The soundtrack begins when the first chapter enters.

## Preview the production build

```powershell
npm run build
npm run preview
```

The build goes into `dist/`. To preview that build on your phone, use `npm run preview -- --host 0.0.0.0` and open its **Network** URL.

## Run the browser tests

Install the Playwright browser once:

```powershell
npx playwright install chromium --only-shell
```

| Command | Coverage |
| --- | --- |
| `npm run test:main` | Happy-path tests for day-to-day development |
| `npm run test:edge` | Edge cases and regressions |
| `npm test` | Both suites |

The tests in `tests/` start a local Vite server automatically.
