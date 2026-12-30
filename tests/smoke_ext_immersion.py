# 3.25.0: Immersion page (#/immersion). Data-driven: reads window.IMMERSION, so it keeps working when the sources change.
ROUTES = ['#/immersion', '#/immersion?tab=listen', '#/immersion?tab=read', '#/immersion?tab=guide', '#/immersion?tab=captions', '#/immersion?tab=mine', '#/immersion?tab=nonsense', '#/how-to-use/immersion']

async def go(pg, h, wait=150):
    await pg.evaluate(f"App.go({h!r})"); await pg.wait_for_timeout(wait)

async def overflow(pg, fails, name, where):
    if await pg.evaluate("document.documentElement.scrollWidth > window.innerWidth"): fails.append(f'{name}: horizontal overflow on {where}')

async def checks(pg, name, fails):
    name = 'desk' if (pg.viewport_size or {}).get('width', 0) > 600 else 'phone'
    bad = lambda m: fails.append(f'{name}: immersion: {m}')
    keep = await pg.evaluate("JSON.stringify({ im: App.state.immersion || null, lv: App.state.settings.immLv || null, cc: App.state.settings.immCc || null, xp: App.state.xp, streak: App.state.streak, ts: App.state.settings.textSize })")
    await pg.route('**://*.youtube-nocookie.com/**', lambda r: r.fulfill(status=200, content_type='text/html', body='<p>stub</p>'))
    try:
        await pg.evaluate("App.state.immersion = {}; delete App.state.settings.immLv; delete App.state.settings.immCc; App.state.settings.textSize = '125'; App.applyTextSize(); App.save(); 0")
        # ---- Tabs show what the data holds, one h1, no overflow at 125%, safe links, nothing loaded from YouTube ----
        for tab in ['watch', 'listen', 'read', 'guide', 'captions']:
            await go(pg, '#/immersion?tab=' + tab); await overflow(pg, fails, name, f'immersion {tab} at 125%')
            if await pg.locator('#view h1').count() != 1: bad(f'{tab} does not have one h1')
            if await pg.locator('#view iframe').count(): bad(f'{tab} has an iframe before Play here')
            if await pg.evaluate("[...document.querySelectorAll('#imm-root a[href^=\"http\"]')].some((a) => a.target !== '_blank' || !/noopener/.test(a.rel))"): bad(f'{tab} external link without target or rel')
            if tab in ('watch', 'listen', 'read'):
                want = await pg.evaluate("(t) => { const g = new Set(IMMERSION.groups.filter((x) => x.tab === t).map((x) => x.id)); return IMMERSION.sources.filter((x) => g.has(x.g)).length; }", tab)
                if not want or await pg.locator('.imm-src').count() != want: bad(f'{tab} shows {await pg.locator(".imm-src").count()} cards, data has {want}')
        if await pg.locator('.imm-capcard').count() != await pg.evaluate("(IMMERSION.captions || []).length"): bad('caption cards')
        await go(pg, '#/immersion?tab=guide')
        gd = await pg.evaluate("(() => { const g = IMMERSION.guide || {}; return { con: (g.contrast || []).length, head: (g.contrastHead || []).length, listen: (g.listen || []).length }; })()")
        if await pg.locator('.imm-con tbody tr').count() != gd['con'] or await pg.locator('.imm-con thead th').count() != gd['head']: bad('contrast table rows or headings')
        if await pg.locator('.imm-lf').count() != gd['listen']: bad('listen-for lists')
        if gd['listen']:
            await pg.click('.imm-lf[open] [data-heard] >> nth=0'); await pg.wait_for_timeout(50)
            if await pg.evaluate("Object.keys(App.state.immersion.heard).length") != 1 or await pg.locator('.imm-heard.on').count() != 1: bad('ticking a heard word')
            await pg.click('[data-clearheard]'); await pg.wait_for_timeout(50)
            if await pg.evaluate("Object.keys(App.state.immersion.heard).length"): bad('Clear ticks')
        # ---- Level filter hides and shows ----
        await go(pg, '#/immersion?tab=watch')
        total = await pg.locator('.imm-src').count(); hid = False
        for lv in await pg.evaluate("IMMERSION.levels"):
            await pg.click(f'.imm-filters .seg [data-ilv="{lv}"]'); await pg.wait_for_timeout(40)
            want = await pg.evaluate("""(lv) => { const L = IMMERSION.levels, g = new Set(IMMERSION.groups.filter((x) => x.tab === 'watch').map((x) => x.id));
              return IMMERSION.sources.filter((x) => g.has(x.g) && (!x.lv || (L.indexOf(lv) >= L.indexOf(x.lv[0]) && L.indexOf(lv) <= L.indexOf(x.lv[1] || x.lv[0])))).map((x) => x.id).sort().join(); }""", lv)
            got = await pg.evaluate("[...document.querySelectorAll('.imm-src')].map((c) => c.dataset.src).sort().join()")
            if got != want: bad(f'level {lv} shows {got}, want {want}')
            if len(got.split(',')) < total or not got: hid = True
        if not hid: bad('no level hides any watch source')
        await pg.click('.imm-filters .seg [data-ilv="All"]'); await pg.wait_for_timeout(40)
        if await pg.locator('.imm-src').count() != total: bad('All does not show every source again')
        # ---- Star: Mine appears and survives a reload ----
        if await pg.locator('.imm-tabs a[href$="tab=mine"]').count(): bad('Mine shows with nothing starred')
        sid = await pg.evaluate("document.querySelector('.imm-src').dataset.src")
        await pg.click(f'[data-star="{sid}"]'); await pg.wait_for_timeout(50)
        if await pg.locator('.imm-tabs a[href$="tab=mine"]').count() != 1: bad('Mine does not appear after a star')
        await pg.reload(); await pg.wait_for_timeout(300); await go(pg, '#/immersion?tab=mine')
        if await pg.evaluate("[...document.querySelectorAll('.imm-src')].map((c) => c.dataset.src).join()") != sid: bad('the star did not survive a reload')
        # ---- Backup round trip keeps it ----
        if not await pg.evaluate("(id) => { App.importState(JSON.parse(JSON.stringify(App.state))); return App.state.immersion.fav.includes(id); }", sid): bad('import drops state.immersion')
        await go(pg, '#/immersion?tab=mine'); await pg.click(f'[data-star="{sid}"]'); await pg.wait_for_timeout(50)
        if await pg.locator('.imm-src').count(): bad('removing the star leaves it under Mine')
        # ---- Listening log ----
        await go(pg, '#/immersion')
        before = await pg.inner_text('#immlogsum')
        await pg.click('[data-addmin="10"]'); await pg.wait_for_timeout(40)
        if 'Today 10 min' not in await pg.inner_text('#immlogsum') or not await pg.locator('[data-undo]').is_visible(): bad('+10 min does not update the log')
        await pg.click('[data-undo]'); await pg.wait_for_timeout(40)
        if await pg.inner_text('#immlogsum') != before or await pg.locator('[data-undo]').is_visible(): bad('Undo does not revert the log')
        # ---- Look-up box ----
        await pg.fill('#immq', 'kain'); await pg.wait_for_timeout(260)
        if not await pg.evaluate("[...document.querySelectorAll('#immres .imm-hit')].some((a) => App.flat(a.querySelector('.imm-hw').textContent) === 'kain')"): bad('look-up does not find kain')
        await overflow(pg, fails, name, 'immersion look-up results')
        href = await pg.get_attribute('#immres .imm-hit >> nth=0', 'href')
        await pg.fill('#immq', 'qqzzxxw'); await pg.wait_for_timeout(260)
        if 'Nothing in this app' not in await pg.inner_text('#immres') or (await pg.evaluate("!!IMMERSION.lookup") and await pg.locator('#immres a[href*="qqzzxxw"]').count() != 1): bad('nonsense look-up does not offer the outside site')
        # an affixed form with no entry of its own shows its root word
        odd = await pg.evaluate("['pinagkakainan', 'nagsisikain', 'ipinakakain', 'magsisitulog', 'pinagtatawanan', 'naglulutuan'].find((w) => { const h = App.searchDict(w); return h.length && h.every((r) => r.why); }) || null")
        if odd:
            await pg.fill('#immq', odd); await pg.wait_for_timeout(260)
            if 'Root word:' not in await pg.inner_text('#immres') or not await pg.locator('#immres .imm-hit').count(): bad(f'no root word shown for {odd}')
        else: bad('no test word left for the root look-up')
        await pg.fill('#immq', ''); await pg.wait_for_timeout(260)
        await go(pg, href)
        if 'not found' in (await pg.inner_text('#view'))[:200].lower(): bad(f'look-up link {href} is not a page')
        # ---- Play here: one iframe, Close and leaving remove it ----
        await go(pg, '#/immersion')
        if await pg.evaluate("IMMERSION.sources.some((x) => x.kind === 'youtube' && x.yt)"):
            await pg.click('[data-play] >> nth=0'); await pg.wait_for_timeout(80)
            src = await pg.evaluate("[...document.querySelectorAll('iframe')].map((f) => f.src)")
            if len(src) != 1 or not src[0].startswith('https://www.youtube-nocookie.com/embed'): bad(f'Play here iframes {src}')
            await overflow(pg, fails, name, 'immersion player at 125%')
            await pg.click('[data-close]'); await pg.wait_for_timeout(50)
            if await pg.locator('iframe').count(): bad('Close leaves the iframe')
            await pg.click('[data-play] >> nth=0'); await pg.wait_for_timeout(80)
            if await pg.locator('iframe').count() != 1: bad('Play here does not reopen')
            await go(pg, '#/practice')
            if await pg.locator('iframe').count(): bad('leaving the page leaves the iframe')
        # ---- Ways in ----
        await go(pg, '#/practice')
        if await pg.locator('#view a[href="#/immersion"]').count() != 1: bad('no tile on Practice')
        if await pg.locator('#railBody a[href="#/immersion"]').count() != 1: bad('not in the menu')
        if not await pg.evaluate("App.searchAll('immersion').some((r) => r.route === '#/immersion')"): bad('not in the app search')
        # ---- Guide tour: every step finds its target ----
        warns = []
        onmsg = lambda m: warns.append(m.text) if '[howto]' in m.text else None
        pg.on('console', onmsg)
        n = await pg.evaluate("HOWTO.topics.find((t) => t.id === 'immersion').tour.length")
        await pg.evaluate("HowTo.start('immersion')")
        for i in range(n):
            try: await pg.wait_for_function("(i) => (document.querySelector('.hw-cap__top') || {}).innerText && document.querySelector('.hw-cap__top').innerText.includes('Step ' + i + ' ')", arg=i + 1, timeout=6000)
            except Exception: bad(f'tour step {i + 1} did not show'); break
            if 'not showing right now' in await pg.inner_text('.hw-cap'): bad(f'tour step {i + 1} has no target')
            await pg.click('.hw-cap [data-hw=next]'); await pg.wait_for_timeout(120)
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(150)
        pg.remove_listener('console', onmsg)
        if warns: bad('; '.join(warns))
    finally:
        await pg.unroute('**://*.youtube-nocookie.com/**')
        await pg.evaluate("""(k) => { k = JSON.parse(k); const s = App.state; if (k.im) s.immersion = k.im; else delete s.immersion;
          [['immLv', k.lv], ['immCc', k.cc], ['textSize', k.ts]].forEach(([n, v]) => { if (v == null) delete s.settings[n]; else s.settings[n] = v; });
          s.xp = k.xp; s.streak = k.streak; App.applyTextSize(); App.save(); App.go('#/'); }""", keep)
