import os as _os
ROOT=_os.path.dirname(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))).replace('\\','/')
for _d in ('shots','gshots','vshots3','vbuild'): _os.makedirs(ROOT+'/build/'+_d,exist_ok=True)
import asyncio, json, sys
from playwright.async_api import async_playwright
URL='file:///'+ROOT.lstrip('/')+'/app/assets/index.html'
def seed(lang='en'):
    import datetime as dt
    today=dt.date(2026,12,18); days=[]
    starts=[dt.date(2026,7,2),dt.date(2026,7,31),dt.date(2026,8,29),dt.date(2026,9,27),dt.date(2026,10,26),dt.date(2026,11,24)]
    for s in starts:
        for i in range(5): days.append((s+dt.timedelta(i)).isoformat())
    logs={'2026-11-25':{'flow':'heavy','sym':['cramps','backpain'],'mood':['irritable'],'prod':['pad']},
          '2026-10-27':{'flow':'medium','sym':['cramps','severe'],'mood':['sad']},'2026-12-10':{'sym':['acne'],'mood':['happy'],'note':'Feeling good'}}
    return {'profile':{'name':'Priya','lang':lang,'onboarded':True},'periodDays':days,'logs':logs}
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(**({'executable_path':_os.environ['CHROME']} if _os.environ.get('CHROME') else {}),args=['--allow-file-access-from-files'])
        ctx=await b.new_context(viewport={'width':390,'height':844},device_scale_factor=2)
        await ctx.add_init_script("Date.now=(()=>{const f=Date.now;const off=new Date('2026-12-18T10:00:00+05:30').getTime()-f();return ()=>f()+off})();const _D=Date;window.Date=class extends _D{constructor(...a){super(...(a.length?a:[_D.now()]))}static now(){return _D.now()}};")
        pg=await ctx.new_page(); errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: m.type=='error' and errs.append(m.text))
        for lang in sys.argv[1].split(','):
            await pg.goto(URL); await pg.evaluate(f"localStorage.setItem('sakhi_data',{json.dumps(json.dumps(seed(lang)))})"); await pg.reload(); await pg.wait_for_timeout(300)
            for tab in ['today','calendar','insights','settings']:
                await pg.evaluate(f"window._sakhi.setTab('{tab}')"); await pg.wait_for_timeout(150)
                await pg.screenshot(path=f'{ROOT}/build/shots/{lang}_{tab}.png',full_page=False)
            await pg.evaluate("window._sakhi.openDay(window._sakhi.dn('2026-11-25'))"); await pg.wait_for_timeout(300)
            await pg.screenshot(path=f'{ROOT}/build/shots/{lang}_day.png')
            print(lang, json.dumps(await pg.evaluate("(()=>{var a=window._sakhi.buildAlarms();return {n:a.once.length,first:a.once.slice(0,4).map(x=>[new Date(x.t).toString().slice(0,21),x.title])}})()"),ensure_ascii=False))
        # onboarding
        await pg.evaluate("localStorage.clear()"); await pg.reload(); await pg.wait_for_timeout(300)
        await pg.screenshot(path=ROOT+'/build/shots/onboard0.png')
        print('errors',errs); await b.close()
asyncio.run(main())
