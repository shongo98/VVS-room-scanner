import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:vvs_room_scanner/src/scan_api.dart';

void main() {
  late Directory tmp;
  setUp(() => tmp = Directory.systemTemp.createTempSync('scan_api_test'));
  tearDown(() => tmp.deleteSync(recursive: true));

  final base = Uri.parse('http://10.0.0.5:8000/');

  test('createJob posts the video as multipart field "video" and parses the 202', () async {
    final video = File('${tmp.path}/room.mp4')..writeAsBytesSync(List.filled(100000, 7));
    late http.Request seen;
    final api = ScanApi(base, client: MockClient((req) async {
      seen = req;
      return http.Response(jsonEncode({'id': 'abc', 'state': 'queued'}), 202);
    }));

    final progress = <double>[];
    final job = await api.createJob(video, onProgress: progress.add);

    expect(seen.method, 'POST');
    expect(seen.url.toString(), 'http://10.0.0.5:8000/jobs');
    expect(seen.headers['content-type'], startsWith('multipart/form-data'));
    expect(latin1.decode(seen.bodyBytes), contains('name="video"; filename="room.mp4"'));
    expect(seen.headers.containsKey('X-API-Key'), isFalse);
    expect(job.id, 'abc');
    expect(job.state, JobState.queued);
    expect(progress.last, 1.0);
  });

  test('sends the API key header when set', () async {
    final api = ScanApi(base, apiKey: 'secret', client: MockClient((req) async {
      expect(req.headers['X-API-Key'], 'secret');
      return http.Response(jsonEncode({'id': 'j1', 'state': 'queued'}), 200);
    }));
    await api.getJob('j1');
  });

  test('getJob parses stage and progress while running', () async {
    final api = ScanApi(base, client: MockClient((req) async {
      expect(req.url.path, '/jobs/j1');
      return http.Response(jsonEncode({'id': 'j1', 'state': 'running', 'stage': 'training', 'progress': 0.42}), 200);
    }));
    final job = await api.getJob('j1');
    expect(job.state, JobState.running);
    expect(job.stage, 'training');
    expect(job.progress, 0.42);
    expect(job.isFinished, isFalse);
  });

  test('getJob reports the error of a failed job', () async {
    final api = ScanApi(base, client: MockClient((_) async => http.Response(jsonEncode({'id': 'j1', 'state': 'failed', 'error': 'too few frames'}), 200)));
    final job = await api.getJob('j1');
    expect(job.state, JobState.failed);
    expect(job.error, 'too few frames');
    expect(job.isFinished, isTrue);
  });

  test('downloadResult writes the .spz to the target file', () async {
    final api = ScanApi(base, client: MockClient((req) async {
      expect(req.url.path, '/jobs/j1/result');
      return http.Response.bytes([1, 2, 3, 4], 200);
    }));
    final file = await api.downloadResult('j1', File('${tmp.path}/j1.spz'));
    expect(file.readAsBytesSync(), [1, 2, 3, 4]);
    expect(File('${tmp.path}/j1.spz.part').existsSync(), isFalse);
  });

  test('throws ScanApiException on server errors', () async {
    final api = ScanApi(base, client: MockClient((_) async => http.Response('nope', 500)));
    expect(api.getJob('x'), throwsA(isA<ScanApiException>()));
    expect(api.downloadResult('x', File('${tmp.path}/x.spz')), throwsA(isA<ScanApiException>()));
  });

  test('keeps a path prefix in the server address', () async {
    final api = ScanApi(Uri.parse('https://scan.example.com/api/'), client: MockClient((req) async {
      expect(req.url.toString(), 'https://scan.example.com/api/jobs/j1');
      return http.Response(jsonEncode({'id': 'j1', 'state': 'done'}), 200);
    }));
    await api.getJob('j1');
  });

  test('an unreachable server gives a clear error instead of hanging', () async {
    final video = File('${tmp.path}/room.mp4')..writeAsBytesSync([1, 2, 3]);
    final api = ScanApi(base, client: MockClient((_) async => throw const SocketException('Connection timed out')));
    await expectLater(api.createJob(video), throwsA(isA<ScanApiException>().having((e) => e.message, 'message', contains('Får ingen kontakt'))));
    await expectLater(api.getJob('j1'), throwsA(isA<ScanApiException>()));
  });
}
