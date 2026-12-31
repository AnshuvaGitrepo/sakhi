import os as _os
ROOT=_os.path.dirname(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))).replace('\\','/')
for _d in ('shots','gshots','vshots3','vbuild'): _os.makedirs(ROOT+'/build/'+_d,exist_ok=True)
import asyncio, json, datetime as dt
from playwright.async_api import async_playwright
URL='file:///'+ROOT.lstrip('/')+'/app/assets/index.html'; O=ROOT+'/build/vshots3/'
FAKE="Date.now=(()=>{const f=Date.now;const off=new Date('2026-12-18T10:00:00+05:30').getTime()-f();return ()=>f()+off})();const _D=Date;window.Date=class extends _D{constructor(...a){super(...(a.length?a:[_D.now()]))}static now(){return _D.now()}};"
def seed(extra=0):
    starts=[dt.date(2026,7,2),dt.date(2026,7,31),dt.date(2026,8,30),dt.date(2026,9,27),dt.date(2026,10,26),dt.date(2026,11,24)]
    days=[(s+dt.timedelta(i)).isoformat() for s in starts for i in range(5)]
    logs={'2026-11-25':{'flow':'heavy','sym':['cramps','backpain']},'2026-10-27':{'flow':'medium','sym':['cramps']},'2026-12-10':{'sym':['acne'],'mood':['happy']}}
    return {'profile':{'name':'Priya','lang':'en','onboarded':True},'periodDays':days,'logs':logs}
shots=[]; n=[0]
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(**({'executable_path':_os.environ['CHROME']} if _os.environ.get('CHROME') else {}))
        c=await b.new_context(viewport={'width':360,'height':740},device_scale_factor=2); await c.add_init_script(FAKE)
        pg=await c.new_page(); ev=pg.evaluate
        async def box(sel):
            bb=await (await pg.query_selector(sel)).bounding_box(); return [ (bb['x']+bb['width']/2)*2, (bb['y']+bb['height']/2)*2 ]
        async def shot(scene, cap, tap=None, dur=3.0):
            n[0]+=1; f=f'{O}s{n[0]:02d}.jpg'; await pg.wait_for_timeout(250)
            await pg.screenshot(path=f, type='jpeg', quality=92)
            shots.append({'scene':scene,'img':f,'cap':cap,'tap':(await box(tap)) if tap else None,'dur':dur})
        async def load(data):
            await pg.goto(URL); await ev(f"localStorage.setItem('sakhi_data',{json.dumps(json.dumps(data))})"); await pg.reload(); await pg.add_style_tag(content='#toast{display:none!important}'); await pg.wait_for_timeout(300)
        # setup
        await pg.goto(URL); await ev("localStorage.clear()"); await pg.reload(); await pg.add_style_tag(content='#toast{display:none!important}')
        S='1 · First-time setup'
        await shot(S,'Open Sakhi and choose your language','#onboard [data-l=en]')
        await pg.click('#onboard [data-l=en]'); await shot(S,'Tap Next','[data-n=next]',2.2)
        await pg.click('[data-n=next]'); await pg.fill('#obName','Priya'); await shot(S,'Type your name (optional), then Next','[data-n=next]')
        await pg.click('[data-n=next]'); await pg.fill('#obLast','2026-11-24'); await shot(S,'Pick the day your last period started','#obLast')
        await pg.click('[data-n=next]'); await shot(S,'How many days it usually lasts – use + or −','[data-s=plen][data-d="1"]')
        await pg.click('[data-n=next]'); await shot(S,'Your usual cycle length. Not sure? Keep 28','[data-n=next]')
        await pg.click('[data-n=next]'); await shot(S,'Tap “Yes, remind me” and then Allow','[data-n=allowN]',3.4)
        # today
        await load(seed()); S='2 · The Today screen'
        await shot(S,'The circle shows how many days until your next period',None,3.6)
        await shot(S,'Below it: cycle day, phase and chance of pregnancy',None,3.4)
        await ev("document.getElementById('view').scrollTop=400"); await shot(S,'Scroll down for what’s coming up and a daily health tip',None,3.4)
        await ev("document.getElementById('view').scrollTop=0")
        await shot(S,'When bleeding starts, tap “Period started”','[data-act=startToday]',3.0)
        await pg.click('[data-act=startToday]'); await shot(S,'Sakhi marks your period. Tap “Period ended” on the last day','[data-act=endToday]',3.6)
        await shot(S,'Forgot to tap on the right day? Use “Another day?”','[data-act=endOther]',3.0)
        # log
        S='3 · Log your day'
        await shot(S,'Tap “Log today” to open your daily diary','[data-act=logToday]',2.6)
        await pg.click('[data-act=logToday]'); await shot(S,'Choose your flow…','#sheet [data-f=flow][data-v=medium]',2.6)
        await pg.click('#sheet [data-f=flow][data-v=medium]'); await shot(S,'…what you used – pad, cloth, cup…','#sheet [data-f=prod][data-v=pad]',2.6)
        await pg.click('#sheet [data-f=prod][data-v=pad]'); await shot(S,'…and any symptoms','#sheet [data-f=sym][data-v=cramps]',2.6)
        await pg.click('#sheet [data-f=sym][data-v=cramps]'); await pg.click('#sheet [data-f=sym][data-v=fatigue]')
        await ev("var s=document.getElementById('sheet');s.scrollTop=s.querySelector('[data-f=mood]').offsetTop-120")
        await shot(S,'Add your mood, discharge and more','#sheet [data-f=mood][data-v=calm]',2.8)
        await pg.click('#sheet [data-f=mood][data-v=calm]'); await ev("var s=document.getElementById('sheet');s.scrollTop=s.scrollHeight")
        await pg.fill('#inN','Hot water bag helped'); await shot(S,'Write a note if you like, then tap Save','#sheet [data-a=save]',3.0)
        await pg.click('#sheet [data-a=save]')
        # calendar
        S='4 · The Calendar'; await ev("window._sakhi.setTab('calendar')")
        await shot(S,'Red circles = your period days',None,3.0)
        await shot(S,'Light green = fertile days, when pregnancy is more likely',None,3.2)
        await shot(S,'Swipe or tap › to see next month','[data-act=calNext]',2.6)
        await pg.click('[data-act=calNext]')
        await shot(S,'Dashed red = predicted period · dark green = ovulation',None,3.6)
        await pg.click('[data-act=calPrev]')
        await shot(S,'Tap any date to see or edit it','[data-day="'+str((await ev("window._sakhi.dn('2026-12-10')")))+'"]',2.8)
        # insights
        S='5 · Insights'; await ev("window._sakhi.setTab('insights')")
        await shot(S,'See your average cycle and period length',None,3.2)
        await shot(S,'Health check tells you when to see a doctor',None,3.2)
        await pg.fill('#planDate','2027-01-21'); await pg.click('[data-act=plan]')
        await ev("var v=document.getElementById('view');v.scrollTop=document.getElementById('planDate').closest('.card').offsetTop-140")
        await shot(S,'Plan ahead: check if a wedding, puja or trip falls in your period','[data-act=plan]',3.8)
        await ev("var v=document.getElementById('view');v.scrollTop=v.scrollHeight"); await shot(S,'Read the tips: iron-rich foods, cramp relief, when to see a doctor',None,3.4)
        # reminders
        S='6 · Reminders'; await ev("window._sakhi.setTab('settings')")
        await ev("var v=document.getElementById('view');v.scrollTop=document.querySelectorAll('.set')[2].offsetTop-8")
        await shot(S,'Settings → Reminders: you get alerts 2 days and 1 day before','#rBefore [data-b="2"]',3.6)
        await shot(S,'Set the time you want the reminder','#rTime',2.8)
        await shot(S,'Optional: pill, pad change and daily diary reminders','label.sw:has(#rPill)',3.2)
        await ev("var v=document.getElementById('view');v.scrollTop=document.querySelector('[data-act=testNotif]')?document.querySelector('#rDiscreet').closest('.si').offsetTop-300:v.scrollTop+300")
        await shot(S,'Discreet mode hides the word “period” in notifications','label.sw:has(#rDiscreet)',3.2)
        # privacy
        S='7 · Lock & backup'
        await ev("var v=document.getElementById('view');v.scrollTop=document.querySelectorAll('.set')[3].offsetTop-60")
        await shot(S,'Turn on App lock to protect Sakhi with a PIN','label.sw:has(#sPin)',3.2)
        await pg.click('label.sw:has(#sPin)'); await pg.click('#lock [data-k="1"]'); await pg.click('#lock [data-k="2"]')
        await shot(S,'Enter a 4-digit PIN twice',None,2.8)
        await pg.click('#lock [data-k="x"]'); await pg.wait_for_timeout(200)
        await ev("var v=document.getElementById('view');v.scrollTop=document.querySelectorAll('.set')[4].offsetTop-8")
        await shot(S,'Save a backup file every month – and before changing phone','[data-act=export]',3.8)
        # app updates (1.1.0): a separate page with a mocked Android updater, showing an example newer version
        UPD_MOCK = ("""window.__upd={can:false};window.Android={loadData(){return window.__data},saveData(){},setAlarms(){},
          notificationsEnabled(){return true},requestNotificationPermission(){},testNotification(){},exportBackup(){},importBackup(){},
          appVersion(){return '1.1.0'},updCheck(){setTimeout(()=>onUpdCheck(JSON.stringify({status:'new',cur:'1.1.0',ver:'1.1.1',size:168000,
          notes:'- Faster start on older phones\\n- Small fixes and polish'})),300)},updDownload(){},updCancel(){},
          updCanInstall(){return !!window.__upd.can},updOpenSettings(){},updInstall(){}};window.__data=""" + json.dumps(json.dumps(seed())) + ';')
        c2=await b.new_context(viewport={'width':360,'height':740},device_scale_factor=2); await c2.add_init_script(FAKE); await c2.add_init_script(UPD_MOCK)
        pg=await c2.new_page(); ev=pg.evaluate
        await pg.goto(URL); await pg.add_style_tag(content='#toast{display:none!important}'); await pg.wait_for_timeout(400)
        S='8 · Update the app'; await ev("window._sakhi.setTab('settings')")
        await ev("var v=document.getElementById('view');v.scrollTop=document.querySelector('[data-act=updCheck]').closest('.set').offsetTop-60")
        await shot(S,'New in 1.1: Settings → App updates → Check for updates','[data-act=updCheck]',3.4)
        await pg.click('[data-act=updCheck]'); await pg.wait_for_timeout(700)
        await shot(S,'A new version? See what’s new, then tap Download update','#updBody [data-upd=download]',3.6)
        await pg.click('#updBody [data-upd=download]'); await ev("onUpdProgress(64,107500)")
        await shot(S,'It downloads inside the app – no website needed',None,3.0)
        await ev("onUpdReady('v1.1.1')")
        await shot(S,'Sakhi checks it: checksum, version and its own signature','#updBody [data-upd=install]',3.6)
        await pg.click('#updBody [data-upd=install]')
        await shot(S,'First time only: allow Sakhi to install its own updates','#updBody [data-upd=perm]',3.6)
        # coming back from Android's setting with the permission granted starts the install (same path as in the app)
        await ev("window.__upd.can=true;document.dispatchEvent(new Event('visibilitychange'))"); await pg.wait_for_timeout(200)
        await shot(S,'Android asks to confirm – tap Update. All your data stays',None,3.8)
        await b.close()
    json.dump(shots,open(O+'shots.json','w',encoding='utf-8'),indent=1,ensure_ascii=False); print(len(shots),'shots', sum(s['dur'] for s in shots))
asyncio.run(main())
