import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:multicast_dns/multicast_dns.dart';

class DiscoveredLanServer {
  final String host;
  final int port;
  final String serverName;

  DiscoveredLanServer({
    required this.host,
    required this.port,
    required this.serverName,
  });

  String get baseUrl => 'http://$host:$port';
}

class LanDiscoveryService {
  static const String mdnsType = '_zytalk._tcp.local';

  /// Descubre servidores ZY TALK LOCAL en la LAN usando mDNS sin depender de Internet.
  Future<List<DiscoveredLanServer>> discoverMdns({Duration timeout = const Duration(seconds: 3)}) async {
    final results = <DiscoveredLanServer>[];
    final client = MDnsClient();
    await client.start();

    try {
      await for (final PtrResourceRecord ptr in client.lookup<PtrResourceRecord>(
        ResourceRecordQuery.serverPointer(mdnsType),
      ).timeout(timeout, onTimeout: (sink) => sink.close())) {
        await for (final SrvResourceRecord srv in client.lookup<SrvResourceRecord>(
          ResourceRecordQuery.service(ptr.domainName),
        )) {
          await for (final IPAddressResourceRecord ip in client.lookup<IPAddressResourceRecord>(
            ResourceRecordQuery.addressIPv4(srv.target),
          )) {
            results.add(DiscoveredLanServer(
              host: ip.address.address,
              port: srv.port,
              serverName: ptr.domainName.split('.').first,
            ));
          }
        }
      }
    } finally {
      client.stop();
    }
    if (results.isNotEmpty) return results;
    return discoverUdpBroadcast();
  }

  /// Alternativa UDP broadcast en subred local cuando mDNS está filtrado por el router.
  Future<List<DiscoveredLanServer>> discoverUdpBroadcast({int udpPort = 41234}) async {
    final found = <DiscoveredLanServer>[];
    final socket = await RawDatagramSocket.bind(InternetAddress.anyIPv4, 0);
    socket.broadcastEnabled = true;

    final completer = Completer<void>();
    socket.listen((event) {
      if (event == RawSocketEvent.read) {
        final dg = socket.receive();
        if (dg != null) {
          try {
            final data = jsonDecode(utf8.decode(dg.data)) as Map<String, dynamic>;
            if (data['service'] == 'zytalk-local') {
              found.add(DiscoveredLanServer(
                host: dg.address.address,
                port: (data['port'] as num?)?.toInt() ?? 80,
                serverName: (data['serverName'] as String?) ?? 'ZY-TALK-LAN',
              ));
            }
          } catch (_) {}
        }
      }
    });

    socket.send(
      utf8.encode(jsonEncode({'discover': 'zytalk-local'})),
      InternetAddress('255.255.255.255'),
      udpPort,
    );

    Timer(const Duration(seconds: 2), () {
      if (!completer.isCompleted) completer.complete();
    });
    await completer.future;
    socket.close();
    return found;
  }
}
