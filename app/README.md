# VVS Room Scanner: mobile app (Flutter)

Records a room video that meets the [scan server's requirements](../docs/scan-video-requirements.md), uploads it, follows the processing job, and downloads the finished `.spz` splat.

## Setup

The Flutter version is pinned with [FVM](https://fvm.app) in `.fvmrc` (3.50.1).

```sh
cd app
fvm install          # once
fvm flutter pub get
fvm flutter test
fvm flutter run      # needs a connected phone, an emulator, or a simulator
```

To run on Android you need Android Studio (Android SDK). iOS needs a Mac with Xcode.

## Using it

1. Start the scan server on your PC. In the app, open ⚙ **Server** and enter `http://<PC-IP>:8000`. The phone must be on the same Wi-Fi.
2. **Skanna rum** records with the required settings: main camera, 1080p30, no audio, stabilization off, exposure/focus locked after 1 s, stops at 100 s. You can also import an existing video (🎞).
3. The scan list follows each job (queued → running with stage and progress → done) and downloads the result to the app's documents folder. Jobs are saved, so you can close the app and come back.

## Code

- `lib/src/scan_spec.dart`: limits from the spec (duration, bitrate, size, formats)
- `lib/src/record_screen.dart`: camera recording with guidance
- `lib/src/scan_api.dart`: server client (upload with progress, polling, download)
- `lib/src/scan_store.dart`: saved scans and server settings
- `lib/src/scans_screen.dart`: scan list, upload and polling

Plain HTTP is allowed on the local network for now: `usesCleartextTraffic` on Android, `NSAllowsLocalNetworking` on iOS. Tighten this when the server moves to HTTPS.
