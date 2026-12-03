import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'src/scans_screen.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final prefs = await SharedPreferences.getInstance();
  runApp(VvsRoomScannerApp(prefs: prefs));
}

class VvsRoomScannerApp extends StatelessWidget {
  final SharedPreferences prefs;
  const VvsRoomScannerApp({super.key, required this.prefs});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'VVS Room Scanner',
      theme: ThemeData(colorSchemeSeed: const Color(0xFF2D6CDF), useMaterial3: true),
      home: ScansScreen(prefs: prefs),
    );
  }
}
