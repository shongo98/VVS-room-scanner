# VVS Room Scanner

Scan a room with your phone, get a 3D model (Gaussian splat) back from a server, then place plumbing (VVS) components in it.

## Planned architecture

```
 phone app (iOS + Android)        server                         phone app
 ┌──────────────┐  video/frames  ┌───────────────────────┐ .spz ┌─────────────────────────┐
 │ capture      │ ─────────────▶ │ upload → job queue →  │ ───▶ │ 3D viewer (three.js)    │
 │              │                │ splat training        │ .ply │ look around, place parts│
 └──────────────┘                └───────────────────────┘      └─────────────────────────┘
```

- **Server output:** a compressed Gaussian splat as `.spz` (about 5–20 MB per room), with a raw `.ply` as fallback.
- **Viewer:** three.js with [Spark](https://sparkjs.dev), which loads `.spz`. It's a web module, so the same code runs in the browser and inside the mobile app through a WebView. Apple's built-in splat support can't read `.spz`, so this avoids needing a separate native renderer on iOS.
- **Mobile shell:** not decided yet. It's either Flutter (FVM) with `webview_flutter`, or React Native/Expo with `react-native-webview`. Both can host the viewer unchanged.

## Status: viewer prototype (`viewer/`)

- A placeholder box room (floor, four walls, ceiling) is shown until a splat is loaded.
- Look around: drag to orbit, pinch or scroll to zoom.
- Load a splat: use **Öppna .spz**, or add `?splat=<url>` to the address.
- Tap a wall, floor or ceiling to select it. **2D** gives a flat, straight-on view of that surface where one finger pans. **3D** takes you back.
- **Komponenter** opens a searchable list of VVS parts. For now they're drawn as simple shapes (spheres, cylinders, boxes). Pick one, then tap a surface to place it.
- Placed parts: drag to move them along their surface. **Rotera** turns a part 45°, **Ta bort** deletes it.

```sh
cd viewer
npm install
npm run dev     # also served on your LAN, so you can open it on a phone
```

## Next steps

1. Server: upload endpoint, job queue, and a splat pipeline that outputs `.spz`. It should also send the room's planes, because splats can't be clicked on directly.
2. Mobile shell: camera capture and upload, with the viewer embedded.
3. Catalog from supplier data (scraped) instead of the hand-written list in `viewer/src/catalog.ts`.
4. Snapping: pipe ends to fittings, and a grid in 2D mode.
