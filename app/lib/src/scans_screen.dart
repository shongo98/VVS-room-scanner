import 'dart:async';
import 'dart:io';

import 'package:material_ui/material_ui.dart';
import 'package:image_picker/image_picker.dart';
import 'package:path_provider/path_provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'record_screen.dart';
import 'scan_api.dart';
import 'scan_spec.dart';
import 'scan_store.dart';

const _stageNames = {
  'extracting_frames': 'Plockar ut bilder',
  'estimating_poses': 'Beräknar kamerapositioner',
  'training': 'Bygger 3D-modellen',
  'exporting': 'Exporterar',
};

/// Lists the user's scans, uploads new ones and follows them on the server.
/// Jobs are saved, so the user can close the app and come back later.
class ScansScreen extends StatefulWidget {
  final SharedPreferences prefs;
  const ScansScreen({super.key, required this.prefs});

  @override
  State<ScansScreen> createState() => _ScansScreenState();
}

class _ScansScreenState extends State<ScansScreen> with WidgetsBindingObserver {
  late final ScanStore _store = ScanStore(widget.prefs);
  late final ServerSettings _settings = ServerSettings(widget.prefs);
  late List<ScanRecord> _scans = _store.load();
  Timer? _poller;
  double? _uploadProgress;
  bool _refreshing = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _poller = Timer.periodic(pollInterval, (_) => _refresh());
    _refresh();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _poller?.cancel();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _refresh(); // back from elsewhere: catch up at once
  }

  Future<void> _setScans(List<ScanRecord> scans) async {
    setState(() => _scans = scans);
    await _store.save(scans);
  }

  /// Asks the server about every unfinished scan and downloads finished ones.
  Future<void> _refresh() async {
    if (_refreshing || !_settings.hasUrl || !_scans.any((s) => s.needsWork)) return;
    _refreshing = true;
    final api = _settings.api();
    try {
      final updated = <ScanRecord>[];
      for (var scan in _scans) {
        if (scan.needsWork) {
          try {
            if (scan.state != JobState.done) scan = scan.withJob(await api.getJob(scan.jobId));
            if (scan.state == JobState.done && scan.resultPath == null) {
              final dir = Directory('${(await getApplicationDocumentsDirectory()).path}/scans');
              await dir.create(recursive: true);
              final file = await api.downloadResult(scan.jobId, File('${dir.path}/${scan.jobId}.spz'));
              scan = scan.withResult(file.path);
            }
          } on Exception catch (e) {
            debugPrint('Refresh ${scan.jobId} failed: $e'); // server offline etc.: try again next round
          }
        }
        updated.add(scan);
      }
      if (mounted) await _setScans(updated);
    } finally {
      api.close();
      _refreshing = false;
    }
  }

  Future<void> _record() async {
    final path = await Navigator.of(context).push<String>(MaterialPageRoute(builder: (_) => const RecordScreen()));
    if (path != null) await _upload(File(path));
  }

  Future<void> _import() async {
    final picked = await ImagePicker().pickVideo(source: ImageSource.gallery, maxDuration: maxRecording);
    if (picked != null) await _upload(File(picked.path));
  }

  Future<void> _upload(File video) async {
    if (!_settings.hasUrl) {
      await _editSettings();
      if (!_settings.hasUrl) return;
    }
    final problems = uploadProblems(path: video.path, sizeBytes: await video.length());
    if (problems.isNotEmpty) {
      if (mounted) _showMessage('Kan inte skicka videon', problems.join('\n'));
      return;
    }
    final api = _settings.api();
    setState(() => _uploadProgress = 0);
    try {
      final job = await api.createJob(video, onProgress: (p) {
        if (mounted) setState(() => _uploadProgress = p);
      });
      final record = ScanRecord(jobId: job.id, createdAt: DateTime.now(), state: job.state).withJob(job);
      await _setScans([record, ..._scans]);
    } on Exception catch (e) {
      if (mounted) _showMessage('Uppladdningen misslyckades', '$e\n\nServer: ${_settings.url}');
    } finally {
      api.close();
      if (mounted) setState(() => _uploadProgress = null);
    }
  }

  void _showMessage(String title, String body) => showDialog<void>(
        context: context,
        builder: (context) => AlertDialog(
          title: Text(title),
          content: Text(body),
          actions: [TextButton(onPressed: () => Navigator.pop(context), child: const Text('OK'))],
        ),
      );

  Future<void> _editSettings() async {
    final url = TextEditingController(text: _settings.url);
    final key = TextEditingController(text: _settings.apiKey);
    final save = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Server'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: url, decoration: const InputDecoration(labelText: 'Adress', hintText: 'http://192.168.0.x:8000'), keyboardType: TextInputType.url),
            TextField(controller: key, decoration: const InputDecoration(labelText: 'API-nyckel (behövs senare)')),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Avbryt')),
          FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('Spara')),
        ],
      ),
    );
    var address = url.text.trim();
    if (address.isNotEmpty && !address.contains('://')) address = 'http://$address';
    if (save == true && address.isNotEmpty) await _settings.update(url: address, apiKey: key.text.trim());
  }

  Future<void> _remove(ScanRecord scan) async {
    final path = scan.resultPath;
    if (path != null) await File(path).delete().catchError((_) => File(path));
    await _setScans(_scans.where((s) => s.jobId != scan.jobId).toList());
  }

  @override
  Widget build(BuildContext context) {
    final uploading = _uploadProgress != null;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Rumsskanningar'),
        actions: [
          IconButton(tooltip: 'Importera video', icon: const Icon(Icons.video_library), onPressed: uploading ? null : _import),
          IconButton(tooltip: 'Server', icon: const Icon(Icons.settings), onPressed: _editSettings),
        ],
        bottom: uploading
            ? PreferredSize(preferredSize: const Size.fromHeight(4), child: LinearProgressIndicator(value: _uploadProgress))
            : null,
      ),
      body: _scans.isEmpty
          ? const Center(child: Padding(padding: EdgeInsets.all(32), child: Text('Inga skanningar än. Tryck på "Skanna rum" för att börja.', textAlign: TextAlign.center)))
          : RefreshIndicator(
              onRefresh: _refresh,
              child: ListView(children: [for (final s in _scans) _ScanTile(scan: s, onRemove: () => _remove(s))]),
            ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: uploading ? null : _record,
        icon: const Icon(Icons.videocam),
        label: Text(uploading ? 'Skickar ${(_uploadProgress! * 100).round()} %' : 'Skanna rum'),
      ),
    );
  }
}

class _ScanTile extends StatelessWidget {
  final ScanRecord scan;
  final VoidCallback onRemove;
  const _ScanTile({required this.scan, required this.onRemove});

  @override
  Widget build(BuildContext context) {
    final t = scan.createdAt;
    final when = '${t.year}-${_two(t.month)}-${_two(t.day)} ${_two(t.hour)}:${_two(t.minute)}';
    final (icon, status) = switch (scan.state) {
      JobState.queued => (Icons.schedule, 'I kö'),
      JobState.running => (Icons.autorenew, _stageNames[scan.stage] ?? 'Bearbetas'),
      JobState.done when scan.resultPath == null => (Icons.download, 'Klar, laddar ner…'),
      JobState.done => (Icons.check_circle, 'Klar'),
      JobState.failed => (Icons.error, 'Misslyckades: ${scan.error ?? 'okänt fel'}'),
    };
    return ListTile(
      leading: Icon(icon),
      title: Text('Skanning $when'),
      subtitle: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(status),
          if (scan.state == JobState.running) LinearProgressIndicator(value: scan.progress),
        ],
      ),
      trailing: IconButton(icon: const Icon(Icons.delete_outline), tooltip: 'Ta bort', onPressed: onRemove),
    );
  }

  static String _two(int n) => n.toString().padLeft(2, '0');
}
