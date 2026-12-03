import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:vvs_room_scanner/main.dart';
import 'package:vvs_room_scanner/src/scan_api.dart';
import 'package:vvs_room_scanner/src/scan_spec.dart';
import 'package:vvs_room_scanner/src/scan_store.dart';

void main() {
  group('uploadProblems', () {
    test('accepts an mp4 under 100 MB', () {
      expect(uploadProblems(path: '/x/room.mp4', sizeBytes: 88000000), isEmpty);
      expect(uploadProblems(path: '/x/ROOM.MOV', sizeBytes: 1), isEmpty);
    });
    test('rejects 100 MB and more', () {
      expect(uploadProblems(path: '/x/room.mp4', sizeBytes: 100000000), hasLength(1));
    });
    test('rejects unknown formats', () {
      expect(uploadProblems(path: '/x/room.avi', sizeBytes: 1), hasLength(1));
      expect(uploadProblems(path: '/x/room', sizeBytes: 1), hasLength(1));
    });
    test('a full-length recording at our bitrate fits the limit', () {
      expect(recordBitrate / 8 * maxRecording.inSeconds, lessThan(maxUploadBytes * 0.95));
    });
  });

  group('ScanStore', () {
    test('saves and loads scans', () async {
      SharedPreferences.setMockInitialValues({});
      final store = ScanStore(await SharedPreferences.getInstance());
      final scan = ScanRecord(jobId: 'j1', createdAt: DateTime(2026, 12, 3, 10, 5), state: JobState.running, stage: 'training', progress: 0.5);
      await store.save([scan]);
      final loaded = store.load().single;
      expect(loaded.jobId, 'j1');
      expect(loaded.state, JobState.running);
      expect(loaded.stage, 'training');
      expect(loaded.createdAt, DateTime(2026, 12, 3, 10, 5));
    });

    test('needsWork until the result is downloaded', () {
      final s = ScanRecord(jobId: 'j', createdAt: DateTime(2026), state: JobState.queued);
      expect(s.needsWork, isTrue);
      final done = s.withJob(const Job(id: 'j', state: JobState.done));
      expect(done.needsWork, isTrue);
      expect(done.withResult('/a.spz').needsWork, isFalse);
      expect(s.withJob(const Job(id: 'j', state: JobState.failed)).needsWork, isFalse);
    });
  });

  test('ServerSettings adds a trailing slash so paths resolve under it', () async {
    SharedPreferences.setMockInitialValues({});
    final settings = ServerSettings(await SharedPreferences.getInstance());
    expect(settings.hasUrl, isFalse); // must be entered by the user
    await settings.update(url: 'http://192.168.0.20:8000', apiKey: '');
    expect(settings.url, 'http://192.168.0.20:8000/');
  });

  testWidgets('start screen shows the empty state and the record button', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(VvsRoomScannerApp(prefs: await SharedPreferences.getInstance()));
    expect(find.textContaining('Inga skanningar'), findsOneWidget);
    expect(find.text('Skanna rum'), findsOneWidget);
    expect(find.byIcon(Icons.settings), findsOneWidget);
  });
}
