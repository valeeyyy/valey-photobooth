# photobooth

A minimal, soft-toned photobooth that runs entirely in the browser. Pick how many cuts you want and the orientation, take your photos, watch the strip drop and develop on a hanging rod, then style it with frames, filters, backgrounds, a date stamp and stickers. Download it as a transparent strip, a 4:5 portrait or a 9:16 story.

**Your photos never leave your device.** There is no backend. Photos live in memory only and are never uploaded.

## Stack

React 18, Vite, TypeScript, Tailwind CSS, Framer Motion, lucide-react icons and the Canvas 2D API.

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

## Flow

1. **Start.**
2. **Setup:** choose 1–4 cuts and Portrait or Landscape. With 4 cuts you can also pick a 2×2 Grid. A mini preview updates live.
3. **Camera:** a small "Allow camera access?" card appears. The browser prompt (`getUserMedia`) runs only after you press Allow. If access fails, the card shows a short error and a "Try again" button.
4. **Booth:** a 3-second countdown and flash for each photo. Each photo is shown briefly with Retake and Next buttons. The number of shots follows the cut count, and the photo shape follows the orientation: 4:3 in portrait, 3:4 in landscape, square in grid.
5. **Print:** a thin rod appears, then the strip unrolls in about 3 s and settles with a small bounce. Each photo develops from pale cream, the strip sways, and a soft shadow fades in. Then Retake and Edit buttons appear.
6. **Editor:** the preview sits on the left on desktop, with a side panel on the right. On phones the panel is a bottom sheet. Tabs: Layout · Frame · Filter · Background · Stickers.

## Project structure

```
src/
  App.tsx                   screen flow: landing → setup → camera card → booth → print → editor
  hooks/useCamera.ts        getUserMedia lifecycle, error mapping, stops all tracks
  components/
    ui.tsx                  Modal (shared popup style), Toast, MiniStrip diagram
    Header.tsx              back-to-start and sound toggle icons
    Landing.tsx             Start
    Setup.tsx               cuts, orientation, live mini preview, Continue
    PermissionGate.tsx      "Allow camera access?" card with an error / Try again state
    Booth.tsx               mirrored live view, countdown, flash, capture, review/retake
    Printing.tsx            rod, drop/unroll, develop, sway, Retake / Edit
    editor/
      Editor.tsx            editor state, filter cache, export
      PreviewCanvas.tsx     high-DPI preview, sticker drag/scale/rotate/delete
      Controls.tsx          Layout, Frame, Filter, Background, Stickers panels
  lib/
    layout.ts               computeLayout(): strip size + photo slots for every cuts × orientation
    compose.ts              renderStrip() / renderCanvas(), used by BOTH preview and export
    patterns.ts             46 frame papers in 4 categories (procedural, seamless)
    filters.ts              15 pixel-level filters
    stickers.ts             10 SVG stickers
    capture.ts              frame grab → center crop to the slot aspect → JPEG
    export.ts               exact-resolution PNG, download, Web Share
    sound.ts                synthesized tick / shutter / chime (Web Audio)
    util.ts                 seeded PRNG, helpers, date formatting
```

## Strip layout

Measurements are in strip pixels (`src/lib/layout.ts`). Side padding is 44, the gap between photos is 27 and the bottom margin is 132, which holds the date stamp.

| Layout | Photo | Strip size |
| --- | --- | --- |
| Portrait, n cuts | 512 × 384 (4:3) | 600 × (44 + n·384 + (n−1)·27 + 132): 560, 971, 1382 or 1793 tall |
| Landscape, n cuts | 390 × 520 (3:4) | (88 + n·390 + (n−1)·27) × 696: 478, 895, 1312 or 1729 wide |
| Grid (4 cuts) | 400 × 400 | 915 × 1003 |

- **Corners:** photos can be sharp or slightly rounded.
- **Date stamp:** optional and editable, defaulting to today as `dd.mm.yyyy`. Fonts: serif, mono, typewriter or script. Each frame sets its own stamp color. On busy patterns the stamp sits on a small white label.

## Frames

- **Solid:** white, cream, black, blush, baby blue, butter, sage, lavender, mocha, cherry.
- **Patterns:** small and big dots; pink, red and blue gingham; thin, candy and pastel stripes; pastel and black/white checkerboard; hearts; cherries; tiny stars; ditsy floral; bows; leopard; cow; plaid; wavy; grid paper; lace.
- **Aesthetic:** coquette, Y2K chrome, film negative, polaroid, kraft, newspaper, pastel gradient, sky, strawberry, cute icons.
- **Seasonal:** Christmas check, snowflakes, candy cane, winter, Valentine.

Backgrounds use the same set, or an uploaded image.

## How it works

- **Preview matches export.** The preview canvas and the offscreen export canvas both call `renderCanvas(format, options)`. The preview only adds a `devicePixelRatio` transform, and canvas shadows are scaled to match.
- **Exact output sizes.** Strip is the strip size from the table above, as a PNG with transparent corners. 4:5 is 1080 × 1350. 9:16 is 1080 × 1920. The export reflects cuts, orientation, padding, frame, corners, filter, date stamp and stickers.
- **Filters** edit pixels directly instead of using `ctx.filter`, which Safari ignores. Grain uses a seeded PRNG. Intensity blends the result with the original.
- **Stickers** are stored in strip coordinates, so they stay in place when you switch canvas formats.

## Accessibility

- Every control is a real button or input with a label. Popups trap focus and close with Esc. Editor tabs support the arrow keys.
- Stickers work from the keyboard. Focus the preview, then:
  - arrow keys move the sticker (Shift moves farther)
  - + / − resize it
  - [ and ] rotate it
  - Delete removes it, Esc deselects it
- With `prefers-reduced-motion`, the print animation becomes a simple fade and there is no sway.

## Notes

- **Saved photos are not mirrored.** The live view is mirrored like a selfie camera, but saved photos are the true image.
- **Review lasts 2.5 s** before moving on automatically. Change `REVIEW_MS` in `Booth.tsx` to adjust it.
- **The camera card appears once per visit.** After you allow the camera, later sessions start it directly.
- **Captures are capped at 1200 px** on the longest side.
- **Fonts** come from Google Fonts: Cormorant Garamond, Inter, DM Mono, Pinyon Script, Special Elite and VT323. Patterns, stickers and sounds are all generated in code.
- **The Share button** only appears where the browser can share files, which is most phones.
