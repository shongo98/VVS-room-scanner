import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import 'scan_api.dart';

/// A scan the user has sent, remembered between app launches so they can
/// leave while the server works (15–40 min) and come back.
class ScanRecord {
  final String jobId;
  final DateTime createdAt;
  final JobState state;
  final String? stage;
  final double? progress;
  final String? error;

  /// Local path of the downloaded .spz once done.
  final String? resultPath;

  const ScanRecord({
    required this.jobId,
    required this.createdAt,
    required this.state,
    this.stage,
    this.progress,
    this.error,
    this.resultPath,
  });

  ScanRecord withJob(Job job) => ScanRecord(
        jobId: jobId,
        createdAt: createdAt,
        state: job.state,
        stage: job.stage,
        progress: job.progress,
        error: job.error,
        resultPath: resultPath,
      );

  ScanRecord withResult(String path) => ScanRecord(
        jobId: jobId,
        createdAt: createdAt,
        state: state,
        stage: stage,
        progress: progress,
        error: error,
        resultPath: path,
      );

  /// Done on the server but not downloaded yet, or still processing.
  bool get needsWork => state == JobState.queued || state == JobState.running || (state == JobState.done && resultPath == null);

  Map<String, dynamic> toJson() => {
        'jobId': jobId,
        'createdAt': createdAt.toIso8601String(),
        'state': state.name,
        'stage': stage,
        'progress': progress,
        'error': error,
        'resultPath': resultPath,
      };

  factory ScanRecord.fromJson(Map<String, dynamic> j) => ScanRecord(
        jobId: j['jobId'] as String,
        createdAt: DateTime.parse(j['createdAt'] as String),
        state: JobState.values.byName(j['state'] as String),
        stage: j['stage'] as String?,
        progress: (j['progress'] as num?)?.toDouble(),
        error: j['error'] as String?,
        resultPath: j['resultPath'] as String?,
      );
}

class ScanStore {
  static const _key = 'scans';
  final SharedPreferences _prefs;
  ScanStore(this._prefs);

  List<ScanRecord> load() {
    final raw = _prefs.getString(_key);
    if (raw == null) return [];
    return (jsonDecode(raw) as List).map((e) => ScanRecord.fromJson(e as Map<String, dynamic>)).toList();
  }

  Future<void> save(List<ScanRecord> scans) => _prefs.setString(_key, jsonEncode(scans.map((s) => s.toJson()).toList()));
}

/// Server address and API key, editable in the app.
class ServerSettings {
  static const _urlKey = 'serverUrl';
  static const _apiKeyKey = 'apiKey';

  final SharedPreferences _prefs;
  ServerSettings(this._prefs);

  /// Empty until the user has entered the server address.
  String get url => _prefs.getString(_urlKey) ?? '';
  bool get hasUrl => url.isNotEmpty;
  String get apiKey => _prefs.getString(_apiKeyKey) ?? '';

  Future<void> update({required String url, required String apiKey}) async {
    // Uri.resolve needs a trailing slash to keep the base path.
    await _prefs.setString(_urlKey, url.endsWith('/') ? url : '$url/');
    await _prefs.setString(_apiKeyKey, apiKey);
  }

  ScanApi api() => ScanApi(Uri.parse(url), apiKey: apiKey);
}
