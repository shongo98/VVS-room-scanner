// Requirements from the scan server for uploaded room videos.
// See docs/scan-video-requirements.md for the full spec.

/// Hard cap: the server uses at most 300 frames (100 s × 3 fps).
const maxRecording = Duration(seconds: 100);

/// Recommended range shown to the user while recording.
const recommendedMin = Duration(seconds: 30);
const recommendedMax = Duration(seconds: 90);

const recordFps = 30;

/// The spec asks for about 8 Mbit/s. We use 7 so that a full 100 s
/// recording (~88 MB) stays under the upload limit without re-encoding.
const recordBitrate = 7000000;

/// Upload limit once the server is behind Cloudflare.
const maxUploadBytes = 100 * 1000 * 1000;

const acceptedExtensions = {'.mp4', '.mov', '.m4v', '.webm', '.mkv'};

/// How often to ask the server about a running job (spec: every 5–10 s).
const pollInterval = Duration(seconds: 7);

/// Problems that stop a video from being uploaded. Empty means OK.
List<String> uploadProblems({required String path, required int sizeBytes}) {
  final problems = <String>[];
  final dot = path.lastIndexOf('.');
  final ext = dot < 0 ? '' : path.substring(dot).toLowerCase();
  if (!acceptedExtensions.contains(ext)) {
    problems.add('Filformatet $ext stöds inte (använd .mp4 eller .mov).');
  }
  if (sizeBytes >= maxUploadBytes) {
    final mb = (sizeBytes / 1e6).toStringAsFixed(0);
    problems.add('Filen är $mb MB, gränsen är 100 MB. Spela in en kortare video.');
  }
  return problems;
}
