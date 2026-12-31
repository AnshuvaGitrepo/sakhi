# In-app update tests (v1.1.0): the update screens with a mocked Android updater, plus static checks that only
# the native updater can use the internet. Run: python scripts/tests/updates.py   (expect "N/N checks passed")
import os as _os, re, json, asyncio
ROOT = _os.path.dirname(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))).replace('\\', '/')
from playwright.async_api import async_playwright
URL = 'file:///' + ROOT.lstrip('/') + '/app/assets/index.html'
APP = ROOT + '/app'
VER = re.search(r'versionName="([^"]+)"', open(APP + '/AndroidManifest.xml', encoding='utf-8').read()).group(1)
results = []
def check(name, cond, info=''):
    results.append(bool(cond)); print(('PASS ' if cond else 'FAIL ') + name + (('  -> ' + str(info)) if not cond else ''))
def read(p): return open(p, encoding='utf-8').read()

DATA = {"v": 1, "profile": {"name": "Riya", "lang": "en", "onboarded": True}, "periodDays": ["2026-12-01", "2026-12-02", "2026-12-03"], "logs": {}}
MOCK = """window.__calls=[];window.__saved=null;window.__upd={can:false};window.Android={
 loadData(){return sessionStorage.getItem('sk')||window.__data||null},saveData(j){window.__saved=j;sessionStorage.setItem('sk',j)},setAlarms(){},notificationsEnabled(){return true},
 requestNotificationPermission(){},testNotification(){},exportBackup(){},importBackup(){},appVersion(){return '1.1.0'},
 updCheck(){__calls.push('check');setTimeout(()=>window.__fail?onUpdErr(__fail):onUpdCheck(JSON.stringify(__resp)),20)},
 updDownload(){__calls.push('download')},updCancel(){__calls.push('cancel');setTimeout(()=>onUpdErr('cancel'),10)},
 updCanInstall(){return __upd.can},updOpenSettings(){__calls.push('settings')},updInstall(){__calls.push('install')}};"""

def static_checks():
    man = read(APP + '/AndroidManifest.xml')
    perms = sorted(re.findall(r'uses-permission android:name="android\.permission\.([A-Z_]+)"', man))
    check('manifest permissions are exactly the expected set', perms == sorted(['POST_NOTIFICATIONS', 'RECEIVE_BOOT_COMPLETED', 'SCHEDULE_EXACT_ALARM', 'VIBRATE', 'INTERNET', 'REQUEST_INSTALL_PACKAGES']), perms)
    ver = re.search(r'versionName="([^"]+)"', man).group(1)
    jsver = re.search(r"var VERSION = '([^']+)'", read(APP + '/assets/app.js')).group(1)
    check('manifest and app.js versions match', ver == jsver, (ver, jsver))
    src = APP + '/src/com/anshuva/sakhi/'
    net = [f for f in _os.listdir(src) if re.search(r'HttpURLConnection|new URL\(|java\.net\.|Socket', read(src + f))]
    check('only Updater.java uses the network APIs', net == ['Updater.java'], net)
    up = read(src + 'Updater.java')
    hosts = re.search(r'HOSTS = \{([^}]*)\}', up).group(1)
    check('updater allow-list is GitHub hosts only', sorted(re.findall(r'"([^"]+)"', hosts)) == sorted(['api.github.com', 'github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com']), hosts)
    check('updater reads only Sakhi\'s own releases', 'REPO = "AnshuvaGitrepo/sakhi"' in up and '"https://api.github.com/repos/" + REPO + "/releases/latest"' in up)
    check('updater sends only a generic User-Agent', re.findall(r'setRequestProperty\("([^"]+)"', up) == ['User-Agent', 'Accept'])
    ma = read(src + 'MainActivity.java')
    check('WebView is blocked from the network', 'setBlockNetworkLoads(true)' in ma and 'shouldInterceptRequest' in ma)
    page = read(APP + '/assets/app.js') + read(APP + '/assets/index.html') + read(APP + '/assets/i18n.js')
    check('the page has no network code (fetch, XHR, sendBeacon, WebSocket)', not re.search(r'\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource', page))
    check('the page loads nothing from the web', not re.search(r'(src|href)=["\']https?://', page))

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(**({'executable_path': _os.environ['CHROME']} if _os.environ.get('CHROME') else {}))
        ctx = await b.new_context(viewport={'width': 360, 'height': 740})
        await ctx.add_init_script(MOCK + 'window.__data=' + json.dumps(json.dumps(DATA)) + ';')
        reqs = []
        ctx.on('request', lambda r: None if r.url.startswith(('file:', 'data:', 'blob:')) else reqs.append(r.url))
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        E = pg.evaluate; W = pg.wait_for_timeout
        await pg.goto(URL); await W(400)
        await E("window._sakhi.setTab('settings')"); await W(100)
        check('app shows its version in Settings', ('Version ' + VER) in await pg.inner_text('#view'))
        await E("window._sakhi.setTab('today')")
        check('weekly update check is off by default', await E("window._sakhi.S().update.auto===false"))
        await E("window._sakhi.setTab('settings')"); await W(150)
        txt = await pg.inner_text('#view')
        check('Settings shows App updates, Check for updates and Check weekly', 'App updates' in txt and 'Check for updates' in txt and 'Check weekly' in txt and ('Version ' + VER) in txt, txt[-400:])
        check('privacy line says it goes online only for updates', 'only to check for its own updates' in txt)
        await E("window.Android.updCheck=undefined;window._sakhi.checkUpdate(true)"); await W(50)
        check('without the native updater: friendly message', 'Android app' in await pg.inner_text('#toast'))
        await pg.reload(); await W(300)
        await E("window.__resp={status:'latest',cur:'1.1.0',ver:'1.1.0',notes:'',size:0};window._sakhi.checkUpdate(true)"); await W(150)
        check('up to date message', 'latest version' in await pg.inner_text('#updBody'))
        check('last check date saved', await E("!!window._sakhi.S().update.last"))
        await pg.reload(); await W(300)   # the mock keeps saved data across a reload, like the phone's data file
        check('last check date survives an app restart', await E("!!window._sakhi.S().update.last"), await E("window._sakhi.S().update"))
        await E("window._sakhi.UPD().st='idle'")
        await E("document.getElementById('sheetBg').click();window._sakhi.UPD().st='idle';window.__resp={status:'new',cur:'1.1.0',ver:'1.1.1',notes:'- Fix <img src=x onerror=window.__xss=1>\\n- **Faster** start',size:160000};window._sakhi.checkUpdate(true)"); await W(150)
        body = await pg.inner_text('#updBody')
        check('new version offered with notes and size', 'Sakhi v1.1.1' in body and 'Faster' in body and 'KB' in body and 'Download update' in body, body)
        check('release notes are escaped (no injected img)', await E("!document.querySelector('#updBody img')&&!window.__xss"))
        await pg.click('#updBody [data-upd=download]'); await E("onUpdProgress(50,80000)"); await W(50)
        check('download shows progress', '50%' in await pg.inner_text('#updBody') and await E("__calls.indexOf('download')>=0"))
        await pg.click('#updBody [data-upd=cancel]'); await W(80)
        check('download can be cancelled', await E("__calls.indexOf('cancel')>=0&&window._sakhi.UPD().st==='available'"))
        await pg.click('#updBody [data-upd=download]'); await E("onUpdReady('v1.1.1')"); await W(50)
        check('verified download offers Install', 'Install update' in await pg.inner_text('#updBody'))
        await pg.click('#updBody [data-upd=install]'); await W(50)
        check('first install asks for the one-time permission', 'Allow from this source' in await pg.inner_text('#updBody') and await E("__calls.indexOf('install')<0"))
        await pg.click('#updBody [data-upd=perm]'); await W(50)
        check('permission button opens Android setting', await E("__calls.indexOf('settings')>=0"))
        await E("__upd.can=true;Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'))"); await W(50)
        check('coming back with permission starts the install', await E("__calls.indexOf('install')>=0&&window._sakhi.UPD().st==='installing'"))
        await E("onUpdInstall('cancelled','')"); await W(50)
        check('cancelled install keeps the file ready', await E("window._sakhi.UPD().st==='ready'") and 'cancelled' in await pg.inner_text('#toast'))
        for code, word in [('hash', 'checksum'), ('sig', 'signed'), ('rate', 'hour'), ('net', 'internet'), ('host', 'unexpected')]:
            await E(f"window._sakhi.UPD().st='idle';window._sakhi.UPD().manual=true;onUpdErr('{code}')"); await W(30)
            check(f'error message for {code}', word in await pg.inner_text('#updBody'), await pg.inner_text('#updBody'))
        await E("document.getElementById('sheetBg').click();window._sakhi.UPD().st='idle';window.__fail='net';window._sakhi.checkUpdate(false)"); await W(150)
        check('automatic check stays silent on errors', await E("document.getElementById('sheetWrap').classList.contains('hidden')&&window._sakhi.UPD().st==='idle'"))
        await E("window.__fail=null;window._sakhi.S().update.lastVer='1.0.1';window._sakhi.updStartup()"); await W(1300)
        check('version after update is remembered, with an Updated message', await E("window._sakhi.S().update.lastVer") == VER and ('updated to v' + VER) in await pg.inner_text('#toast'))
        await E("window._sakhi.setTab('settings')"); await W(100)
        await pg.click('label.sw:has(#uAuto)'); await W(100)
        check('weekly check switch saves', await E("window._sakhi.S().update.auto===true") and 'Weekly update check on' in await pg.inner_text('#toast'))
        await E("var s=window._sakhi.S();s.profile.lang='hi';window._sakhi.render();window._sakhi.UPD().st='idle';window.__resp={status:'latest',cur:'1.1.0',ver:'1.1.0',notes:'',size:0};window._sakhi.checkUpdate(true)"); await W(150)
        check('Hindi texts in the update sheet and Settings', 'ऐप अपडेट' in await pg.inner_text('#sheet') and 'अपडेट देखें' in await pg.inner_text('#view'))
        await E("document.getElementById('sheetBg').click();var s=window._sakhi.S();s.profile.lang='bn';window._sakhi.render()"); await W(100)
        check('Bengali texts in Settings', 'আপডেট দেখুন' in await pg.inner_text('#view'))
        # backup date bug (fixed in 1.1.0): the date of the last backup must survive an app restart
        await E("document.getElementById('sheetBg').click();window._sakhi.S().profile.lang='en';window.onExportResult(true)"); await W(100)
        saved = await E("window._sakhi.S().lastBackup")
        await pg.reload(); await W(300); await E("window._sakhi.setTab('settings')"); await W(100)
        check('backup date survives an app restart', saved and await E("window._sakhi.S().lastBackup") == saved and 'Last backup: never' not in await pg.inner_text('#view'), (saved, await E("window._sakhi.S().lastBackup")))
        check('the page made no network requests', not reqs, reqs)
        check('no JavaScript errors', not errs, errs)
        await b.close()

static_checks()
asyncio.run(main())
print(f"\n{sum(results)}/{len(results)} checks passed")
