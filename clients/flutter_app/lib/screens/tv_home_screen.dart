import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

/// Interfaz horizontal optimizada para Android TV / Google TV con navegación por cruceta (D-Pad).
class TvHomeScreen extends StatefulWidget {
  final String serverUrl;
  const TvHomeScreen({super.key, required this.serverUrl});

  @override
  State<TvHomeScreen> createState() => _TvHomeScreenState();
}

class _TvHomeScreenState extends State<TvHomeScreen> {
  int _selectedSection = 0;

  @override
  Widget build(BuildContext context) {
    return Shortcuts(
      shortcuts: <ShortcutActivator, Intent>{
        LogicalKeySet(LogicalKeyboardKey.select): const ActivateIntent(),
      },
      child: Scaffold(
        backgroundColor: const Color(0xFF070A09),
        body: Row(
          children: [
            NavigationRail(
              backgroundColor: const Color(0xFF0F1412),
              selectedIndex: _selectedSection,
              onDestinationSelected: (idx) => setState(() => _selectedSection = idx),
              labelType: NavigationRailLabelType.all,
              selectedIconTheme: const IconThemeData(color: Color(0xFF22C55E), size: 28),
              unselectedIconTheme: const IconThemeData(color: Color(0xFF8B9A92), size: 24),
              destinations: const [
                NavigationRailDestination(icon: Icon(Icons.chat_bubble_outline), label: Text('Chats')),
                NavigationRailDestination(icon: Icon(Icons.contacts_outlined), label: Text('Contactos')),
                NavigationRailDestination(icon: Icon(Icons.call_outlined), label: Text('Llamadas')),
                NavigationRailDestination(icon: Icon(Icons.videocam_outlined), label: Text('Vídeo')),
              ],
            ),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.all(32),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'ZY TALK LOCAL · Modo TV (${widget.serverUrl})',
                      style: const TextStyle(color: Colors.white, fontSize: 26, fontWeight: FontWeight.w600),
                    ),
                    const SizedBox(height: 16),
                    Expanded(
                      child: FocusTraversalGroup(
                        policy: OrderedTraversalPolicy(),
                        child: GridView.count(
                          crossAxisCount: 3,
                          mainAxisSpacing: 16,
                          crossAxisSpacing: 16,
                          childAspectRatio: 1.6,
                          children: [
                            _TvTile(title: 'Equipo Red Local LAN', subtitle: 'Sala grupal · Audio/Vídeo USB'),
                            _TvTile(title: 'Elena Vargas', subtitle: 'Disponible en subred local'),
                            _TvTile(title: 'Mateo Silva', subtitle: 'Disponible · Nodo LiveKit'),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _TvTile extends StatelessWidget {
  final String title;
  final String subtitle;
  const _TvTile({required this.title, required this.subtitle});

  @override
  Widget build(BuildContext context) {
    return ElevatedButton(
      style: ElevatedButton.styleFrom(
        backgroundColor: const Color(0xFF141B18),
        foregroundColor: Colors.white,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: const BorderSide(color: Color(0xFF22C55E), width: 1),
        ),
      ),
      onPressed: () {},
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Text(title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w600)),
          const SizedBox(height: 6),
          Text(subtitle, style: const TextStyle(fontSize: 13, color: Color(0xFF8B9A92))),
        ],
      ),
    );
  }
}
