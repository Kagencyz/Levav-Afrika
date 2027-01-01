import { describe, expect, it } from 'vitest';
import { restoreVercelRawBody } from './vercelRequest.js';

describe('restoreVercelRawBody', () => {
  it('buffers a JSON body already parsed by Vercel', () => {
    const request = { method: 'POST', body: { json: { email: 'person@example.com' } } };

    restoreVercelRawBody(request);

    expect(request).toHaveProperty('rawBody');
    expect((request as { rawBody: Buffer }).rawBody.toString()).toBe(
      '{"json":{"email":"person@example.com"}}'
    );
  });

  it('gives a parsed form back as a form, line breaks and symbols included', () => {
    const text = 'Dear team,\r\n\r\nI count stock & cash = 100% “right”.';
    const request = { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8' }, body: { text, tag: ['a', 'b'] } };
    restoreVercelRawBody(request);
    const form = new URLSearchParams((request as unknown as { rawBody: Buffer }).rawBody.toString());
    expect(form.get('text')).toBe(text);
    expect(form.getAll('tag')).toEqual(['a', 'b']);
  });

  it('preserves a raw body supplied by Vercel', () => {
    const rawBody = Buffer.from('{"json":null}');
    const request = { method: 'POST', body: { json: null }, rawBody };

    restoreVercelRawBody(request);

    expect(request.rawBody).toBe(rawBody);
  });
});
