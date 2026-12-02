# VVS Room Scanner

Scan a room with your phone, get a 3D model (Gaussian splat) back from a server, then place plumbing (VVS) components in it.

This repo is the **app** (mobile shell + 3D viewer). The capture-processing server lives in its own repo.

## Planned architecture

```
 phone app (iOS + Android)        server                         phone app
 ┌──────────────┐  video/frames  ┌───────────────────────┐ .spz ┌─────────────────────────┐
 │ capture      │ ─────────────▶ │ upload → job queue →  │ ───▶ │ 3D viewer (three.js)    │
 │              │                │ splat training        │ .ply │ look around, place parts│
 └──────────────┘                └───────────────────────┘      └─────────────────────────┘
```

- **Server (separate repo):** receives video/frames, queues jobs, trains the splat.
- **Server output:** a compressed Gaussian splat as `.spz` (about 5–20 MB per room), with a raw `.ply` as fallback.
- **Viewer:** three.js with [Spark](https://sparkjs.dev), which loads `.spz`. It's a web module, so the same code runs in the browser and inside the mobile app through a WebView. Apple's built-in splat support can't read `.spz`, so this avoids needing a separate native renderer on iOS.
- **Mobile shell:** not decided yet. It's either Flutter (FVM) with `webview_flutter`, or React Native/Expo with `react-native-webview`. Both can host the viewer unchanged.

## Status: viewer prototype (`viewer/`)

- A placeholder box room (floor, four walls, ceiling) is shown until a splat is loaded.
- Look around: drag to orbit, pinch or scroll to zoom.
- Load a splat (`.spz`, `.ply` or `.splat`): **Öppna fil**, **Exempelrum**, or `?splat=<url>` in the address.
- **Justera rum:** sliders to line the splat up with the box room (flip, turn, scale, move) and to set the room's size. Saved per file in the browser. Needed until the server sends the room's planes.
- Tap a wall, floor or ceiling to select it. **2D** gives a flat, straight-on view of that surface where one finger pans. **3D** takes you back.
- **Komponenter** opens a searchable list of VVS parts. For now they're drawn as simple shapes (spheres, cylinders, boxes). Pick one, then tap a surface to place it.
- Placed parts: drag to move them along their surface. **Rotera** turns a part 45°, **Ta bort** deletes it.

```sh
cd viewer
npm install
npm run sample  # one-time: downloads a sample room splat (~85 MB, git-ignored)
npm run dev     # also served on your LAN, so you can open it on a phone
```

The sample room is the "room" scene from the [Mip-NeRF 360](https://jonbarron.info/mipnerf360/) dataset (Barron et al.), in `.splat` format, downloaded from [Hugging Face](https://huggingface.co/cakewalk/splat-data). Its alignment with the box room is preset (measured: flipped, scale 0.56, about 3.4 × 2.6 × 5 m). It's for testing only. To try `.spz`, convert it with PlayCanvas [splat-transform](https://developer.playcanvas.com/user-manual/gaussian-splatting/formats/spz/) (`splat-transform room.splat room.spz`).

### Testing without a phone

`npm run sim` (with `npm run dev` running) opens the viewer in an emulated iPhone 14 in your installed Chrome. It taps through a basic flow and saves screenshots to `viewer/phone-sim-shots/`. You can also use Chrome DevTools' device toolbar (F12 → Ctrl+Shift+M) to try it by hand with touch emulation.

## Next steps

1. Agree the server API (separate repo): upload, job status, and the result: `.spz` plus the room's planes, because splats can't be clicked on directly.
2. Mobile shell: camera capture and upload, with the viewer embedded.
3. Catalog from supplier data (scraped) instead of the hand-written list in `viewer/src/catalog.ts`.
4. Snapping: pipe ends to fittings, and a grid in 2D mode.
