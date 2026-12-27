/** Client-only transport and response validation. No server policy metadata, DB code, identity or grant assertions. */
import { z } from 'zod'
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/)
const patientId = z.string().min(1).max(128)
export const resourceSchema = z.enum(['patient-directory','appointments','patient-payment'])
export type ClientResource = z.infer<typeof resourceSchema>
const itemSchema = z.discriminatedUnion('resource', [
  z.object({resource:z.literal('patient-directory'),id,patientId,displayName:z.string().min(1).max(150)}).strict(),
  z.object({resource:z.literal('appointments'),id,patientId,scheduledAt:z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/).max(30),status:z.enum(['scheduled','confirmed','arrived','completed','cancelled','no-show'])}).strict(),
  z.object({resource:z.literal('patient-payment'),id,patientId,amountMinor:z.number().int().nonnegative().safe(),currency:z.string().regex(/^[A-Z]{3}$/),status:z.enum(['pending','paid','refunded','void'])}).strict(),
])
export type ClientItem = z.infer<typeof itemSchema>
const pageSchema = z.object({items:z.array(itemSchema).max(100),nextCursor:id.nullable()}).strict()
export type ClientPage = z.infer<typeof pageSchema>
const scopeSchema = z.object({tenantId:id,branchId:id,resource:resourceSchema}).strict()
export type ClientScope = z.infer<typeof scopeSchema>
const querySchema = scopeSchema.extend({limit:z.number().int().min(1).max(100),after:id.optional(),search:z.string().min(1).max(80).regex(/^[^\u0000-\u001f\u007f]+$/).optional()}).strict().refine(q=>!q.search||q.resource==='patient-directory')
export type ClientQuery = z.input<typeof querySchema>
export type ClientFailure = 'authentication-required' | 'unavailable' | 'invalid-response' | 'request-failed'
export class OperationalClientError extends Error { constructor(public readonly code: ClientFailure){super(code);this.name='OperationalClientError'} }
function params(scope:ClientScope){return new URLSearchParams({tenant:scope.tenantId,branch:scope.branchId,resource:scope.resource})}
async function readJson(url:string, signal?:AbortSignal, transport:typeof fetch=fetch):Promise<unknown>{
  const reply=await transport(url,{method:'GET',cache:'no-store',credentials:'same-origin',redirect:'error',signal,headers:{Accept:'application/json'}})
  if(reply.status===401)throw new OperationalClientError('authentication-required')
  if(reply.status===404||reply.status===403)throw new OperationalClientError('unavailable')
  if(!reply.ok)throw new OperationalClientError('request-failed')
  try{return await reply.json()}catch{throw new OperationalClientError('invalid-response')}
}
export async function fetchOperationalPage(options:ClientQuery,signal?:AbortSignal,transport?:typeof fetch):Promise<ClientPage>{
  const q=querySchema.parse(options), p=params(q);p.set('limit',String(q.limit));if(q.after)p.set('after',q.after);if(q.search)p.set('q',q.search)
  const decoded=pageSchema.safeParse(await readJson('/api/patient-book/operational/list?'+p,signal,transport))
  if(!decoded.success)throw new OperationalClientError('invalid-response')
  const page=decoded.data,ids=page.items.map(item=>item.id)
  if(page.items.length>q.limit||page.items.some(item=>item.resource!==q.resource)||ids.some((v,i)=>v<=(i===0?(q.after??''):ids[i-1]))||(page.nextCursor!==null&&(page.items.length!==q.limit||page.nextCursor!==ids.at(-1))))throw new OperationalClientError('invalid-response')
  return page
}
export async function fetchOperationalItem(scope:ClientScope,objectId:string,signal?:AbortSignal,transport?:typeof fetch):Promise<ClientItem>{
  const checked=scopeSchema.parse(scope), p=params(checked);p.set('id',id.parse(objectId))
  const decoded=z.object({item:itemSchema}).strict().safeParse(await readJson('/api/patient-book/operational?'+p,signal,transport))
  if(!decoded.success||decoded.data.item.resource!==checked.resource||decoded.data.item.id!==objectId)throw new OperationalClientError('invalid-response')
  return decoded.data.item
}
