type VercelIncomingRequest = {
  method?: string;
  body?: unknown;
  rawBody?: unknown;
  headers?: Record<string, string | string[] | undefined>;
};

const isForm = ({ headers }: VercelIncomingRequest) => String(headers?.['content-type'] ?? '').toLowerCase().startsWith('application/x-www-form-urlencoded');

/** Writes a parsed form back as a form, so the route reads what the browser sent. */
function formText(body: unknown): string {
  const form = new URLSearchParams();
  for (const [name, value] of Object.entries(body as Record<string, unknown>)) {
    for (const item of Array.isArray(value) ? value : [value]) form.append(name, String(item));
  }
  return form.toString();
}

/**
 * Vercel may parse a JSON or form request before invoking a Node function. Hono's
 * Node adapter expects either an unread stream or a Buffer in `rawBody`; when
 * the stream has already been consumed it otherwise waits forever for bytes
 * that will never arrive.
 */
export function restoreVercelRawBody(request: VercelIncomingRequest) {
  if (request.method === 'GET' || request.method === 'HEAD') return;
  if (request.rawBody instanceof Buffer || request.body === undefined) return;

  const body = request.body;
  request.rawBody = Buffer.isBuffer(body)
    ? body
    : Buffer.from(typeof body === 'string' ? body : isForm(request) ? formText(body) : JSON.stringify(body));
}
