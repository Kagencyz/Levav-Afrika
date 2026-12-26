// PDR-0028 §5: the job scout's only way onto the internet.
// - http(s) only, standard ports only.
// - Every connection's address is checked inside the socket's DNS lookup, so a
//   host cannot pass a pre-check and then resolve to a private address
//   (DNS rebinding). Redirects are followed by hand and checked the same way.
// - Hard caps on time, redirects and bytes (compressed and decompressed).
import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { isIP, type LookupFunction } from 'node:net';
import zlib from 'node:zlib';

export const FETCH_TIMEOUT_MS = 12_000;
export const FETCH_MAX_BYTES = 3 * 1024 * 1024;
export const FETCH_MAX_REDIRECTS = 3;
const USER_AGENT = 'LevavJobScout/1.0 (+https://www.levavtalent.com; vacancy listings with links to the original)';

export type PageKind = 'html' | 'text' | 'pdf' | 'feed' | 'json';

export interface FetchedPage {
  /** The URL that finally answered, after redirects. */
  url: string;
  kind: PageKind;
  body: Buffer;
}

export class FetchRefusedError extends Error {
  constructor(
    public readonly reason: 'bad_url' | 'blocked_host' | 'too_many_redirects' | 'too_large' | 'timeout' | 'http_error' | 'wrong_type' | 'network',
    message: string,
    /** The HTTP status, for http_error. */
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'FetchRefusedError';
  }
}

/** True for any address a public web page must never resolve to. */
export function isBlockedAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) {
    const [a = 0, b = 0, c = 0] = address.split('.').map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 // this-network, private, loopback, multicast and reserved
      || (a === 100 && b >= 64 && b <= 127) // carrier-grade NAT
      || (a === 169 && b === 254) // link-local, including cloud metadata
      || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168)
      || (a === 192 && b === 0 && (c === 0 || c === 2)) // IETF assignments, TEST-NET-1 (192.0.78.x is WordPress.com: allowed)
      || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113) // TEST-NET-2, -3
      || (a === 198 && (b === 18 || b === 19)) // benchmarking
    );
  }
  if (family === 6) {
    const v6 = address.toLowerCase();
    const mapped = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isBlockedAddress(mapped[1]!);
    return (
      v6.startsWith('::') // unspecified, loopback, IPv4-compatible (::a.b.c.d / ::7f00:1) and mapped forms
      || v6.startsWith('2002:') // 6to4 embeds an IPv4 address
      || v6.startsWith('2001:0:') || v6.startsWith('2001::') // Teredo
      || v6.startsWith('100::') // discard-only
      || v6.startsWith('fc') || v6.startsWith('fd') // unique local
      || /^fe[89ab]/.test(v6) // link-local
      || v6.startsWith('ff') // multicast
      || v6.startsWith('::ffff:') // other mapped forms
      || v6.startsWith('64:ff9b:') // NAT64 can reach IPv4 private space
    );
  }
  return true;
}

/**
 * Tests serve pages from 127.0.0.1. This switch lets them, and works only
 * under Vitest: production code can never reach loopback through it.
 */
function loopbackAllowed(requested: boolean | undefined) {
  return requested === true && process.env.VITEST === 'true';
}
const isLoopback = (address: string) => address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';

/** Parses and checks a URL before any network use. */
export function checkUrl(raw: string, options: { allowLoopbackForTests?: boolean } = {}): URL {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new FetchRefusedError('bad_url', 'That is not a valid web address.');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new FetchRefusedError('bad_url', 'Only web pages can be read.');
  if (url.username || url.password) throw new FetchRefusedError('bad_url', 'Addresses with sign-in details are not read.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  // Test servers listen on 127.0.0.1 with a random port (Vitest only).
  if (loopbackAllowed(options.allowLoopbackForTests) && isLoopback(host)) {
    url.hash = '';
    return url;
  }
  if (url.port && url.port !== '80' && url.port !== '443') throw new FetchRefusedError('bad_url', 'Only standard web ports are read.');
  if (isIP(host) && isBlockedAddress(host)) throw new FetchRefusedError('blocked_host', 'That address is not a public web page.');
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || !host.includes('.')) {
    throw new FetchRefusedError('blocked_host', 'That address is not a public web page.');
  }
  url.hash = '';
  return url;
}

/** DNS lookup that refuses private answers; used by every socket we open. */
const guardedLookup = (allowLoopback: boolean): LookupFunction => (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, '', 0);
    const list = (addresses as unknown as LookupAddress[]) ?? [];
    const blocked = list.length === 0 || list.some((entry) => isBlockedAddress(entry.address) && !(allowLoopback && isLoopback(entry.address)));
    if (blocked) {
      return callback(Object.assign(new Error('blocked_host'), { code: 'LEVAV_BLOCKED_HOST' }), '', 0);
    }
    if ((options as { all?: boolean }).all) return (callback as unknown as (e: null, a: LookupAddress[]) => void)(null, list);
    return callback(null, list[0]!.address, list[0]!.family);
  });
};

function kindOf(contentType: string, url: URL, json: boolean): PageKind | null {
  const type = contentType.split(';')[0]!.trim().toLowerCase();
  if (json) return type === 'application/json' ? 'json' : null;
  if (type === 'text/html' || type === 'application/xhtml+xml') return 'html';
  if (type === 'application/pdf' || (type === 'application/octet-stream' && url.pathname.toLowerCase().endsWith('.pdf'))) return 'pdf';
  if (type === 'text/plain') return 'text';
  // RSS and Atom (PDR-0030). Generic XML is accepted too; feed parsing decides whether it is a feed.
  if (type === 'application/rss+xml' || type === 'application/atom+xml' || type === 'application/xml' || type === 'text/xml') return 'feed';
  if (!type && url.pathname.toLowerCase().endsWith('.pdf')) return 'pdf';
  return null;
}

function decoder(encoding: string | undefined) {
  const opts = { maxOutputLength: FETCH_MAX_BYTES };
  switch ((encoding ?? '').toLowerCase()) {
    case 'gzip': case 'x-gzip': return zlib.createGunzip(opts);
    case 'deflate': return zlib.createInflate(opts);
    case 'br': return zlib.createBrotliDecompress(opts);
    default: return null;
  }
}

interface RawResponse { status: number; headers: http.IncomingHttpHeaders; body: Buffer }

function requestOnce(url: URL, deadline: number, allowLoopback: boolean, json: boolean): Promise<RawResponse> {
  return new Promise((resolveOuter, rejectOuter) => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return rejectOuter(new FetchRefusedError('timeout', 'The page took too long to answer.'));
    // Wall-clock deadline for the whole exchange, body included. The socket's
    // own timeout only measures idle time, so a server dripping a byte at a
    // time could otherwise hold the request open (PDR-0028 §5).
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
    };
    const resolve = (value: RawResponse) => finish(() => resolveOuter(value));
    const reject = (error: unknown) => finish(() => rejectOuter(error));
    let req: http.ClientRequest | undefined;
    const timer = setTimeout(() => {
      req?.destroy();
      reject(new FetchRefusedError('timeout', 'The page took too long to answer.'));
    }, remaining);
    const client = url.protocol === 'https:' ? https : http;
    req = client.request(url, {
      method: 'GET',
      lookup: guardedLookup(allowLoopback),
      agent: false,
      timeout: remaining,
      headers: {
        'user-agent': USER_AGENT,
        accept: json ? 'application/json' : 'text/html,application/xhtml+xml,application/rss+xml,application/atom+xml,application/xml;q=0.9,application/pdf;q=0.9,text/plain;q=0.8',
        'accept-encoding': 'gzip, deflate, br',
        'accept-language': 'en-GB,en;q=0.9',
      },
    }, (res) => {
      const status = res.statusCode ?? 0;
      if (status >= 300 && status < 400) {
        res.resume();
        return resolve({ status, headers: res.headers, body: Buffer.alloc(0) });
      }
      const declared = Number(res.headers['content-length'] ?? 0);
      if (declared > FETCH_MAX_BYTES) {
        res.destroy();
        return reject(new FetchRefusedError('too_large', 'The page is too large to read.'));
      }
      res.on('error', () => reject(new FetchRefusedError('network', 'The page could not be read.')));
      const unzip = decoder(res.headers['content-encoding'] as string | undefined);
      const stream = unzip ? res.pipe(unzip) : res;
      const chunks: Buffer[] = [];
      let size = 0;
      let raw = 0;
      res.on('data', (chunk: Buffer) => {
        raw += chunk.length;
        if (raw > FETCH_MAX_BYTES) {
          res.destroy();
          reject(new FetchRefusedError('too_large', 'The page is too large to read.'));
        }
      });
      stream.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > FETCH_MAX_BYTES) {
          res.destroy();
          stream.destroy();
          return reject(new FetchRefusedError('too_large', 'The page is too large to read.'));
        }
        chunks.push(chunk);
      });
      stream.on('end', () => resolve({ status, headers: res.headers, body: Buffer.concat(chunks) }));
      stream.on('error', (error: NodeJS.ErrnoException) => {
        if (error.code === 'ERR_BUFFER_TOO_LARGE') return reject(new FetchRefusedError('too_large', 'The page is too large to read.'));
        reject(new FetchRefusedError('network', 'The page could not be read.'));
      });
    });
    req.on('timeout', () => {
      req?.destroy();
      reject(new FetchRefusedError('timeout', 'The page took too long to answer.'));
    });
    req.on('error', (error: NodeJS.ErrnoException) => {
      if (error instanceof FetchRefusedError) return reject(error);
      if (error.code === 'LEVAV_BLOCKED_HOST' || error.message === 'blocked_host') {
        return reject(new FetchRefusedError('blocked_host', 'That address is not a public web page.'));
      }
      reject(new FetchRefusedError('network', 'The page could not be reached.'));
    });
    req.end();
  });
}

/** Fetches one public page under PDR-0028 §5. Throws FetchRefusedError. */
export async function fetchPage(
  raw: string,
  options: {
    timeoutMs?: number;
    allowLoopbackForTests?: boolean;
    /** Read structured data from an employer's hiring system instead of a page (PDR-0040). */
    json?: boolean;
    /** Called before following each redirect; throw to refuse it (PDR-0030: robots.txt per hop). */
    beforeRedirect?: (target: string) => Promise<void>;
  } = {},
): Promise<FetchedPage> {
  const deadline = Date.now() + (options.timeoutMs ?? FETCH_TIMEOUT_MS);
  const allowLoopback = loopbackAllowed(options.allowLoopbackForTests);
  let url = checkUrl(raw, { allowLoopbackForTests: allowLoopback });
  for (let hop = 0; hop <= FETCH_MAX_REDIRECTS; hop += 1) {
    const response = await requestOnce(url, deadline, allowLoopback, options.json === true);
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.location;
      if (!location) throw new FetchRefusedError('http_error', 'The page redirected nowhere.');
      if (hop === FETCH_MAX_REDIRECTS) throw new FetchRefusedError('too_many_redirects', 'The page redirected too many times.');
      url = checkUrl(new URL(location, url).toString(), { allowLoopbackForTests: allowLoopback });
      if (options.beforeRedirect) await options.beforeRedirect(url.toString());
      continue;
    }
    if (response.status !== 200) throw new FetchRefusedError('http_error', `The page answered with status ${response.status}.`, response.status);
    const kind = kindOf(String(response.headers['content-type'] ?? ''), url, options.json === true);
    if (!kind) throw new FetchRefusedError('wrong_type', 'Only web pages, text and PDF files can be read.');
    return { url: url.toString(), kind, body: response.body };
  }
  throw new FetchRefusedError('too_many_redirects', 'The page redirected too many times.');
}
