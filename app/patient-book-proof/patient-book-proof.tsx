'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchOperationalPage, fetchOperationalItem, OperationalClientError, type ClientItem, type ClientPage, type ClientResource } from '@/lib/foundation/operational-client'
import { fetchEditState, submitStatus, type EditState } from '@/lib/foundation/appointment-client'
import './proof.css'

type Locale='ar'|'en'
type Phase='idle'|'loading'|'ready'|'auth'|'unavailable'|'error'
const resources:ClientResource[]=['patient-directory','appointments','patient-payment']
const words={ar:{title:'دفتر المرضى',subtitle:'واجهة إثبات محمية · بيانات اصطناعية فقط',language:'English',theme:'المظهر',light:'فاتح',dark:'داكن',resource:'القسم',load:'إعادة التحقق',search:'بحث بالاسم',apply:'بحث',clear:'مسح',next:'التالي',first:'الصفحة الأولى',loading:'جارٍ التحقق من الصلاحيات…',empty:'لا توجد نتائج متاحة.',auth:'انتهت جلسة الدخول. يرجى تسجيل الدخول مجددًا.',signIn:'تسجيل الدخول',unavailable:'السجلات غير متاحة.',error:'تعذر تحميل السجلات. يرجى إعادة المحاولة.',detailUnavailable:'السجل المطلوب لم يعد متاحًا.',detailError:'تعذر فتح السجل. يرجى إعادة المحاولة.',open:'فتح',detail:'تفاصيل السجل',close:'إغلاق',directory:'دليل المرضى',appointments:'المواعيد',payments:'المدفوعات',name:'الاسم',date:'الموعد',amount:'المبلغ',status:'الحالة',record:'السجل',controls:'التحكم بالعرض',scheduled:'مجدول',confirmed:'مؤكد',arrived:'وصل',completed:'مكتمل',cancelled:'ملغى','no-show':'لم يحضر',pending:'معلق',paid:'مدفوع',refunded:'مسترد',void:'ملغى'},en:{title:'Patient Book',subtitle:'Protected proof · Synthetic data only',language:'العربية',theme:'Theme',light:'Light',dark:'Dark',resource:'Section',load:'Recheck access',search:'Search by name',apply:'Search',clear:'Clear',next:'Next',first:'First page',loading:'Checking access…',empty:'No records available.',auth:'Your session has ended. Please sign in again.',signIn:'Sign in',unavailable:'Records are unavailable.',error:'Could not load records. Please retry.',detailUnavailable:'The selected record is no longer available.',detailError:'Could not open the record. Please retry.',open:'Open',detail:'Record details',close:'Close',directory:'Patient directory',appointments:'Appointments',payments:'Payments',name:'Name',date:'Appointment',amount:'Amount',status:'Status',record:'Record',controls:'View controls',scheduled:'Scheduled',confirmed:'Confirmed',arrived:'Arrived',completed:'Completed',cancelled:'Cancelled','no-show':'No show',pending:'Pending',paid:'Paid',refunded:'Refunded',void:'Void'}} as const
function phaseFor(e:unknown):Phase{return e instanceof OperationalClientError?(e.code==='authentication-required'?'auth':e.code==='unavailable'?'unavailable':'error'):'error'}
function itemText(item:ClientItem,l:Locale){const w=words[l];if(item.resource==='patient-directory')return item.displayName;if(item.resource==='appointments')return `${item.scheduledAt} · ${w[item.status]}`;const formatter=new Intl.NumberFormat(l==='ar'?'ar-EG-u-nu-latn':'en',{style:'currency',currency:item.currency});return `${formatter.format(item.amountMinor/10**(formatter.resolvedOptions().maximumFractionDigits??2))} · ${w[item.status]}`}
export default function PatientBookProof({tenantId,branchId}:{tenantId:string;branchId:string}){
 const [locale,setLocale]=useState<Locale>('ar'),[dark,setDark]=useState(false),[resource,setResource]=useState<ClientResource>('patient-directory'),[draft,setDraft]=useState(''),[search,setSearch]=useState(''),[after,setAfter]=useState<string|undefined>(),[revision,setRevision]=useState(0)
 const [phase,setPhase]=useState<Phase>('idle'),[page,setPage]=useState<ClientPage|null>(null),[detail,setDetail]=useState<ClientItem|null>(null),[detailPhase,setDetailPhase]=useState<Phase>('idle')
 const listToken=useRef(0),detailToken=useRef(0),listAbort=useRef<AbortController|null>(null),detailAbort=useRef<AbortController|null>(null)
 const [detailNotice,setDetailNotice]=useState<'unavailable'|'error'|null>(null)
 const sectionHeading=useRef<HTMLHeadingElement>(null),detailHeading=useRef<HTMLHeadingElement>(null),detailOrigin=useRef<HTMLButtonElement|null>(null),focusDetail=useRef(false),suspended=useRef(false)
 const w=words[locale]
 const actions=locale==='ar'?{confirm:'تأكيد الموعد',cancel:'إلغاء الموعد',question:'هل تريد إلغاء هذا الموعد؟',yes:'نعم، إلغاء الموعد',no:'رجوع',saving:'جارٍ حفظ التغيير…',saved:'تم إرسال التغيير وإعادة التحقق.',failed:'تعذر تأكيد التغيير. راجع الحالة الحالية قبل المحاولة.'}:{confirm:'Confirm appointment',cancel:'Cancel appointment',question:'Cancel this appointment?',yes:'Yes, cancel appointment',no:'Go back',saving:'Saving change…',saved:'Change submitted. Rechecking records.',failed:'Change could not be verified. Check the current status before trying again.'}
 const [edit,setEdit]=useState<EditState|null>(null),[pending,setPending]=useState(false),[confirmCancel,setConfirmCancel]=useState(false),[writeNotice,setWriteNotice]=useState<'saved'|'failed'|null>(null)
 const writing=useRef(false)
 const clearSearch=useCallback(()=>{setDraft('');setSearch('');setAfter(undefined)},[])
 const moveFocusFromTransient=useCallback(()=>{const current=document.activeElement;if(current instanceof HTMLElement&&current.closest('[data-pb-transient]'))sectionHeading.current?.focus({preventScroll:true})},[])
 const closeDetail=useCallback(()=>{detailToken.current++;detailAbort.current?.abort();focusDetail.current=false;setDetail(null);setDetailPhase('idle');setEdit(null);setConfirmCancel(false);setPending(false);writing.current=false},[])
 const invalidate=useCallback(()=>{moveFocusFromTransient();listToken.current++;listAbort.current?.abort();setPage(null);setPhase('loading');closeDetail();detailOrigin.current=null},[closeDetail,moveFocusFromTransient])
 const refresh=useCallback(()=>{setDetailNotice(null);setWriteNotice(null);invalidate();if(!suspended.current)setRevision(x=>x+1)},[invalidate])
 const dismissDetail=()=>{const origin=detailOrigin.current;detailOrigin.current=null;closeDetail();if(origin?.isConnected)origin.focus({preventScroll:true});else sectionHeading.current?.focus({preventScroll:true})}
 useEffect(()=>{if(detailPhase!=='idle'&&focusDetail.current){focusDetail.current=false;detailHeading.current?.focus()}},[detailPhase])
 useEffect(()=>{
   if(suspended.current||document.visibilityState==='hidden')return
   const token=++listToken.current,controller=new AbortController();listAbort.current=controller;setPage(null);setPhase('loading');closeDetail()
   fetchOperationalPage({tenantId,branchId,resource,limit:10,after,search:search||undefined},controller.signal).then(value=>{if(token===listToken.current&&!controller.signal.aborted){setPage(value);setPhase('ready')}}).catch(e=>{if(token===listToken.current&&!controller.signal.aborted){const next=phaseFor(e);setPage(null);setPhase(next);closeDetail();if(next==='auth'||next==='unavailable')clearSearch()}})
   return()=>{controller.abort();detailAbort.current?.abort()}
 },[tenantId,branchId,resource,after,search,revision,closeDetail,clearSearch])
 // Clear the previous response before reauthorizing after backgrounding/focus. Nothing is stored persistently.
 useEffect(()=>{
   const hide=()=>{suspended.current=true;setDetailNotice(null);setWriteNotice(null);invalidate();clearSearch()}
   const resume=()=>{if(document.visibilityState==='hidden')return;suspended.current=false;refresh()}
   const onVisibility=()=>{if(document.visibilityState==='hidden')hide();else resume()}
   const onPageShow=(event:PageTransitionEvent)=>{if(event.persisted){clearSearch();resume()}}
   window.addEventListener('focus',resume);window.addEventListener('pagehide',hide);window.addEventListener('pageshow',onPageShow);document.addEventListener('visibilitychange',onVisibility)
   return()=>{window.removeEventListener('focus',resume);window.removeEventListener('pagehide',hide);window.removeEventListener('pageshow',onPageShow);document.removeEventListener('visibilitychange',onVisibility)}
 },[invalidate,refresh,clearSearch])
 const open=async(id:string,origin:HTMLButtonElement)=>{
   closeDetail();setDetailNotice(null);setWriteNotice(null);detailOrigin.current=origin;focusDetail.current=true
   const token=++detailToken.current,controller=new AbortController();detailAbort.current=controller;setDetailPhase('loading')
   try{const item=await fetchOperationalItem({tenantId,branchId,resource},id,controller.signal);if(token===detailToken.current&&!controller.signal.aborted){setDetail(item);setDetailPhase('ready')}
     if(item.resource==='appointments'){
       try{const state=await fetchEditState({tenantId,branchId,objectId:id},controller.signal)
        if(token===detailToken.current&&!controller.signal.aborted&&state.status===item.status)setEdit(state)
       }catch(e){if(token===detailToken.current&&!controller.signal.aborted&&phaseFor(e)==='auth')throw e}
     }
   }
   catch(e){if(token===detailToken.current&&!controller.signal.aborted){
     const next=phaseFor(e);invalidate();if(next==='auth'||next==='unavailable')clearSearch();if(next==='auth')setPhase('auth');else setDetailNotice(next==='unavailable'?'unavailable':'error');setRevision(x=>x+1)
   }}
 }
 const mutate=async (status:'confirmed'|'cancelled')=>{
   if(writing.current||!edit||detail?.resource!=='appointments'||(status==='confirmed'&&edit.status!=='scheduled')||(status==='cancelled'&&(!confirmCancel||!['scheduled','confirmed'].includes(edit.status))))return
   const token=detailToken.current,controller=detailAbort.current
   if(!controller||controller.signal.aborted)return
   writing.current=true;setPending(true);setConfirmCancel(false)
   // Focus moves before action buttons disappear. Old response never updates the visible projection.
   detailHeading.current?.focus({preventScroll:true})
   let outcome:'saved'|'failed'='failed'
   try{await submitStatus({tenantId,branchId,objectId:detail.id},{expectedRevision:edit.revision,status,idempotencyKey:crypto.randomUUID()},controller.signal);outcome='saved'}
   catch{/* Generic uncertainty; reload authoritative data rather than trusting the old revision. */}
   if(token!==detailToken.current||controller.signal.aborted)return
   invalidate();setWriteNotice(outcome);setRevision(x=>x+1)
 }
 const changeResource=(r:ClientResource)=>{if(r===resource)return;setDetailNotice(null);invalidate();setResource(r);setDraft('');setSearch('');setAfter(undefined)}
 const applySearch=(value:string)=>{const next=value.trim();if(next===search&&after===undefined){refresh();return}setDetailNotice(null);invalidate();setSearch(next);setAfter(undefined)}
 const changePage=(cursor:string|undefined)=>{if(after===cursor)return;setDetailNotice(null);invalidate();setAfter(cursor)}
 const label=(r:ClientResource)=>r==='patient-directory'?w.directory:r==='appointments'?w.appointments:w.payments
 const message=(p:Phase)=>p==='loading'?w.loading:p==='auth'?w.auth:p==='unavailable'?w.unavailable:p==='error'?w.error:''
 return <main className={'pb-proof'+(dark?' pb-proof-dark':'')} lang={locale} dir={locale==='ar'?'rtl':'ltr'}>
  <header className="pb-header"><div><span className="pb-tag">Patient Book / Proof</span><h1>{w.title}</h1><p>{w.subtitle}</p></div><div className="pb-actions" aria-label={w.controls}><button type="button" onClick={()=>setLocale(v=>v==='ar'?'en':'ar')}>{w.language}</button><button type="button" aria-pressed={dark} onClick={()=>setDark(v=>!v)}>{w.theme}: {dark?w.dark:w.light}</button></div></header>
  <section className="pb-card" aria-labelledby="pb-section"><div className="pb-toolbar"><h2 id="pb-section" ref={sectionHeading} tabIndex={-1}>{label(resource)}</h2><button type="button" disabled={pending} onClick={refresh}>{w.load}</button></div>
   <div className="pb-tabs" role="group" aria-label={w.resource}>{resources.map(r=><button type="button" key={r} disabled={pending} aria-pressed={r===resource} onClick={()=>changeResource(r)}>{label(r)}</button>)}</div>
   {resource==='patient-directory'&&<form className="pb-search" onSubmit={e=>{e.preventDefault();applySearch(draft)}}><label htmlFor="pb-search">{w.search}</label><div><input id="pb-search" value={draft} maxLength={80} onChange={e=>setDraft(e.target.value)} autoComplete="off"/><button type="submit">{w.apply}</button><button type="button" onClick={()=>{setDraft('');applySearch('')}}>{w.clear}</button></div></form>}
   <div aria-live="polite" aria-atomic="true" className="pb-status">{phase!=='ready'?message(phase):page?.items.length===0?w.empty:''}{phase==='auth'&&<> <a href="/signin-with-chatgpt?return_to=%2Fpatient-book-proof">{w.signIn}</a></>}</div>
   {writeNotice&&<p role="status" className="pb-status">{actions[writeNotice]}</p>}
   {detailNotice&&<p role="status" className="pb-status">{detailNotice==='unavailable'?w.detailUnavailable:w.detailError}</p>}
   {phase==='ready'&&page&&page.items.length>0&&<ul data-pb-transient className="pb-list" aria-label={label(resource)}>{page.items.map(item=><li key={item.id}><span dir="auto">{itemText(item,locale)}</span><button type="button" disabled={pending} aria-label={`${w.open}: ${itemText(item,locale)}`} onClick={e=>void open(item.id,e.currentTarget)}>{w.open}</button></li>)}</ul>}
   {phase==='ready'&&page&&<nav data-pb-transient className="pb-actions" aria-label={locale==='ar'?'الصفحات':'Pages'}><button type="button" disabled={pending||!after} onClick={()=>changePage(undefined)}>{w.first}</button><button type="button" disabled={pending||!page.nextCursor} onClick={()=>changePage(page.nextCursor??undefined)}>{w.next}</button></nav>}
  </section>
  {detailPhase!=='idle'&&<section data-pb-transient className="pb-card" aria-labelledby="pb-detail"><div className="pb-toolbar"><h2 id="pb-detail" ref={detailHeading} tabIndex={-1}>{w.detail}</h2><button type="button" disabled={pending} onClick={dismissDetail}>{w.close}</button></div><div aria-live="polite">{detailPhase==='ready'&&detail?<p dir="auto">{itemText(detail,locale)}</p>:message(detailPhase)}</div>
   {edit&&detail?.resource==='appointments'&&<div className="pb-actions" aria-label={locale==='ar'?'تعديل الموعد':'Appointment actions'}>{pending?<p role="status">{actions.saving}</p>:confirmCancel?<><p role="status">{actions.question}</p><button type="button" onClick={()=>void mutate('cancelled')}>{actions.yes}</button><button type="button" onClick={()=>{setConfirmCancel(false);detailHeading.current?.focus()}}>{actions.no}</button></>:<>{edit.status==='scheduled'&&<button type="button" onClick={()=>void mutate('confirmed')}>{actions.confirm}</button>}{['scheduled','confirmed'].includes(edit.status)&&<button type="button" onClick={()=>{setConfirmCancel(true);detailHeading.current?.focus()}}>{actions.cancel}</button>}</>}</div>}
   </section>}
 </main>
}
