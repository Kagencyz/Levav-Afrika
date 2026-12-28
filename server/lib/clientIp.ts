import { BlockList, isIP } from 'node:net';

/**
 * Where a visitor comes from, for limits only (PDR-0061). Vercel writes x-real-ip itself, so a visitor cannot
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

/** One home or phone has a whole IPv6 /64 to pick addresses from, so the /64 is what counts as one place. */
function place(address: string): string {
  if (isIP(address) === 4) return address;
  // The URL parser writes every form of an IPv6 address the same way.
  const short = new URL(`http://[${address.split('%')[0]}]/`).hostname.slice(1, -1);
  const [head = '', tail] = short.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array<string>(8 - left.length - right.length).fill('0'), ...right];
  if (groups.slice(0, 5).every((group) => group === '0') && groups[5] === 'ffff') {
    const [high, low] = [parseInt(groups[6]!, 16), parseInt(groups[7]!, 16)];
    return `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
  }
  return `${groups.slice(0, 4).join(':')}::/64`;
}

export function clientIpFrom(headers: Headers): string {
  const edge = (headers.get('x-real-ip') ?? headers.get('x-forwarded-for')?.split(',')[0] ?? '').trim();
  const family = isIP(edge);
  if (!family) return 'unknown';
  const visitor = headers.get('cf-connecting-ip')?.trim() ?? '';
  return place(isIP(visitor) && cloudflare.check(edge, family === 6 ? 'ipv6' : 'ipv4') ? visitor : edge);
}
