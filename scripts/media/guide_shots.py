import os as _os
ROOT=_os.path.dirname(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))).replace('\\','/')
for _d in ('shots','gshots','vshots3','vbuild'): _os.makedirs(ROOT+'/build/'+_d,exist_ok=True)
import asyncio, json, datetime as dt
from playwright.async_api import async_playwright
URL='file:///'+ROOT.lstrip('/')+'/app/assets/index.html'; O=ROOT+'/build/gshots/'
FAKE="Date.now=(()=>{const f=Date.now;const off=new Date('2026-12-18T10:00:00+05:30').getTime()-f();return ()=>f()+off})();const _D=Date;window.Date=class extends _D{constructor(...a){super(...(a.length?a:[_D.now()]))}static now(){return _D.now()}};"
def seed(extra=0):
    starts=[dt.date(2026,7,2),dt.date(2026,7,31),dt.date(2026,8,30),dt.date(2026,9,27),dt.date(2026,10,26),dt.date(2026,11,24)]
    days=[(s+dt.timedelta(i)).isoformat() for s in starts for i in range(5)]
    if extra: days+=[(dt.date(2026,12,17)+dt.timedelta(i)).isoformat() for i in range(5)]
    logs={'2026-11-25':{'flow':'heavy','sym':['cramps','backpain'],'mood':['irritable'],'prod':['pad'],'water':5,'note':'Hot water bag helped'},
          '2026-10-27':{'flow':'medium','sym':['cramps']},'2026-12-10':{'sym':['acne'],'mood':['happy']},'2026-12-02':{'mood':['calm']}}
    return {'profile':{'name':'Priya','lang':'en','onboarded':True},'periodDays':days,'logs':logs}
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(**({'executable_path':_os.environ['CHROME']} if _os.environ.get('CHROME') else {}))
        c=await b.new_context(viewport={'width':360,'height':740},device_scale_factor=2); await c.add_init_script(FAKE)
        pg=await c.new_page(); ev=pg.evaluate
        async def load(data):
            await pg.goto(URL); await ev(f"localStorage.setItem('sakhi_data',{json.dumps(json.dumps(data))})"); await pg.reload(); await pg.wait_for_timeout(300)
        # onboarding
        await pg.goto(URL); await ev("localStorage.clear()"); await pg.reload(); await pg.wait_for_timeout(300)
        await pg.screenshot(path=O+'ob1.png')
        await pg.click('[data-n=next]'); await pg.click('[data-n=next]'); await pg.click('[data-n=next]'); await pg.click('[data-n=next]'); await pg.click('[data-n=next]')
        await pg.screenshot(path=O+'ob2.png')
        await load(seed()); await pg.screenshot(path=O+'today1.png')
        await pg.evaluate("window._sakhi.setTab('calendar')"); await pg.wait_for_timeout(150); await pg.screenshot(path=O+'cal.png')
        await pg.evaluate("window._sakhi.setTab('insights')"); await pg.wait_for_timeout(150); await pg.screenshot(path=O+'ins.png')
        await pg.fill('#planDate','2027-01-21'); await pg.click('[data-act=plan]'); await pg.wait_for_timeout(100)
        el=await pg.query_selector('.card:has(#planDate)'); await el.scroll_into_view_if_needed(); await pg.evaluate("document.getElementById('view').scrollTop-=120"); await pg.wait_for_timeout(100); await pg.screenshot(path=O+'plan.png')
        await pg.evaluate("window._sakhi.setTab('settings')"); await pg.wait_for_timeout(150)
        await pg.evaluate("document.getElementById('view').scrollTop=document.querySelectorAll('.set')[2].offsetTop-8"); await pg.wait_for_timeout(100); await pg.screenshot(path=O+'rem.png')
        await pg.evaluate("window._sakhi.openDay(window._sakhi.dn('2026-11-25'))"); await pg.wait_for_timeout(300); await pg.screenshot(path=O+'day.png')
        await load(seed(1)); await pg.screenshot(path=O+'today2.png')
        await ev("(()=>{var s=window._sakhi.S();})()")
        await pg.click('#tabs [data-tab=settings]'); await pg.click('label.sw:has(#sPin)'); await pg.wait_for_timeout(200)
        for k in '12': await pg.click(f'#lock [data-k="{k}"]')
        await pg.screenshot(path=O+'pin.png')
        await b.close()
asyncio.run(main())
