import 'dart:async';

import 'package:camera/camera.dart';
import 'package:material_ui/material_ui.dart';

import 'scan_spec.dart';

/// Records a room video following the scan server's requirements.
/// Pops with the recorded file's path, or null if cancelled.
class RecordScreen extends StatefulWidget {
  const RecordScreen({super.key});

  @override
  State<RecordScreen> createState() => _RecordScreenState();
}

class _RecordScreenState extends State<RecordScreen> {
  CameraController? _controller;
  String? _error;
  bool _recording = false;
  Duration _elapsed = Duration.zero;
  Timer? _ticker;

  @override
  void initState() {
    super.initState();
    _setUp();
  }

  /// The main 1× camera: back-facing and "wide" (not ultrawide/telephoto).
  /// If the platform doesn't report lens types, the first back camera is
  /// usually the main one.
  CameraDescription? _pickMainCamera(List<CameraDescription> cameras) {
    final back = cameras.where((c) => c.lensDirection == CameraLensDirection.back).toList();
    if (back.isEmpty) return cameras.isEmpty ? null : cameras.first;
    return back.firstWhere((c) => c.lensType == CameraLensType.wide, orElse: () => back.first);
  }

  Future<void> _setUp() async {
    try {
      final camera = _pickMainCamera(await availableCameras());
      if (camera == null) {
        setState(() => _error = 'Hittade ingen kamera.');
        return;
      }
      final controller = CameraController(
        camera,
        ResolutionPreset.veryHigh, // 1080p; 4K only makes the upload bigger
        fps: recordFps,
        videoBitrate: recordBitrate,
        enableAudio: false, // audio isn't used by the server
      );
      await controller.initialize();
      // Stabilization crops and warps frames, which hurts pose estimation.
      await _tryOrIgnore(() => controller.setVideoStabilizationMode(VideoStabilizationMode.off));
      await controller.prepareForVideoRecording();
      if (!mounted) {
        await controller.dispose();
        return;
      }
      setState(() => _controller = controller);
    } on CameraException catch (e) {
      setState(() => _error = 'Kameran kunde inte startas: ${e.description ?? e.code}');
    }
  }

  /// Some devices don't support every setting; recording should still work.
  Future<void> _tryOrIgnore(Future<void> Function() f) async {
    try {
      await f();
    } on CameraException catch (e) {
      debugPrint('Camera setting not supported: ${e.code} ${e.description}');
    }
  }

  Future<void> _start() async {
    final c = _controller!;
    // Keep one orientation for the whole recording.
    await _tryOrIgnore(() => c.lockCaptureOrientation());
    await c.startVideoRecording();
    setState(() {
      _recording = true;
      _elapsed = Duration.zero;
    });

    _ticker = Timer.periodic(const Duration(seconds: 1), (t) async {
      setState(() => _elapsed += const Duration(seconds: 1));
      // Lock exposure and focus after the first second, so brightness and
      // focus don't change between frames.
      if (_elapsed == const Duration(seconds: 1)) {
        await _tryOrIgnore(() => c.setExposureMode(ExposureMode.locked));
        await _tryOrIgnore(() => c.setFocusMode(FocusMode.locked));
      }
      if (_elapsed >= maxRecording) await _stop();
    });
  }

  Future<void> _stop() async {
    if (!_recording) return;
    _ticker?.cancel();
    final file = await _controller!.stopVideoRecording();
    _recording = false;
    if (mounted) Navigator.of(context).pop(file.path);
  }

  @override
  void dispose() {
    _ticker?.cancel();
    _controller?.dispose();
    super.dispose();
  }

  String get _status {
    if (!_recording) return 'Tryck för att börja. Gå långsamt längs väggarna med kameran mot rummet.';
    if (_elapsed < recommendedMin) return 'Fortsätt: täck hela rummet, även hörnen.';
    if (_elapsed < recommendedMax) return 'Bra! Avsluta ungefär där du började.';
    return 'Stoppar automatiskt vid ${maxRecording.inSeconds} s.';
  }

  @override
  Widget build(BuildContext context) {
    final c = _controller;
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(title: const Text('Skanna rum'), backgroundColor: Colors.black, foregroundColor: Colors.white),
      body: _error != null
          ? Center(child: Text(_error!, style: const TextStyle(color: Colors.white)))
          : c == null
              ? const Center(child: CircularProgressIndicator())
              : Stack(
                  fit: StackFit.expand,
                  children: [
                    Center(child: CameraPreview(c)),
                    Positioned(top: 12, left: 12, right: 12, child: _GuidanceCard(text: _status, elapsed: _recording ? _elapsed : null)),
                    Positioned(
                      bottom: 32,
                      left: 0,
                      right: 0,
                      child: Center(
                        child: FloatingActionButton.large(
                          backgroundColor: _recording ? Colors.white : Colors.red,
                          onPressed: _recording ? _stop : _start,
                          child: Icon(_recording ? Icons.stop : Icons.fiber_manual_record, color: _recording ? Colors.red : Colors.white),
                        ),
                      ),
                    ),
                  ],
                ),
    );
  }
}

class _GuidanceCard extends StatelessWidget {
  final String text;
  final Duration? elapsed;
  const _GuidanceCard({required this.text, this.elapsed});

  @override
  Widget build(BuildContext context) {
    final e = elapsed;
    return Card(
      color: Colors.black54,
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (e != null) ...[
              Text('${e.inSeconds} s / ${maxRecording.inSeconds} s',
                  style: const TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.bold)),
              const SizedBox(height: 4),
              LinearProgressIndicator(value: e.inSeconds / maxRecording.inSeconds),
              const SizedBox(height: 8),
            ],
            Text(text, style: const TextStyle(color: Colors.white)),
            if (e == null)
              const Padding(
                padding: EdgeInsets.only(top: 6),
                child: Text('Undvik snabba rörelser och att bara filma kala väggar eller fönster. Ha bra belysning.',
                    style: TextStyle(color: Colors.white70, fontSize: 12)),
              ),
          ],
        ),
      ),
    );
  }
}
