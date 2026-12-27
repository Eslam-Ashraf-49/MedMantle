/** Strict browser transport. Server remains the sole authority. */
import { z } from 'zod'
import { OperationalClientError } from './operational-client'
const id=z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/)
const targetSchema=z.object({tenantId:id,branchId:id,objectId:id}).strict()
const revision=z.number().int().nonnegative().safe()
const status=z.enum(['scheduled','confirmed','arrived','completed','cancelled','no-show'])
const nextStatus=z.enum(['confirmed','cancelled'])
const stateSchema=z.object({status,revision}).strict()
const commandSchema=z.object({expectedRevision:revision.max(Number.MAX_SAFE_INTEGER-1),status:nextStatus,idempotencyKey:z.string().regex(/^[a-zA-Z0-9_-]{12,128}$/)}).strict()
const resultSchema=z.object({status:nextStatus,revision,replayed:z.boolean()}).strict()
export type EditTarget=z.infer<typeof targetSchema>
export type EditState=z.infer<typeof stateSchema>
export type EditCommand=z.infer<typeof commandSchema>
function url(target:EditTarget){const t=targetSchema.parse(target);return '/api/patient-book/appointment-status?'+new URLSearchParams({tenant:t.tenantId,branch:t.branchId,id:t.objectId})}
async function request(path:string,command:EditCommand|undefined,signal?:AbortSignal,transport:typeof fetch=fetch){
 const reply=await transport(path,{method:command?'POST':'GET',credentials:'same-origin',cache:'no-store',redirect:'error',signal,headers:{Accept:'application/json',...(command?{'Content-Type':'application/json'}:{})},...(command?{body:JSON.stringify(command)}:{})})
 if(reply.status===401)throw new OperationalClientError('authentication-required')
 if(reply.status===403||reply.status===404)throw new OperationalClientError('unavailable')
 if(!reply.ok)throw new OperationalClientError('request-failed')
 try{return await reply.json()}catch{throw new OperationalClientError('invalid-response')}
}
export async function fetchEditState(target:EditTarget,signal?:AbortSignal,transport?:typeof fetch):Promise<EditState>{
 const parsed=z.object({state:stateSchema}).strict().safeParse(await request(url(target),undefined,signal,transport))
 if(!parsed.success)throw new OperationalClientError('invalid-response')
 return parsed.data.state
}
export async function submitStatus(target:EditTarget,command:EditCommand,signal?:AbortSignal,transport?:typeof fetch){
 const path=url(target),body=commandSchema.parse(command)
 // A network/response failure can happen after commit. Retry the exact intent once, never retry a denial.
 for(let i=0;;i++){
   try{
     const parsed=z.object({result:resultSchema}).strict().safeParse(await request(path,body,signal,transport))
     if(!parsed.success||parsed.data.result.status!==body.status||parsed.data.result.revision!==body.expectedRevision+1)throw new OperationalClientError('invalid-response')
     return parsed.data.result
   }catch(e){if(i>0||signal?.aborted||(e instanceof OperationalClientError&&['authentication-required','unavailable'].includes(e.code)))throw e}
 }
}
