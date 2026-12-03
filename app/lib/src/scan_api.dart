import 'dart:convert';
import 'dart:io';

import 'package:http/http.dart' as http;
import 'package:http/io_client.dart';

enum JobState { queued, running, done, failed }

/// A processing job on the scan server.
class Job {
  final String id;
  final JobState state;

  /// While running: extracting_frames, estimating_poses, training, exporting.
  final String? stage;

  /// 0–1 while running.
  final double? progress;
  final String? error;

  const Job({required this.id, required this.state, this.stage, this.progress, this.error});

  factory Job.fromJson(Map<String, dynamic> json) => Job(
        id: json['id'] as String,
        state: JobState.values.byName(json['state'] as String),
        stage: json['stage'] as String?,
        progress: (json['progress'] as num?)?.toDouble(),
        error: json['error'] as String?,
      );

  bool get isFinished => state == JobState.done || state == JobState.failed;
}

class ScanApiException implements Exception {
  final String message;
  ScanApiException(this.message);
  @override
  String toString() => message;
}

/// Client for the scan server (separate repo):
///   POST /jobs (multipart "video") → 202 Job
///   GET  /jobs/{id}               → Job
///   GET  /jobs/{id}/result        → .spz
class ScanApi {
  final Uri baseUri;

  /// Not used by the server yet; it will be required behind Cloudflare.
  final String? apiKey;
  final http.Client _client;

  /// Give up if the server doesn't answer the connection within this time,
  /// instead of hanging forever (e.g. wrong address or server not running).
  static const connectTimeout = Duration(seconds: 10);
  static const requestTimeout = Duration(seconds: 30);

  ScanApi(this.baseUri, {this.apiKey, http.Client? client})
      : _client = client ?? IOClient(HttpClient()..connectionTimeout = connectTimeout);

  Never _unreachable(Object e) => throw ScanApiException(
      'Får ingen kontakt med servern på $baseUri. Kontrollera adressen, att servern är igång och att telefonen är på samma nätverk.\n($e)');

  Map<String, String> get _headers => {if (apiKey != null && apiKey!.isNotEmpty) 'X-API-Key': apiKey!};

  Uri _url(String path) => baseUri.resolve(path);

  /// Uploads [video] and returns the queued job. [onProgress] gets 0–1.
  Future<Job> createJob(File video, {void Function(double)? onProgress}) async {
    final length = await video.length();
    var sent = 0;
    final stream = video.openRead().map((chunk) {
      sent += chunk.length;
      onProgress?.call(sent / length);
      return chunk;
    });

    final request = http.MultipartRequest('POST', _url('jobs'))
      ..headers.addAll(_headers)
      ..files.add(http.MultipartFile('video', stream, length, filename: video.uri.pathSegments.last));

    final http.Response response;
    try {
      response = await http.Response.fromStream(await _client.send(request));
    } on SocketException catch (e) {
      _unreachable(e);
    } on http.ClientException catch (e) {
      _unreachable(e);
    }
    if (response.statusCode != 202 && response.statusCode != 200 && response.statusCode != 201) {
      throw ScanApiException('Uppladdningen misslyckades (${response.statusCode}): ${response.body}');
    }
    return Job.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  }

  Future<Job> getJob(String id) async {
    final http.Response response;
    try {
      response = await _client.get(_url('jobs/$id'), headers: _headers).timeout(requestTimeout);
    } on Exception catch (e) {
      _unreachable(e);
    }
    if (response.statusCode != 200) {
      throw ScanApiException('Kunde inte hämta jobbet ($id): ${response.statusCode}');
    }
    return Job.fromJson(jsonDecode(response.body) as Map<String, dynamic>);
  }

  /// Downloads the finished splat to [target] and returns it.
  Future<File> downloadResult(String id, File target) async {
    final response = await _client.send(http.Request('GET', _url('jobs/$id/result'))..headers.addAll(_headers));
    if (response.statusCode != 200) {
      throw ScanApiException('Kunde inte hämta resultatet ($id): ${response.statusCode}');
    }
    final tmp = File('${target.path}.part');
    await response.stream.pipe(tmp.openWrite());
    return tmp.rename(target.path);
  }

  void close() => _client.close();
}
