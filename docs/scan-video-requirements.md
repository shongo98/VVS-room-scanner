# Room scan: video requirements for upload to the scan server

The scan server lives in its own repo. This is the contract the app follows. Where the app implements a point, the code is named in *italics*.

## Recording settings

- **Resolution:** 1920×1080 (1080p). Don't send 4K: the server downscales to 1600 px, so 4K only makes the upload bigger. *`ResolutionPreset.veryHigh`*
- **Frame rate:** 30 fps. The server only uses about 3 frames per second, so 60 fps adds nothing. *`recordFps`*
- **Lens:** the main 1× camera only. Don't use the ultrawide or telephoto lens, and don't zoom or switch lenses during recording. The server assumes a single camera with fixed focal length. *`_pickMainCamera`: back camera with lens type "wide"*
- **Stabilization:** turn off video stabilization (EIS / "cinematic" / "action mode") if the platform allows. Stabilization crops and warps each frame differently, which hurts camera pose estimation. *`setVideoStabilizationMode(off)`*
- **Exposure and focus:** lock them after the first second (AE/AF lock) if possible. Changing brightness and focus between frames hurts reconstruction quality. *Locked 1 s into recording*
- **Orientation:** portrait or landscape both work, but keep it the same for the whole recording. *`lockCaptureOrientation()`*
- **Duration:** 30–90 seconds. Cap it at 100 seconds, because the server uses at most 300 frames (100 s × 3 fps). *Stops automatically at 100 s*
- **HDR / Dolby Vision:** turn it off if possible, and record standard SDR video. *Not controllable from the Flutter camera plugin; it records SDR by default on the devices we know of*

## Encoding before upload

- **Container:** .mp4 or .mov (.m4v, .webm and .mkv are also accepted).
- **Codec:** H.264 preferred; HEVC/H.265 is fine too.
- **Bitrate:** about 8 Mbit/s, which is about 60 MB per minute. *The app uses 7 Mbit/s, so a full 100 s recording (~88 MB) stays under the limit without re-encoding*
- **Audio:** strip the audio track; it isn't used. *Recorded without audio (`enableAudio: false`)*
- **Size limit:** the file must be under 100 MB, which is the upload limit once the server is behind Cloudflare. Check the size before uploading. If it's too big, re-encode at a lower bitrate rather than at a lower resolution. *Checked before upload (`uploadProblems`)*
- Send the video only. Don't extract frames on the phone; the server picks the sharpest frames itself.

## Guidance to show the user while recording

- Walk slowly along the walls of the room with the camera facing into the room. Turn slowly.
- Cover the whole room, including corners, and end roughly where you started.
- Avoid pointing at blank walls or windows only, and avoid fast movement (motion blur).
- Keep the room well lit.

## API

- `POST {server}/jobs` with multipart form field `video`. The response is `202` with `{"id": "...", "state": "queued", ...}`.
- Poll `GET {server}/jobs/{id}` every 5–10 seconds. `state` is `queued` → `running` → `done` or `failed`. While running, `stage` (`extracting_frames`, `estimating_poses`, `training`, `exporting`) and `progress` (0–1) can drive a progress bar. If the job fails, `error` holds a message.
- When `state == "done"`: `GET {server}/jobs/{id}/result` returns the scene as a `.spz` Gaussian splat. Coordinates are RUB (y up), as the SPZ format defines.
- A job takes about 15–40 minutes, so the app should let the user leave and come back.
- For now `{server}` is `http://<PC-IP>:8000` on the local network. Later it becomes an HTTPS address on a Cloudflare domain and requires an API key header (to be specified). *The app sends `X-API-Key` as a placeholder until the header name is decided*
