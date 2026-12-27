import { hasProofIdentity } from './proof-session'
import { changeAppointmentStatus,readEditableAppointment,validTarget,validCommand,type AppointmentTarget,type AppointmentCommand } from './appointment-status'
import type { AccessReader } from './context'
const respond=(body:unknown,status=200,extra:Record<string,string>={})=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer',...extra}})
export interface AppointmentHttpDependencies{enabled:boolean;allowInjectedIdentityForTests?:boolean;authenticatedIdentity():Promise<{userId:string;sessionDigest?:string}|null>;database?:AccessReader;now?():number}
async function readBoundedJSON(req:Request):Promise<unknown>{
 const limit=1024,declared=req.headers.get('content-length');if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>limit))throw new Error('invalid-body')
 const reader=req.body?.getReader();if(!reader)throw new Error('invalid-body');const decoder=new TextDecoder('utf-8',{fatal:true});let size=0,text=''
 try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw new Error('invalid-body')}text+=decoder.decode(value,{stream:true})}text+=decoder.decode();return JSON.parse(text)}finally{reader.releaseLock()}
}
function parseCommand(value:unknown):AppointmentCommand|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null
 const keys=Object.keys(value);if(keys.length!==3||keys.some(k=>!['expectedRevision','status','idempotencyKey'].includes(k)))return null
 const c=value as AppointmentCommand;return validCommand(c)?c:null
}
/** Synthetic edit-state and narrow status change only, not an appointment create/delete/payment endpoint. */
export async function handleAppointmentHttp(req:Request,deps:AppointmentHttpDependencies):Promise<Response>{
 if(!deps.enabled)return respond({error:'unavailable'},404)
 if(req.method!=='GET'&&req.method!=='POST')return respond({error:'method-not-allowed'},405,{Allow:'GET, POST'})
 try{
  const actor=await deps.authenticatedIdentity();if(!hasProofIdentity(actor,deps.allowInjectedIdentityForTests))return respond({error:'authentication-required'},401)
  if(!deps.database)return respond({error:'service-unavailable'},503)
  const url=new URL(req.url),q=url.searchParams,keys=['tenant','branch','id']
  if([...q.keys()].some(k=>!keys.includes(k))||keys.some(k=>q.getAll(k).length!==1))return respond({error:'invalid-request'},400)
  const target:AppointmentTarget={tenantId:q.get('tenant')??'',branchId:q.get('branch')??'',objectId:q.get('id')??''};if(!validTarget(target))return respond({error:'invalid-request'},400)
  if(req.method==='GET') {const state=await readEditableAppointment(deps.database,actor.userId,target,actor.sessionDigest);return state?respond({state}):respond({error:'unavailable'},404)}
  // Defense-in-depth: no cross-origin/simple form POST. Ingress/session security remains a deployment gate.
  if(req.headers.get('origin')!==url.origin||req.headers.get('sec-fetch-site')==='cross-site')return respond({error:'invalid-request'},400)
  if(!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(req.headers.get('content-type')??''))return respond({error:'invalid-request'},400)
  let command:AppointmentCommand|null;try{command=parseCommand(await readBoundedJSON(req))}catch{return respond({error:'invalid-request'},400)}
  if(!command)return respond({error:'invalid-request'},400)
  const result=await changeAppointmentStatus(deps.database,actor.userId,target,command,deps.now?.()??Date.now(),actor.sessionDigest)
  // Denied, nonexistent, stale revision, invalid transition, and conflicting idempotency key are indistinguishable.
  return result?respond({result}):respond({error:'unavailable'},404)
 }catch{return respond({error:'service-unavailable'},503)}
}
