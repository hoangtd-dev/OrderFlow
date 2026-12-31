import { CODE_PATTERN } from '../shared/schema.js';

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

/** Mã hộp thư là đoạn cuối của đường dẫn. */
export function codeFrom(request: Request): string | null {
  const code = new URL(request.url).pathname.split('/').filter(Boolean).pop() ?? '';
  return CODE_PATTERN.test(code) ? code : null;
}
