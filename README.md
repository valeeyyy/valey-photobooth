# 📸 photobooth

A cozy Christmas photobooth that runs entirely in your browser. Take a strip on your own, pose with someone in another city, or draw one big heart together across nine photos. Then decorate it with frames, filters and stickers, and watch it print out of a little pink machine.

**Live:** https://valey-photobooth.vercel.app

---

## Three booths

| Tab | Who | What happens |
| --- | --- | --- |
| **Classic** | You | Pick 1–4 photos in portrait, landscape or a 2×2 grid. Strike your poses, watch the strip print, then decorate it. |
| **Christmas** | You + one friend, anywhere | Share a link and you appear side by side, live. A song plays for both of you and a photo is taken at the end of every line: 8 poses together. |
| **Heart** | You + your lover | A 3×3 board where every square is half you (pink) and half them (yellow). Pose along a dashed heart line so your hands draw one big heart across all nine squares. |

In the two-person booths you edit the strip **together, live**: when one of you picks a frame, filter or sticker, the other sees it straight away.

## Decorate your strip

The editor works the same in every booth, with four tabs:

- **Layout:** strip, 4:5 portrait or 9:16 story; sharp or rounded corners; an optional date stamp in six fonts.
- **Frame:** 35 hand-picked wallpapers (gingham, teddies, candy cane, cocoa plaid, Snoopy and more) for the frame and for the background behind it.
- **Filter:** 15 looks, from B&W, Portra and Polaroid to Digicam, Light Leak and Warm glow, each with an intensity slider.
- **Stickers:** 38 Christmas stickers plus 35 cute classics. Drag, resize and rotate them; tap anywhere outside to deselect.

Then **Download**, **Share** (on phones) or **Start over**.

## Privacy

**No server ever sees your photos.**

- In Classic, photos stay in your browser's memory and disappear when you close the tab.
- In the two-person booths, photos and video go straight from one browser to the other over WebRTC (peer to peer). The public [PeerJS](https://peerjs.com) broker only introduces the two browsers; nothing is uploaded or stored.
- The camera permission popup is shown once. After you allow it, every booth starts the camera directly.

## Made with

React 18 · Vite · TypeScript · Tailwind CSS · Framer Motion · PeerJS (WebRTC) · Canvas 2D · Web Audio

## Run it locally

You need Node 18 or newer.

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5173.

Browsers only allow the camera on **HTTPS or `localhost`**. To try it on your phone, use an HTTPS tunnel (for example `npx localtunnel --port 5173`) or deploy it; a plain `http://192.168.x.x` address will be refused.

### Build

```bash
npm run build
```

The static site goes to `dist/`. On Vercel or Netlify, use build command `npm run build` and output directory `dist`.

## Layout on every screen

- **Desktop and landscape tablets:** the card or editor panel sits beside the preview.
- **Phones and portrait tablets (including iPad Pro):** everything stacks top to bottom, and the editor panel becomes a bottom sheet.

## Project structure

```
src/
  App.tsx                    tab shell, scene background, header
  hooks/useCamera.ts         camera start/stop and error messages
  components/
    Header.tsx               booth tabs and sound toggle
    Setup.tsx                Classic setup card (photos, layout)
    ClassicBooth.tsx         Classic flow: setup → camera → booth → print → editor
    ClassicLive.tsx          the live camera booth with countdown and flash
    PrinterMachine.tsx       the pink machine the strip prints out of
    live/LiveDuo.tsx         Christmas two-person booth, song-timed shots
    heart/HeartBooth.tsx     Heart 3×3 board and heart line
    editor/Editor.tsx        the editor shared by all three booths
    editor/Controls.tsx      Layout, Frame, Filter and Stickers panels
    editor/useSharedEdit.ts  live editing together between two browsers
  lib/
    compose.ts               draws the final strip (preview = export)
    layout.ts                exact strip and photo sizes
    patterns.ts              frame and background wallpapers
    filters.ts               photo filters
    stickers.ts              sticker list
    room.ts                  PeerJS rooms and messages
    track.ts                 the Christmas song timing
    cameraConsent.ts         remembers that the camera was allowed
public/assets/               backgrounds, papers, stickers, icons, printer art
design/                      original scene art and the prompts used to make it
```

## How it works

- **The preview is the export.** The on-screen preview and the downloaded image use the same `renderCanvas` function, so what you see is exactly what you save.
- **Exact sizes.** The strip keeps its own size; 4:5 is 1080 × 1350 and 9:16 is 1080 × 1920.
- **Filters edit the pixels directly** instead of using `ctx.filter`, so they also work in Safari.
- **Frames load fast.** A picked frame appears at once from its small swatch image, then swaps to the sharp version as soon as it has downloaded.
- **Stickers keep their place** when you switch between strip, 4:5 and 9:16.

## Accessibility

- Every control is a real button with a label; popups trap focus and close with Esc; editor tabs work with the arrow keys.
- Stickers work from the keyboard: arrows move (Shift moves farther), + / − resize, [ and ] rotate, Delete removes, Esc deselects.
- With reduced motion turned on, the print animation becomes a simple fade.

## The Christmas song

The Christmas booth plays `public/audio/xmas-song.mp3`, starting at the timestamp set in `src/lib/track.ts`. The end of each of the 8 lines was timed from a word-by-word transcription (faster-whisper), so every photo lands right after its line is sung.

To use a different song, replace the file with one you have the right to use, then update `offset` (where the first line starts) and the second each line ends in `src/lib/track.ts`. If the song can't load, the booth falls back to a soft 8-bit Jingle Bells (public domain), synthesized in `src/lib/song.ts`.

## Good to know

- The two-person booths need an internet connection, and both browsers must be able to connect directly. Some strict school or office networks block this.
- Classic saves the true (unmirrored) photo; the two-person booths save the mirrored view so you match how you posed next to each other.
- Photos are capped at 1200 px on the longest side.
