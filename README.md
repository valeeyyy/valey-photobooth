# photobooth

A cute pixel-art photobooth that runs entirely in the browser. Walk up to the pink booth on an illustrated pink street, pick how many cuts you want and the orientation, take your photos, watch the strip drop from a heart rod, then decorate it with frames, filters, backgrounds, a date stamp and pixel stickers. Download it as a transparent strip, a 4:5 portrait or a 9:16 story.

The site has three booths, one per tab:

- **Classic:** the solo photobooth described below.
- **Xmas duo:** a live Christmas booth for two people in different places. Share a link, see each other side by side, and take 4 poses together to an 8-bit Jingle Bells. Then edit the strip and watch it print out of the machine.
- **Heart:** a 3×3 friend booth. Each square is split: you are pink (left), your friend is yellow (right). Pose along a dashed heart line so your hands draw one big heart across the nine squares. Then edit and print it.

**No server stores your photos.** In the Classic booth photos stay in memory on your device. The two-person booths send photos and video directly between the two browsers (WebRTC, peer to peer). The public [PeerJS](https://peerjs.com) broker only introduces the two browsers, and nothing is uploaded or kept.

## Stack

React 18, Vite, TypeScript, Tailwind CSS, Framer Motion, PeerJS (WebRTC) and the Canvas 2D API. Sounds and the song use the Web Audio API.

## Getting started

Requires Node 18 or newer.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:5173. Browsers only allow camera access on **HTTPS or `localhost`**. To try it on your phone over your local network, use an HTTPS tunnel (for example `npx localtunnel --port 5173`) or deploy it, because a plain `http://192.168.x.x` address will be refused.

### Build

```bash
npm run build
```

```bash
npm run preview
```

The static site is written to `dist/`.

## Deploy

On Vercel or Netlify, use build command `npm run build` and output directory `dist`. Both serve over HTTPS, so the camera works without extra setup.

## Pixel-art design

All UI art comes from the pixel-art assets in `public/assets/`:

- **Backgrounds:** each booth has its own illustrated scene: a pink street (Classic), a gingerbread Christmas wonderland (Xmas duo) and a rose garden at sunset (Heart). Each has a wide 16:9 version for desktop and a tall 9:16 version for phones; the page picks one by screen shape and crossfades when you switch tabs. A light pink veil sits over busy screens. The three scenes and the gingham-hearts tile are also frame and background options in the editor. The originals are in `design/flow/` and the prompts used to make them are in `design/flow-prompts.md`.
- **Booth machine:** idle, flash and printing states.
- **UI parts:** buttons (pink, cream, berry, blush, ivory, rose) and panels. They're drawn as 9-slices (`*-9.png`), so they can be any size without stretching the bow.
- **Pixel icons:** used for every control.
- **Countdown and flash:** sprite numbers for the 3‑2‑1 countdown, plus a flash burst.
- **Rod and stickers:** the heart rod the strip hangs from, and 35 stickers.

The fonts are Fredoka for headings, buttons and chips, and Nunito for body text: rounded and easy to read. Pixelify Sans is only kept as a date stamp option.

### How the images were made HD

The original images were AI-style pixel art saved as JPEG. Each pixel was drawn at a non-integer size (about 5.7–9.4 screen pixels), with JPEG blur and a fake gray checkerboard instead of real transparency. Each one was processed like this, without redrawing anything:

1. Find its true pixel grid by frequency analysis of the edges.
2. Rebuild it at native size, taking one median color per art pixel.
3. Remove the checkerboard or flat background with a flood fill that stops at the dark outlines, and clean the light halo.
4. Slice sprite sheets into separate files.
5. Scale up 8× with nearest-neighbor, so every pixel stays perfectly sharp. The gingham tile is 4× and stays seamless.

The flash frames have soft glow, so their light was separated from the checkerboard instead.

The renamed originals are kept in `design/originals/`.

### Sounds

Sounds are small 8-bit blips made with Web Audio, with no audio files. They play at a low volume behind a soft low-pass filter. The sound icon in the top right mutes everything.

- **Buttons:** a soft pop for every button, and a two-note blip for picking an option.
- **Booth:** a rising 3‑2‑1 tick, then a "pi-chu" shutter.
- **Printing:** a printer purr, a swoosh as the strip drops, and a ding-ding when it lands.
- **Stickers:** a bubbly pop when added, and a boop when removed.
- **Other:** a sparkle jingle on Start and after saving, a bloop when a popup opens, and two soft notes for errors.

## Flow

1. **Start:** the booth flashes and sparkles.
2. **Setup:** choose 1–4 cuts and Portrait or Landscape. With 4 cuts you can also pick a 2×2 Grid. A mini preview updates live.
3. **Camera:** a small "Allow camera access?" card appears. The browser prompt (`getUserMedia`) runs only after you press Allow. If access fails, the card shows a short error and a "Try again" button.
4. **Booth:** a 3-second countdown and flash for each photo. Each photo is shown briefly with Retake and Next buttons. The number of shots follows the cut count, and the photo shape follows the orientation: 4:3 in portrait, 3:4 in landscape, square in grid.
5. **Print:** the pixel booth prints for a moment, then the heart rod slides in and the strip unrolls in about 3 s with a small bounce. Each photo develops from pale pink, and the strip sways. Then Retake and Edit buttons appear.
6. **Editor:** the preview sits on the left on desktop, with a side panel on the right. On phones the panel is a bottom sheet. Tabs: Layout · Frame · Filter · Background · Stickers.

### Xmas duo (live)

1. **Start the booth:** your camera turns on and you get a share link (`?tab=live&room=…`). Keep the page open.
2. **Your other half opens the link** and presses Join. You both show up live: the host on the left, the guest on the right, both mirrored like a selfie.
3. **Start:** either person can press it once both are on the stage. A 3-2-1 countdown runs on both screens, then Jingle Bells plays for both and a photo is taken at the end of each line (4 poses, in color). Each side captures its own camera and sends the photo to the other. If one doesn't arrive, the frame seen over the live video is used instead.
4. **Editor:** the same editor as Classic, with a Christmas frame and snow background picked by default. **Print** sends the strip out of the booth: it is pushed out of the slot in little printer steps and develops from pale to full color, then falls out and jumps into your hands with Download, Share and Again together.

The song is "Jingle Bells" (James Lord Pierpont, 1857, public domain), played as a soft 8-bit tune synthesized in `lib/song.ts`. There is no audio file.

### Heart (3×3 friend booth)

1. **Make a heart:** opens a room and a share link (`?tab=heart&room=…`). The board shows nine squares, each split pink | yellow, with a dashed heart drawn across all of them.
2. **Take my 9 photos:** one square at a time, with a countdown, Retake and Next. Your half is live and the other half shows your friend's photo for that square (or their color). The heart line for that square sits on top so you can pose along it. Tap any square on the board to redo it.
3. **Your friend** opens the link, joins and does the same for their halves. Photos are sent to each other as they are taken (both can shoot at the same time). The host page must stay open until the friend has finished.
4. **Edit our photo:** when all 18 halves are in, pick whether the heart line is printed on the photo, then edit and print the 3×3 grid like the other booths.

## Project structure

```
src/
  App.tsx                   tab shell: per-booth scene background, header with the booth tabs, active booth
  hooks/useCamera.ts        getUserMedia lifecycle, error mapping, stops all tracks
  components/
    ui.tsx                  Modal (pixel panel popup), Toast, MiniStrip diagram, PxIcon
    Header.tsx              back-to-start, booth tabs (Classic / Xmas duo / Heart), sound toggle
    tabs.ts                 tab ids and the props each booth gets
    ClassicBooth.tsx        classic flow: landing → setup → camera card → booth → print → editor
    live/LiveDuo.tsx        live two-person Christmas booth: room, stage, song-timed shots
    live/xmas.tsx           pixel Christmas sprites (tree, gift, candy cane, snowflake) + pixel snowfall
    heart/HeartBooth.tsx    3×3 heart friend booth: board, heart line, per-square capture
    PrintOut.tsx            the strip printing out of the booth machine's slot
    shared.tsx              live video, countdown sprite, flash, status dot
    Landing.tsx             pixel booth + Start
    Setup.tsx               cuts, orientation, live mini preview, Continue
    PermissionGate.tsx      "Allow camera access?" card with an error / Try again state
    Booth.tsx               mirrored live view, countdown, flash, capture, review/retake
    Printing.tsx            booth prints, heart rod, drop/unroll, develop, sway, Retake / Edit
    editor/
      Editor.tsx            editor state, filter cache, export
      PreviewCanvas.tsx     high-DPI preview, sticker drag/scale/rotate/delete
      Controls.tsx          Layout, Frame, Filter, Background, Stickers panels
  lib/
    assets.ts               asset paths, icon names, image preloading
    layout.ts               computeLayout(): strip size + photo slots for every cuts × orientation, plus the 3×3 grid
    compose.ts              renderStrip() / renderCanvas(), used by BOTH preview and export
    patterns.ts             48 frame papers in 5 categories (2 pixel-art images + procedural, seamless)
    filters.ts              15 pixel-level filters
    stickers.ts             35 pixel-art stickers
    capture.ts              frame grab → center crop to the slot aspect → JPEG; composePair() joins two halves
    room.ts                 useRoom(): two-person PeerJS room (share link, data, live video)
    song.ts                 8-bit Jingle Bells + the shot times
    export.ts               exact-resolution PNG, download, Web Share
    sound.ts                cute, quiet 8-bit sound effects + global button sounds (Web Audio)
    util.ts                 seeded PRNG, helpers, date formatting
  index.css                 pixel UI: .pxbtn, .pxchip, .pxpanel, .pxmodal, .pxtile, .pxrange (9-slice border-image)

public/assets/
  backgrounds/              default / christmas / valentine scenes (-wide.jpg 16:9, -tall.jpg 9:16), gingham-hearts.png
  booth/                    booth-idle, booth-flash, booth-print, booth-machine
  countdown/                countdown-3, countdown-2, countdown-1
  decor/                    camera, heart-rod
  effects/                  flash-spark, flash-burst, flash-burst-big
  icons/                    19 icons (camera, retake, download, share, heart, sparkle, close, check, arrows, sound, image, magic-wand, sticker, grid, portrait, landscape, settings)
  stickers/                 35 stickers (bow, bunny, cat, cherries, cupcake, heart-wings, love-letter, potion, ticket, …)
  ui/                       button-*, button-*-9, button-*-bow, chip-*-9, panel, panel-9, panel-bow, label-plate, plate-9, plate-bow

design/originals/           the original pixel images, renamed (booth-machine, icons, …)
design/flow/                the illustrated scene originals (bg-*-wide.jpg, bg-*-tall.jpg)
```

## Strip layout

Measurements are in strip pixels (`src/lib/layout.ts`). Side padding is 44, the gap between photos is 27 and the bottom margin is 132, which holds the date stamp.

| Layout | Photo | Strip size |
| --- | --- | --- |
| Portrait, n cuts | 512 × 384 (4:3) | 600 × (44 + n·384 + (n−1)·27 + 132): 560, 971, 1382 or 1793 tall |
| Landscape, n cuts | 390 × 520 (3:4) | (88 + n·390 + (n−1)·27) × 696: 478, 895, 1312 or 1729 wide |
| Grid (4 cuts) | 400 × 400 | 915 × 1003 |

- **Corners:** photos can be sharp or slightly rounded.
- **Date stamp:** optional and editable, defaulting to today as `dd.mm.yyyy`. Fonts: pixel (default), serif, mono, typewriter or script. Each frame sets its own stamp color. On busy patterns the stamp sits on a small white label.

## Frames

- **Scenes:** pink street, Christmas, rose garden.
- **Pixel:** pixel gingham hearts.
- **Solid:** white, cream, black, blush, baby blue, butter, sage, lavender, mocha, cherry.
- **Patterns:** small and big dots; pink, red and blue gingham; thin, candy and pastel stripes; pastel and black/white checkerboard; hearts; cherries; tiny stars; ditsy floral; bows; leopard; cow; plaid; wavy; grid paper; lace.
- **Aesthetic:** coquette, Y2K chrome, film negative, polaroid, kraft, newspaper, pastel gradient, sky, strawberry, cute icons.
- **Seasonal:** Christmas check, snowflakes, candy cane, winter, Valentine.

Backgrounds use the same set, or an uploaded image.

## How it works

- **Preview matches export.** The preview canvas and the offscreen export canvas both call `renderCanvas(format, options)`. The preview only adds a `devicePixelRatio` transform, and canvas shadows are scaled to match.
- **Exact output sizes.** Strip is the strip size from the table above, as a PNG with transparent corners. 4:5 is 1080 × 1350. 9:16 is 1080 × 1920. The export reflects cuts, orientation, padding, frame, corners, filter, date stamp and stickers.
- **Filters** edit pixels directly instead of using `ctx.filter`, which Safari ignores. Grain uses a seeded PRNG. Intensity blends the result with the original.
- **Stickers** are stored in strip coordinates with their own aspect ratio, so they stay in place when you switch canvas formats. Pixel art is drawn without smoothing when enlarged, so it stays crisp in the export.

## Accessibility

- Every control is a real button or input with a label. Popups trap focus and close with Esc. Editor tabs support the arrow keys.
- Stickers work from the keyboard. Focus the preview, then:
  - arrow keys move the sticker (Shift moves farther)
  - + / − resize it
  - [ and ] rotate it
  - Delete removes it, Esc deselects it
- With `prefers-reduced-motion`, the print animation becomes a simple fade and there is no sway.

## Notes

- **Saved photos are not mirrored in Classic.** The live view is mirrored like a selfie camera, but saved photos are the true image. The two-person booths save the mirrored view, so the photo matches how you posed next to each other.
- **Two-person booths need an internet connection** to reach the PeerJS broker, and both browsers must be able to connect directly (STUN only, no TURN relay). Some strict networks block this.
- **Review lasts 2.5 s** before moving on automatically. Change `REVIEW_MS` in `Booth.tsx` to adjust it.
- **The camera card appears once per visit.** After you allow the camera, later sessions start it directly.
- **Captures are capped at 1200 px** on the longest side.
- **Fonts** come from Google Fonts: Fredoka and Nunito for the UI, plus Pixelify Sans, Cormorant Garamond, DM Mono, Pinyon Script, Special Elite and VT323 for date stamps and the digicam filter.
- **The Share button** only appears where the browser can share files, which is most phones.

## Your own song for the Xmas duo

The Xmas duo booth plays the built-in 8-bit Jingle Bells unless you add your own song:

1. Put the audio file at `public/audio/xmas-song.mp3` (only music you have the right to use).
2. In `src/lib/track.ts`, fill in `CUSTOM_SONG`: `offset` is where the first line starts in the file, and each of the 8 lines gets its lyric `text` and the second it `end`s. One photo is taken at the end of every line.
