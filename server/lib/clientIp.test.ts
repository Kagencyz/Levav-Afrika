import { describe, expect, it } from 'vitest';
import { clientIpFrom } from './clientIp.js';

const ip = (headers: Record<string, string>) => clientIpFrom(new Headers(headers));

describe('the address limits are counted against (PDR-0061)', () => {
  it('ignores an address the visitor writes for themselves', () => {
    expect(ip({ 'x-real-ip': '41.60.1.2', 'cf-connecting-ip': '1.1.1.1' })).toBe('41.60.1.2');
    expect(ip({ 'x-real-ip': '41.60.1.2', 'x-forwarded-for': '9.9.9.9' })).toBe('41.60.1.2');
  });
  it('believes Cloudflare only when the request came from Cloudflare', () => {
    expect(ip({ 'x-real-ip': '172.67.10.20', 'cf-connecting-ip': '41.60.1.2' })).toBe('41.60.1.2');
    expect(ip({ 'x-real-ip': '2606:4700::1', 'cf-connecting-ip': '2c0f:f00::9' })).toBe('2c0f:f00::9');
  });
  it('says so when there is no usable address', () => {
    expect(ip({})).toBe('unknown');
    expect(ip({ 'x-real-ip': 'nonsense', 'cf-connecting-ip': '1.1.1.1' })).toBe('unknown');
  });
});
