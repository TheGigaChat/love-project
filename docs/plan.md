# Project plan

Build a public, static, phone-first memory story. The author will choose the material and write the story. The initial structure has twelve months and a closing section, with room for an opening.

Research is collected in [visual references](references/visual.md) and [technical references](references/technical.md).

## Stage 1 · Playback prototype

1. Scaffold Vite with plain HTML, CSS, and JavaScript. Keep the Vite entry page at the root and the app modules in source.
2. Build a cover, one complete placeholder chapter, and the entrance into a second chapter with a different visual style.
3. Add a Start button and a fixed Pause / Resume control. Start initiates music and auto-scroll. A swipe pauses automatic motion and leaves native scrolling available. Resume starts from the current position.
4. Use GSAP ScrollTrigger for reversible scene motion. Include one visual transition that works while scrolling in either direction.
5. Test on the intended phone. Check whether reading time, pause, scrolling back, and resuming feel natural. Consider an opt-in Watch mode only if accidental swipes are an issue.

## Scene video and media loading

- Treat Telegram video notes as optional until the author reviews the source clips. For the prototype, use a short placeholder MP4 displayed inline. A round clip can be cropped with CSS.
- Start the clip when its scene enters the viewport and pause it when the scene leaves. Use muted, inline playback for the first mobile test. If speech is part of a chosen clip, test audible playback from the opening Start interaction on the target phone before choosing how to present it. Retain the poster if playback is blocked.
- Prioritize the cover, initial typography, and the first scene's visible media. Start loading the next scene as it approaches and let later images and clips load as needed. Use fixed aspect ratios, placeholders, or posters so arriving media does not shift the scroll position.
- If the opening has a noticeable wait, show progress for the opening assets. Start is available once the first scene is ready.

## Stage 1.5 · Opening screen

1. Build a full-screen, near-black intro. Remove the header from this screen and center a bold white «Вход только для Ариши» above a glowing, outlined Play button with a white icon. Use blurred layers for the title glow. Place «Лучше в наушниках» and a small headphone icon below the button.
2. Start auto-scroll on the Play tap. Link the button’s move from the center to the top-right corner to scroll progress with `expo.inOut`. The sharp outline and icon become the fixed Pause / Resume control. The blurred copy stays at the button’s starting point, spreads outward, and fades.
3. Adapt the Ink Bleed effect at the boundary between the intro and the next screen. Prototype a black-to-lilac transition with a narrow wine-red rim and a ragged, partially transparent edge that reshapes as the reader scrolls. Cue «Пульс» on the next screen. [Codrops demo 01](https://tympanus.net/Demos/SeamTransitions/index.html) · [Ink Bleed source](https://github.com/codrops/SeamTransitions/blob/main/js/seams/ink.js)
4. Refine the title’s glow with a slow, subtle pulse after the background transition feels right. Check the Play control and the transition in Safari on iPhone with slow scrolling, fast swipes, and scrolling backward.

## Stage 1.6 · Screen-by-screen playback

Prototype playback across three phone-height stops: the intro, the silent black chat screen, and the entrance to the lilac first chapter. Implement and review the steps in this order.

1. **Animate the Play control first.** Use the page's scroll position to detect leaving and returning to the top. The first scroll away from the top starts a timed GSAP animation from the center to the upper-right corner, whether movement came from Play or a manual swipe. A visitor who swipes before pressing Play can start autoplay from the corner. Returning to the top sends the control back to the center. Each trip runs on its own timeline. While it is moving, track the latest scroll position and check it again on completion. If a reader swipes away and immediately returns, finish the outward trip, then animate back if the reader is still at the top. Review this step on iPhone before adding timed playback.
2. **Add eased travel and timed stops.** Try a roughly one-second ease-in-out between screen positions. Start each screen's configurable hold when it settles into place. For the chat screen, start with a five-second hold, then travel through Ink Bleed into the lilac screen.
3. **Handle Pause and Resume.** A manual swipe cancels autoplay and leaves scrolling under the reader's control. Resume from the current scroll position. Between screens, reuse the prototype's current linear scroll speed to reach the next screen, then start its hold and use eased travel again for the following leg. When paused during a hold, wait out the remaining time on Resume before starting the next move.
4. **Reveal «5 сентября» once per page load.** Show the chat screenshot immediately. Start the date reveal about two seconds after autoplay arrives or manual scrolling brings the chat screen into view. Use a timed SVG blur and alpha-threshold effect inspired by bleibtgleich’26. If the reader leaves before the reveal starts, cancel the pending timer and give them a fresh two seconds on their next visit. Once the reveal starts, let it finish and keep the date visible on later visits until reload. [Author's text animation breakdown](https://tympanus.net/codrops/2026/09/23/bleibtgleich26-a-180-turn-from-brutalism-to-minimalism/#text-animation)

On iPhone, check a quick swipe away and back, starting from the corner after a manual swipe, pausing during a move or a hold, and passing the chat screen before its reveal starts. Review the pacing before trying motion blur.

## Stage 1.7 · Screen configuration and chat layout

1. **Create `story-config.json` and move existing settings into it.** Load it at runtime as a separate JSON file so the author can replace it on the deployed site and reload to try new timings without rebuilding the app. Use an ordered `screens` array with a stable `id` and a readable `name` for each screen. List order gives each screen its position. Use IDs in music cues and other references so inserting a screen does not require renumbering. Read screen holds, reveal delays, and reveal durations from the JSON, all in seconds. A screen with `holdSeconds` is a playback stop. Keep the 1.5-second travel and its ease-in-out curve shared for now. Store the existing tracks in a named registry and use screen IDs to say where each track takes over. Reuse the current chapter-entry cue and crossfade behavior. Keep the Play control, Ink Bleed, and visibility rules in shared code.
2. **Rebuild the second screen to match the reference.** Show the chat screenshot immediately in the upper part of the screen. Keep «5 сентября» beneath it, aligned with its right edge, and center «Ты помнишь / когда ты это сказала?» in the viewport on two lines. When the chat screen settles into view, reveal the question with the existing SVG blur effect. Start revealing the date 2.5 seconds after the question finishes. Each reveal runs once per page load. Leaving before a reveal starts gives that pending reveal a fresh delay on return. A reveal that has already started finishes and stays visible on later visits.

The first configuration can look like this:

```json
{
  "screens": [
    { "id": "intro", "name": "Вступление" },
    {
      "id": "first-kiss-chat",
      "name": "Чат после первого поцелуя",
      "holdSeconds": 5,
      "reveals": [
        {
          "target": "question",
          "after": "screenSettled",
          "delaySeconds": 0,
          "durationSeconds": 0.9
        },
        {
          "target": "date",
          "after": "question",
          "delaySeconds": 2.5,
          "durationSeconds": 0.9
        }
      ]
    },
    { "id": "lilac-opening", "name": "Начало первой главы", "holdSeconds": 0 },
    { "id": "month-two-opening", "name": "Начало второй главы" }
  ],
  "tracks": {
    "pulse": { "src": "/media/month-01/music/GRILLYAZH - Пульс.mp3" },
    "save-me": { "src": "/media/test-data/music/Save me - Patrick Patrikios.mp3" }
  },
  "musicCues": [
    { "screen": "lilac-opening", "track": "pulse" },
    { "screen": "month-two-opening", "track": "save-me" }
  ]
}
```

## Stage 2 · Repeat for each month

1. Gather the month's text, photos, screenshots, clips, and audio. Select the memory that deserves the most time on screen.
2. Choose a visual direction that suits the material. Sketch the entrance, focal scene, and exit on portrait frames. Use Figma for composition, Photoshop for cutouts, and Resolve for clip editing as needed.
3. Keep text, media, and visual settings in the chapter's files. Give each month its own typography, layout, and motion. Reuse a shared effect when another chapter can use the same behavior.
4. Use AI to compare layout ideas or implement one motion change at a time. Try the result on a phone before developing the next effect.
5. Watch the chapter in order, then scroll back and resume from inside it. Review its handoff to the next month.

### Month 01 · First kiss

1. **Loop the pixel-art sprite.** Load [the transparent 256 × 256 sheet](../public/media/month-01/photo/sprite-sheet.png) once. Use a JavaScript `for` loop to map the twelve 64 × 85 frames in reading order. For frame index `i`, use `x = (i % 4) * 64` and `y = Math.floor(i / 4) * 85`, leaving the bottom transparent pixel row outside the animation. Draw onto a transparent 64 × 85 canvas with pixelated scaling. Show the first frame as soon as the sheet is ready. Use `requestAnimationFrame` and elapsed time to advance every `2000 / 12` milliseconds. Clear the canvas before each frame and wrap with `% 12` for a continuous two-second loop. Pause drawing offscreen and show a still frame for reduced motion.
2. **Build the `first-kiss` screen.** Make it the first black screen after the intro and rename the existing chat screen to `after-first-kiss` in the markup and configuration. Match the reference’s text sizes and alignment, with the transparent sprite loop visible immediately in the center. Set an eight-second hold in `story-config.json` before advancing to `after-first-kiss`. Use the existing text reveal effect and configure the sequence in the JSON.
   - One second after arrival, reveal the upper-left «Под эту песню мы впервые поцеловались».
   - Two seconds after the first reveal finishes, reveal the right-aligned «Но эта песня — это мой язык любви». Use an `afterReveal` music cue on that reveal’s target ID to crossfade from «Пульс» to «Нервы — Счастье караоке» once the text finishes revealing. Cue «Пульс» early enough to be playing at that point and use the existing crossfade.
   - Two seconds after the second reveal finishes, reveal the lower-left «Так-то лучше».

## Local testing and deployment

Use Vite on the same Wi-Fi network to test the prototype on a phone. Host the public static site on Vercel Hobby and keep the GitHub repository private. Connect the private personal GitHub repository once the local prototype is ready for remote testing. Use the Vite preset to build with npm run build and publish dist. Use Vercel preview deployments to review changes on a phone before merging to the production branch.

Only include media intended for the public site in the build. Keep raw exports and editing projects in separate working folders.
