# valey-photobooth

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

## Good to know

- The two-person booths need an internet connection, and both browsers must be able to connect directly. Some strict school or office networks block this.
- Classic saves the true (unmirrored) photo; the two-person booths save the mirrored view so you match how you posed next to each other.
- Photos are capped at 1200 px on the longest side.
