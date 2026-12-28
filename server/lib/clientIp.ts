import { BlockList, isIP } from 'node:net';

/**
 * The visitor's address, for limits only (PDR-0061). Vercel writes x-real-ip itself, so a visitor cannot
 * choose it. The site may also sit behind Cloudflare: then x-real-ip is Cloudflare's address and the visitor's
 * is in cf-connecting-ip, which is believed only when the request really came from Cloudflare.
 * Ranges: https://www.cloudflare.com/ips/
 */
const cloudflare = new BlockList();
for (const range of ['173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22']) {
  const [net, bits] = range.split('/');
  cloudflare.addSubnet(net!, Number(bits), 'ipv4');
}
for (const range of ['2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32', '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32']) {
  const [net, bits] = range.split('/');
  cloudflare.addSubnet(net!, Number(bits), 'ipv6');
}

export function clientIpFrom(headers: Headers): string {
  const edge = (headers.get('x-real-ip') ?? headers.get('x-forwarded-for')?.split(',')[0] ?? '').trim();
  const family = isIP(edge);
  if (!family) return 'unknown';
  const visitor = headers.get('cf-connecting-ip')?.trim() ?? '';
  return isIP(visitor) && cloudflare.check(edge, family === 6 ? 'ipv6' : 'ipv4') ? visitor : edge;
}
