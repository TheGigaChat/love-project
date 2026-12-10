# Troubleshooting

## iPhone Safari shows the next screen under its bottom toolbar

**Symptoms.** While autoplay is holding on a screen, the next screen's color or content peeks through Safari's translucent bottom toolbar. The black-to-plum boundary from `first-kiss` to `first-hearts` makes this easy to spot. A separate symptom is autoplay jumping backward or lurching as the toolbar changes height.

**What worked on iPhone.** Keep the content area at `100svh` and add **150 CSS pixels of real space** below it in the current screen's background color. The value is defined once as `--story-bottom-space` in [story.css](../source/story.css). The space is part of the scrollable page. It gives the toolbar more of the current background to show and puts the next screen farther down. The author verified that 150 px hid the next screen under the toolbar and that Ink Bleed remained visible during the handoff.

[The viewport code](../source/story-viewport.js) centers the content area, excluding the extra background space, and measures each stop from its actual position in the document. Changing the CSS value updates the distance between stops automatically. [Playback](../source/playback.js) still uses a 1.5-second trip, so a longer distance means faster travel over the same duration. [Ink Bleed](../source/ink-bleed.js) draws at the page boundary beyond the added space.

**Why autoplay jumped.** Safari's controls can expand or collapse during scrolling, which changes the visible viewport even while the phone stays in portrait. The old loop recalculated the destination on every animation frame, so a change in viewport height could move the target backward. A simulated 60 px change reproduced backward scroll commands of up to 30 px before the Ink Bleed transition. [WebKit’s explanation of viewport sizes](https://webkit.org/blog/12445/new-webkit-features-in-safari-15-4/)

The player now measures and locks one destination when each trip begins. The hold starts on arrival. If the viewport changed and has been stable for 120 ms, the current screen can recenter once during its hold without restarting the timer. The next destination is measured when that hold is over. The hold durations are still configured in [story-config.json](../public/story-config.json).

**Earlier attempts.** Extending the screen to `100lvh` left the content looking off-center on the phone and still showed a sliver of the next page. A painted 50 px strip gave too little coverage. The 150 px layout space is the version that passed the iPhone review.

### Verify a change

1. Open the Wi-Fi preview in Safari on an iPhone with the toolbar visible and start autoplay.
2. During the `first-kiss` hold, check that the plum of `first-hearts` stays out of the bottom toolbar.
3. Watch the trip into `first-hearts`. Ink Bleed should be visible, the scroll should move smoothly, and the next screen should settle centered. Repeat after manually expanding or collapsing Safari's toolbar.
4. Run the [viewport regression test](../tests/edge-cases/autoplay-viewport.spec.js) to check for mid-trip reversals, a single post-arrival correction, and a fresh destination after the hold.

```sh
npm test -- tests/edge-cases/autoplay-viewport.spec.js
```
