import os from 'node:os';
import QRCode from 'qrcode';
import type { LanNetworkInterface } from '../src/shared/types';

export function detectLanInterfaces(): LanNetworkInterface[] {
  const interfaces = os.networkInterfaces();
  const list: LanNetworkInterface[] = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family !== 'IPv4') continue;
      const lower = name.toLowerCase();
      let kind: LanNetworkInterface['kind'] = 'other';
      if (addr.internal || lower.startsWith('lo')) {
        kind = 'loopback';
      } else if (
        lower.includes('wi') ||
        lower.includes('wl') ||
        lower.includes('wlan') ||
        lower.includes('airport')
      ) {
        kind = 'wifi';
      } else if (
        lower.includes('eth') ||
        lower.includes('en') ||
        lower.includes('lan') ||
        lower.includes('ethernet')
      ) {
        kind = 'ethernet';
      }

      list.push({
        name,
        kind,
        address: addr.address,
        netmask: addr.netmask,
        mac: addr.mac,
      });
    }
  }
  return list;
}

export function resolvePrimaryLanIp(configuredIp?: string): string {
  if (configuredIp && configuredIp.trim() && configuredIp !== '0.0.0.0') {
    return configuredIp.trim();
  }
  const ifaces = detectLanInterfaces();
  const ethernet = ifaces.find((i) => i.kind === 'ethernet');
  if (ethernet) return ethernet.address;
  const wifi = ifaces.find((i) => i.kind === 'wifi');
  if (wifi) return wifi.address;
  const external = ifaces.find((i) => i.kind !== 'loopback');
  if (external) return external.address;
  return '127.0.0.1';
}

export async function generateLanConnectionQr(serverUrl: string): Promise<string> {
  return QRCode.toDataURL(serverUrl, {
    margin: 1,
    width: 220,
    color: {
      dark: '#22C55E',
      light: '#0B0F0D',
    },
  });
}

export function getHostHardwareTelemetry() {
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;
  const cpus = os.cpus();
  const load = os.loadavg();
  const cpuPercent =
    cpus.length > 0 ? Math.min(100, Math.round(((load[0] || 0.25) / cpus.length) * 100)) : 12;

  return {
    hostname: os.hostname(),
    platform: `${os.platform()} ${os.release()}`,
    cpuModel: cpus[0]?.model ?? 'Local CPU',
    cpuCores: cpus.length,
    cpuPercent,
    ramTotalMb: Math.round(totalMem / (1024 * 1024)),
    ramUsedMb: Math.round(usedMem / (1024 * 1024)),
    ramPercent: Math.round((usedMem / totalMem) * 100),
    uptimeSeconds: Math.round(os.uptime()),
  };
}
