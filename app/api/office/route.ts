import { z } from 'zod'
import { env } from 'cloudflare:workers'
import { getChatGPTUser } from '../../chatgpt-auth'
import { openOffice } from '@/lib/composition'
import { check, Problem } from '@/lib/clinic'
export const dynamic = 'force-dynamic'
const writeRequest = z.object({
  v: z.number().int().nonnegative(),
  action: z
    .object({ op: z.string().min(1).max(32) })
    .catchall(z.union([z.string().max(2500), z.number().finite(), z.boolean()])),
})
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
}
function send(data: unknown, status = 200) {
  return Response.json(data, { status, headers })
}
async function respond(req: Request) {
  // Never expose legacy role-preview routes alongside the isolated foundation proof.
  // Legacy remains a synthetic demo outside this mode until an explicit guarded migration.
  if (env.ERP_ACCESS_PROOF === '1') return send({ error: 'unavailable' }, 404)
  try {
    const user =
      (await getChatGPTUser()) ??
      (process.env.NODE_ENV === 'development'
        ? { userId: 'local-workspace', email: 'preview@example.test' }
        : null)
    check(user, 'سجل الدخول لمتابعة العمل', 401)
    check(env.DB, 'تعذّر الاتصال بقاعدة البيانات', 503)
    const office = openOffice(env.DB, user, undefined, env.BUCKET),
      url = new URL(req.url),
      id = url.searchParams.get('clinic') || '',
      as = url.searchParams.get('as') || '',
      file = url.searchParams.get('image')
    if (req.method === 'GET') {
      if (file) {
        const image = await office.photo(id, as, file)
        return new Response(image.body, {
          headers: {
            ...headers,
            'Content-Type': image.contentType,
            'Content-Security-Policy': "default-src 'none'; sandbox",
          },
        })
      }
      return send(await office.get(id, as))
    }
    check(
      req.headers.get('x-wasl') === '1' &&
        !['cross-site', 'same-site'].includes(req.headers.get('sec-fetch-site') || ''),
      'طلب غير مصرح به',
      403,
    )
    const multi = req.headers.get('content-type')?.includes('multipart/form-data')
    check(Number(req.headers.get('content-length') || 0) < (multi ? 3300000 : 60000), 'الطلب كبير جدًا')
    const form = multi ? await req.formData() : null,
      parsed = writeRequest.safeParse(form ? JSON.parse(String(form.get('doc'))) : await req.json())
    check(parsed.success, 'بيانات الطلب غير صالحة')
    const doc = parsed.data
    const pic = form?.get('file')
    const res = await office.act(id, as, doc.v, doc.action, pic instanceof File ? pic : undefined)
    return send(res)
  } catch (e) {
    if (e instanceof Problem) return send({ error: e.message }, e.code)
    if (e instanceof SyntaxError) return send({ error: 'تعذر قراءة البيانات' }, 400)
    console.error('Office request failed', e instanceof Error ? e.name : 'unknown')
    return send({ error: 'تعذر إتمام الطلب. أعد المحاولة بعد تحديث البيانات.' }, 500)
  }
}
export const GET = respond
export const POST = respond
