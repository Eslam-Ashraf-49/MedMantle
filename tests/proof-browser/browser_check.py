"""Local chromium smoke: run harness.mjs via node --import tsx, pass its loopback port.
Requires Python playwright and system Chromium; no remote site or real clinic data.
"""
import sys, os
from playwright.sync_api import sync_playwright, expect

port=int(sys.argv[1]); origin=f'http://127.0.0.1:{port}'
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE'),headless=True)
    page=browser.new_page(viewport={'width':1200,'height':800})
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    def browser_request(path, method='GET', payload=None):
        # Use Chromium fetch so __Host-/Secure cookies follow browser loopback semantics.
        return page.evaluate("""async ({path,method,payload})=>{const r=await fetch(path,{method,credentials:'same-origin',...(payload?{headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{})});const body=await r.text();let json=null;try{json=JSON.parse(body)}catch{};return {status:r.status,ok:r.ok,json}}""",{'path':path,'method':method,'payload':payload})
    def control(action):
        assert browser_request('/__test/control?action='+action,'POST')['ok']
    page.goto(origin)
    expect(page.get_by_role('heading',name='دفتر المرضى')).to_be_visible()
    expect(page.locator('.pb-list li')).to_have_count(10)
    expect(page.locator('main')).to_have_attribute('dir','rtl')
    assert 'FORBIDDEN' not in page.locator('main').inner_text()
    expect(page.get_by_text('Synthetic 01',exact=True)).to_be_visible()
    page.get_by_role('button',name='English',exact=True).click()
    expect(page.locator('main')).to_have_attribute('dir','ltr')
    expect(page.get_by_role('heading',name='Patient Book')).to_be_visible()
    page.get_by_role('button',name='Theme: Light').click()
    expect(page.locator('main')).to_have_class('pb-proof pb-proof-dark')
    page.get_by_role('button',name='Next',exact=True).click()
    expect(page.locator('.pb-list li')).to_have_count(1)
    expect(page.get_by_text('Synthetic 11',exact=True)).to_be_visible()
    expect(page.get_by_role('button',name='Next',exact=True)).to_be_disabled()
    expect(page.locator('#pb-section')).to_be_focused()
    page.get_by_role('button',name='First page').click()
    expect(page.locator('.pb-list li')).to_have_count(10)
    page.get_by_label('Search by name').fill('FORBIDDEN');page.get_by_role('button',name='Search',exact=True).click()
    expect(page.get_by_text('No records available.')).to_be_visible()
    page.get_by_label('Search by name').fill('Synthetic 03');page.get_by_role('button',name='Search',exact=True).click()
    expect(page.locator('.pb-list li')).to_have_count(1)
    page.get_by_role('button',name='Open: Synthetic 03').click()
    expect(page.get_by_role('heading',name='Record details')).to_be_visible()
    expect(page.locator('#pb-detail')).to_be_focused()
    expect(page.locator('.pb-card').last.get_by_text('Synthetic 03',exact=True)).to_be_visible()
    page.get_by_role('button',name='Close',exact=True).click();expect(page.get_by_role('heading',name='Record details')).to_have_count(0)
    expect(page.get_by_role('button',name='Open: Synthetic 03')).to_be_focused()
    # A detail failure remains visible even when the list itself refreshes successfully.
    control('fail-detail');page.get_by_role('button',name='Open: Synthetic 03').click();expect(page.get_by_text('Could not open the record. Please retry.')).to_be_visible();expect(page.locator('.pb-list li')).to_have_count(1);expect(page.locator('#pb-section')).to_be_focused()
    control('recover-detail');control('revoke-one');page.get_by_role('button',name='Open: Synthetic 03').click();expect(page.get_by_text('The selected record is no longer available.')).to_be_visible();expect(page.get_by_label('Search by name')).to_have_value('');expect(page.locator('.pb-list li')).to_have_count(10)
    # Backgrounding removes search data and list until reauthorization; pageshow resumes.
    page.get_by_label('Search by name').fill('Synthetic 04');page.get_by_role('button',name='Search',exact=True).click();expect(page.locator('.pb-list li')).to_have_count(1)
    page.evaluate("window.dispatchEvent(new PageTransitionEvent('pagehide', {persisted:true}))");expect(page.get_by_label('Search by name')).to_have_value('');expect(page.locator('.pb-list li')).to_have_count(0)
    page.evaluate("window.dispatchEvent(new PageTransitionEvent('pageshow', {persisted:true}))");expect(page.locator('.pb-list li')).to_have_count(10)
    # Real direct API requests with forged filters, cross-tenant IDs and unknown objects.
    resp=browser_request('/api/patient-book/operational/list?tenant=tenant-b&branch=branch-a&resource=patient-directory');assert resp['json']=={'items':[],'nextCursor':None},resp
    resp=browser_request('/api/patient-book/operational?tenant=tenant-a&branch=branch-a&resource=patient-directory&id=dir-00');assert resp['status']==404
    resp=browser_request('/api/patient-book/operational/list?tenant=tenant-a&branch=branch-a&resource=patient-directory&role=owner');assert resp['status']==400
    # Stale slow list response must not reappear after navigating to another resource.
    control('delay');page.get_by_role('button',name='Clear',exact=True).click();page.get_by_role('button',name='Appointments',exact=True).click()
    expect(page.get_by_text('2027-01-01T09:00:00Z · Confirmed',exact=True)).to_be_visible();assert 'Synthetic 03' not in page.locator('main').inner_text()
    control('fast')
    def apt_open(day,status):
        page.get_by_role('button',name=f'Open: 2027-01-0{day}T09:00:00Z · {status}').click()
        expect(page.get_by_role('heading',name='Record details')).to_be_visible()
    def audit():
        return browser_request('/__test/control?action=audit','POST')['json']['n']
    with page.expect_response(lambda r: '/appointment-status?' in r.url and r.request.method=='GET') as denied:
        apt_open(2,'Scheduled')
    assert denied.value.status==404
    # Await denied edit-state response; read allowed does not imply update.
    expect(page.get_by_role('button',name='Confirm appointment')).to_have_count(0)
    assert audit()==0
    page.get_by_role('button',name='Close',exact=True).click()
    control('grant-edit');apt_open(2,'Scheduled')
    expect(page.get_by_role('button',name='Confirm appointment')).to_be_visible()
    control('lose-reply');page.get_by_role('button',name='Confirm appointment').click()
    expect(page.get_by_role('button',name='Open: 2027-01-02T09:00:00Z · Confirmed')).to_be_visible()
    assert audit()==1 # committed once despite a lost HTTP response and retry
    apt_open(2,'Confirmed');page.get_by_role('button',name='Cancel appointment',exact=True).click()
    expect(page.get_by_text('Cancel this appointment?')).to_be_visible()
    page.get_by_role('button',name='Go back').click();assert audit()==1
    page.get_by_role('button',name='Cancel appointment',exact=True).click()
    control('revoke-edit');page.get_by_role('button',name='Yes, cancel appointment').click()
    expect(page.get_by_text('Change could not be verified. Check the current status before trying again.')).to_be_visible();assert audit()==1
    expect(page.get_by_role('button',name='Open: 2027-01-02T09:00:00Z · Confirmed')).to_be_visible()
    control('grant-edit');apt_open(2,'Confirmed');page.get_by_role('button',name='Cancel appointment',exact=True).click()
    page.get_by_role('button',name='Yes, cancel appointment').click()
    expect(page.get_by_role('button',name='Open: 2027-01-02T09:00:00Z · Cancelled')).to_be_visible();assert audit()==2
    apt_open(2,'Cancelled')
    expect(page.get_by_role('button',name='Cancel appointment',exact=True)).to_have_count(0)
    # A stale intent cannot mutate the now-cancelled item, even with another key.
    target=origin+'/api/patient-book/appointment-status?tenant=tenant-a&branch=branch-a&id=apt-02'
    r=browser_request(target,'POST',{'expectedRevision':0,'status':'confirmed','idempotencyKey':'stale-attempt-001'})
    assert r['status']==404 and audit()==2
    control('fast');page.get_by_role('button',name='Payments',exact=True).click();expect(page.get_by_text('No records available.')).to_be_visible()
    page.get_by_role('button',name='Patient directory',exact=True).click();expect(page.locator('.pb-list li')).to_have_count(10)
    # Validate mobile RTL/light again; controls remain within viewport and accessible via keyboard.
    page.get_by_role('button',name='العربية',exact=True).click();page.get_by_role('button',name='المظهر: داكن').click();page.set_viewport_size({'width':375,'height':812});expect(page.locator('main')).to_have_attribute('dir','rtl');assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.keyboard.press('Tab');assert page.evaluate('document.activeElement.tagName') in ['BUTTON','INPUT','A']
    # Subsequent real read reauthorizes; previously displayed names disappear immediately.
    control('revoke');page.get_by_role('button',name='إعادة التحقق').click();expect(page.get_by_text('لا توجد نتائج متاحة.')).to_be_visible();expect(page.locator('.pb-list li')).to_have_count(0)
    control('fail');page.get_by_role('button',name='إعادة التحقق').click();expect(page.get_by_text('تعذر تحميل السجلات. يرجى إعادة المحاولة.')).to_be_visible();expect(page.locator('.pb-list li')).to_have_count(0)
    control('recover');page.get_by_label('بحث بالاسم').fill('Synthetic 05');control('logout');page.get_by_role('button',name='إعادة التحقق').click();expect(page.get_by_text('انتهت جلسة الإثبات. يلزم إصدار جلسة اختبار جديدة.')).to_be_visible();expect(page.get_by_role('link',name='تسجيل الدخول')).to_have_count(0);expect(page.get_by_label('بحث بالاسم')).to_have_value('')
    control('login');control('disable');page.get_by_role('button',name='إعادة التحقق').click();expect(page.get_by_text('السجلات غير متاحة.')).to_be_visible()
    assert not errors,errors
    print('PASS: actual Chromium, React UI + local HTTP handlers + opaque HttpOnly test cookie + Miniflare D1; RTL/LTR, both themes, mobile, keyboard, list/search/pagination/detail, forbidden records, forged scope, stale navigation, revocation, 503, 401, proof off, focus restoration, detail error notice, search clearing and background recheck')
    browser.close()
