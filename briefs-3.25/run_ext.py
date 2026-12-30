import asyncio, importlib.util, sys
from playwright.async_api import async_playwright
sp=importlib.util.spec_from_file_location('m','/home/claude/tl-devtools/tests/smoke_ext_immersion.py'); m=importlib.util.module_from_spec(sp); sp.loader.exec_module(m)
async def main():
    fails=[];errs=[]
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for name,vp,sch in [('desk',{'width':1280,'height':860},'light'),('phone',{'width':390,'height':844},'dark')]:
            pg=await (await b.new_context(viewport=vp,color_scheme=sch)).new_page()
            pg.on('pageerror',lambda e:errs.append(f'{name} {e}')); pg.on('console',lambda x:errs.append(f'{name} {x.text}') if x.type=='error' and 'Failed to load resource' not in x.text else None)
            await pg.goto(sys.argv[1])
            for r in m.ROUTES:
                await pg.evaluate(f"location.hash={r!r}"); await pg.wait_for_timeout(200)
                if await pg.evaluate("document.documentElement.scrollWidth > window.innerWidth"): fails.append(f'{name} {r} overflow')
                if 'went wrong' in await pg.inner_text('#view'): fails.append(f'{name} {r} error')
            await m.checks(pg,name,fails)
        await b.close()
    print('\n'.join(fails+errs) or 'EXT OK')
asyncio.run(main())
