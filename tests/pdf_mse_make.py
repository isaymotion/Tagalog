import asyncio,sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); 
        for vp in ((1280,900),(430,932)):
          pg=await b.new_page(viewport={'width':vp[0],'height':vp[1]})
          for en in (0,1):
            await pg.goto('http://localhost:8765/index.html#/psych/mse-sheet'); await pg.wait_for_selector('#msEn')
            await pg.set_checked('#msEn',bool(en)); await pg.wait_for_timeout(300)
            for f in ('A4','Letter'):
                await pg.pdf(path=f'{sys.argv[2]}/{sys.argv[1]}-{vp[0]}-{en}-{f}.pdf',format=f,print_background=True)
        await b.close()
asyncio.run(main())
