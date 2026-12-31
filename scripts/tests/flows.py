import os as _os
ROOT=_os.path.dirname(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))).replace('\\','/')
for _d in ('shots','gshots','vshots3','vbuild'): _os.makedirs(ROOT+'/build/'+_d,exist_ok=True)
import asyncio, json
from playwright.async_api import async_playwright
URL='file:///'+ROOT.lstrip('/')+'/app/assets/index.html'
FAKE="Date.now=(()=>{const f=Date.now;const off=new Date('2026-12-18T10:00:00+05:30').getTime()-f();return ()=>f()+off})();const _D=Date;window.Date=class extends _D{constructor(...a){super(...(a.length?a:[_D.now()]))}static now(){return _D.now()}};"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(**({'executable_path':_os.environ['CHROME']} if _os.environ.get('CHROME') else {}))
        ctx=await b.new_context(viewport={'width':360,'height':740},device_scale_factor=2); await ctx.add_init_script(FAKE)
        pg=await ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
        ev=pg.evaluate
        # 1 onboarding
        await pg.goto(URL); await ev("localStorage.clear()"); await pg.reload(); await pg.wait_for_timeout(200)
        await pg.click('#onboard [data-l=hi]'); await pg.click('[data-n=next]')
        await pg.fill('#obName','Riya'); await pg.click('[data-n=next]')
        await pg.fill('#obLast','2026-12-05'); await pg.click('[data-n=next]')
        await pg.click('[data-s=plen][data-d="1"]'); await pg.click('[data-n=next]')   # 6 days
        for _ in range(2): await pg.click('[data-s=clen][data-d="1"]')                # 30
        await pg.click('[data-n=next]'); await pg.screenshot(path=ROOT+'/build/shots/f_ob_notif.png'); await pg.click('[data-n=allowN]')
        S=await ev("window._sakhi.S()"); M=await ev("(()=>{var m=window._sakhi.compute();return {avgC:m.avgC,avgP:m.avgP,next:window._sakhi.ds(m.nextStart),late:m.late}})()")
        print('1 onboard', S['profile']['name'], S['profile']['lang'], S['periodDays'], M)
        await pg.screenshot(path=ROOT+'/build/shots/f_after_ob.png')
        # 2 late scenario
        await ev("""(()=>{var s=window._sakhi.S();s.periodDays=['2026-10-20','2026-10-21','2026-10-22','2026-11-01'];s.profile.lang='en';localStorage.setItem('sakhi_data',JSON.stringify(s))})()""")
        await pg.reload(); await pg.wait_for_timeout(200)
        print('2 late hero:', await pg.inner_text('.hero'), '| alarms:', [ (x['title']) for x in (await ev("window._sakhi.buildAlarms()"))['once'][:3]])
        await pg.screenshot(path=ROOT+'/build/shots/f_late.png')
        # 3 start today -> in period, then end
        await pg.click('[data-act=startToday]'); await pg.wait_for_timeout(100)
        print('3 start:', (await pg.inner_text('.hero')).replace('\n',' '), await ev("window._sakhi.S().periodDays.slice(-7)"))
        await ev("window._sakhi.S().reminders.change=true"); a=await ev("window._sakhi.buildAlarms()")
        print('  change reminders:', sum(1 for x in a['once'] if 'pad' in x['title']))
        await pg.click('[data-act=endToday]'); await pg.wait_for_timeout(100)
        print('  end:', (await pg.inner_text('.hero')).replace('\n',' '), await ev("window._sakhi.S().periodDays.slice(-3)"))
        # 4 day sheet: mark new past period on Nov 20 with log & save
        await ev("window._sakhi.openDay(window._sakhi.dn('2026-11-20'))"); await pg.wait_for_timeout(100)
        await pg.click('#sheet [data-a=togglePer]'); await pg.click('#sheet [data-f=flow][data-v=heavy]'); await pg.click('#sheet [data-f=sym][data-v=cramps]')
        await pg.click('#sheet [data-a=pill]'); await pg.fill('#inN','test note'); await pg.click('#sheet [data-a=save]')
        print('4 log:', await ev("JSON.stringify(window._sakhi.S().logs['2026-11-20'])"), await ev("window._sakhi.S().periodDays.filter(d=>d.startsWith('2026-11'))"))
        # 5 plan
        await ev("window._sakhi.setTab('insights')"); await pg.fill('#planDate','2027-01-15'); await pg.click('[data-act=plan]')
        print('5 plan:', (await pg.inner_text('#planRes')).replace('\n',' '))
        # 6 pin
        await ev("window._sakhi.setTab('settings')"); await pg.click('label.sw:has(#sPin)')
        for k in '1234': await pg.click(f'#lock [data-k="{k}"]')
        await pg.wait_for_timeout(200)
        for k in '1234': await pg.click(f'#lock [data-k="{k}"]')
        await pg.wait_for_timeout(200); await pg.fill('#dlgIn','bday'); await pg.click('#dialog .btn.pri')
        await pg.reload(); await pg.wait_for_timeout(200)
        locked=await ev("!document.getElementById('lock').classList.contains('hidden')")
        for k in '1111': await pg.click(f'#lock [data-k="{k}"]')
        await pg.wait_for_timeout(250); wrong=await pg.inner_text('#pinTitle')
        for k in '1234': await pg.click(f'#lock [data-k="{k}"]')
        await pg.wait_for_timeout(250)
        print('6 pin: locked on open', locked, '| wrong msg:', wrong, '| unlocked:', await ev("document.getElementById('lock').classList.contains('hidden')"))
        # 7 import
        await ev("window.onImportResult('garbage')"); t1=await pg.inner_text('#toast')
        bk=await ev("JSON.stringify({app:'sakhi',data:{profile:{name:'Imported',lang:'bn',onboarded:true},periodDays:['2026-12-01'],logs:{}}})")
        await ev(f"window.onImportResult({json.dumps(bk)})"); await pg.wait_for_timeout(100)
        print('7 import:', t1, '|', await ev("window._sakhi.S().profile.name"), await ev("window._sakhi.S().lock.enabled"))
        # 8 back
        await ev("window._sakhi.openDay(window._sakhi.dn('2026-12-02'))"); print('8 back closes sheet:', await ev("window.appBack()"), await ev("document.getElementById('sheetWrap').classList.contains('hidden')"))
        print('errors:', errs); await b.close()
asyncio.run(main())
