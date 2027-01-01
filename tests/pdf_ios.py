"""3.25.1: PDFs on iPhone. python3 pdf_ios.py <base url> <outdir>. Stubs the share sheet; checks the panel, Save, cancel, Back, and that desktop still downloads."""
import asyncio, sys
from playwright.async_api import async_playwright
BASE, OUT = sys.argv[1], sys.argv[2]
SHARE = """window.__sh=[];window.__mode='ok';
navigator.canShare=(d)=>!!(d&&d.files&&d.files.length);
navigator.share=async(d)=>{const f=d.files[0];const h=await f.slice(0,5).text();__sh.push({n:f.name,t:f.type,s:f.size,h,active:navigator.userActivation?navigator.userActivation.isActive:null});
 if(__mode==='cancel')throw new DOMException('x','AbortError');if(__mode==='fail')throw new DOMException('x','NotAllowedError');};"""
NOSHARE = "navigator.canShare=undefined;navigator.share=undefined;"
STAND = "Object.defineProperty(navigator,'standalone',{value:true});"
PAGES = [('#/psych/handout','#hoPdf'),('#/affixes/handout','#ghPdf'),('#/lessons/handout','#ghPdf'),('#/reading/handout','#ghPdf'),('#/verbs/handout','#ghPdf'),('#/drills/handout','#ghPdf'),('#/psych/mse-sheet','#msPdf')]
async def main():
    fails = []
    async with async_playwright() as p:
        b = await p.chromium.launch()
        async def ctx(dev, *inits, **kw):
            c = await b.new_context(**{**dev, **kw}, accept_downloads=True, service_workers='block')
            for i in inits: await c.add_init_script(i)
            pg = await c.new_page(); pg.on('pageerror', lambda e: fails.append('JS ' + str(e)))
            return pg
        iph = {k: v for k, v in p.devices['iPhone 14 Pro Max'].items() if k != 'default_browser_type'}
        for scheme in ('light', 'dark'):
            pg = await ctx(iph, STAND, SHARE, color_scheme=scheme)
            dl = []; pg.on('download', lambda d: dl.append(d))
            for h, btn in PAGES:
                await pg.goto(BASE + h); await pg.wait_for_timeout(500)
                if not await pg.locator(btn).count(): fails.append(f'{h}: no {btn}'); continue
                n = await pg.evaluate('__sh.length')
                await pg.tap(btn); await pg.wait_for_selector('.pdfsave[open]', timeout=90000)
                if h == PAGES[0][0]:
                    await pg.screenshot(path=f'{OUT}/panel-{scheme}.png')
                    for mode in ('cancel', 'fail'):
                        await pg.evaluate(f"__mode='{mode}';0"); await pg.tap('[data-save]'); await pg.wait_for_timeout(150)
                        if not await pg.locator('.pdfsave[open]').count(): fails.append(mode + ' closed the panel')
                        t = await pg.locator('.pdfsave__e').inner_text()
                        if bool(t) != (mode == 'fail'): fails.append(f'{mode}: message {t!r}')
                    await pg.evaluate("__mode='ok';0")
                await pg.tap('[data-save]'); await pg.wait_for_timeout(200)
                s = (await pg.evaluate('__sh'))[-1]
                if s['h'] != '%PDF-' or s['t'] != 'application/pdf' or s['active'] is False: fails.append(f'{h}: {s}')
                print(scheme, h, s)
                if await pg.locator('.pdfsave').count(): fails.append(h + ': panel left open')
                if h.endswith('mse-sheet') or h == PAGES[0][0]:
                    await pg.tap(btn); await pg.wait_for_selector('.pdfsave[open]'); await pg.tap('[data-close]')
                    if await pg.locator('.pdfsave').count() or h not in pg.url or not await pg.locator(btn).is_enabled(): fails.append(h + ': Back to the app')
            if dl: fails.append('iPhone started a download')
        pg = await ctx(iph, STAND, NOSHARE); await pg.goto(BASE + '#/psych/mse-sheet'); await pg.tap('#msPdf'); await pg.wait_for_selector('.pdfsave[open]')
        if await pg.locator('[data-save]').count(): fails.append('no share, standalone: should only offer Back')
        pg = await ctx(iph, NOSHARE); await pg.goto(BASE + '#/psych/mse-sheet'); await pg.tap('#msPdf'); await pg.wait_for_selector('.pdfsave[open]')
        async with pg.expect_download() as d: await pg.tap('[data-save]')
        print('safari tab', (await d.value).suggested_filename)
        pg = await ctx({'viewport': {'width': 1280, 'height': 900}})
        for h, btn in (PAGES[0], PAGES[1], PAGES[-1]):
            await pg.goto(BASE + h)
            async with pg.expect_download(timeout=90000) as d: await pg.click(btn)
            print('desktop', (await d.value).suggested_filename)
            if await pg.locator('.pdfsave').count(): fails.append('panel on desktop')
        await b.close()
    print('\n'.join(fails) if fails else 'PDF IOS OK'); sys.exit(bool(fails))
asyncio.run(main())
