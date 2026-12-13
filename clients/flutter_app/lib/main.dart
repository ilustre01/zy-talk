import 'package:flutter/material.dart';
import 'screens/tv_home_screen.dart';
import 'services/lan_discovery_service.dart';

void main() {
  runApp(const ZyTalkLocalApp());
}

class ZyTalkLocalApp extends StatelessWidget {
  const ZyTalkLocalApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'ZY TALK LOCAL',
      debugShowCheckedModeBanner: false,
      theme: ThemeData.dark().copyWith(
        scaffoldBackgroundColor: const Color(0xFF070A09),
        colorScheme: const ColorScheme.dark(
          primary: Color(0xFF22C55E),
          surface: Color(0xFF111714),
        ),
      ),
      home: const AdaptiveEntryRouter(),
    );
  }
}

class AdaptiveEntryRouter extends StatefulWidget {
  const AdaptiveEntryRouter({super.key});

  @override
  State<AdaptiveEntryRouter> createState() => _AdaptiveEntryRouterState();
}

class _AdaptiveEntryRouterState extends State<AdaptiveEntryRouter> {
  final TextEditingController _ipController = TextEditingController(text: 'http://192.168.1.100:3000');
  final LanDiscoveryService _discovery = LanDiscoveryService();
  List<DiscoveredLanServer> _servers = [];
  bool _scanning = false;

  Future<void> _scanLan() async {
    setState(() => _scanning = true);
    final found = await _discovery.discoverMdns();
    setState(() {
      _servers = found;
      _scanning = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final width = MediaQuery.of(context).size.width;
    final isTv = width >= 1100 && MediaQuery.of(context).size.height <= 850;
    if (isTv) {
      return TvHomeScreen(serverUrl: _ipController.text);
    }

    return Scaffold(
      body: Center(
        child: ConstrainedBox(
          constraints: BoxConstraints(maxWidth: width > 800 ? 780 : 440),
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  'ZY TALK LOCAL',
                  style: TextStyle(fontSize: 28, fontWeight: FontWeight.bold, color: Colors.white),
                ),
                const SizedBox(height: 8),
                const Text(
                  'Conexión directa al servidor LAN sin Internet',
                  style: TextStyle(color: Color(0xFF8B9A92)),
                ),
                const SizedBox(height: 24),
                TextField(
                  controller: _ipController,
                  decoration: const InputDecoration(
                    labelText: 'Dirección IP del servidor Windows',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 12),
                FilledButton(
                  onPressed: _scanning ? null : _scanLan,
                  child: Text(_scanning ? 'Buscando en LAN...' : 'Descubrir servidor en red local'),
                ),
                if (_servers.isNotEmpty) ...[
                  const SizedBox(height: 16),
                  ..._servers.map(
                    (s) => ListTile(
                      title: Text(s.serverName),
                      subtitle: Text(s.baseUrl),
                      onTap: () => setState(() => _ipController.text = s.baseUrl),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}
