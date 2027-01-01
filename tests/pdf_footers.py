"""Every generated handout PDF: no body text inside the footer, footer inside the page, footer columns apart.
python3 pdf_footers.py <base url> <outdir>   -> PDF FOOTERS OK"""
import asyncio, sys, base64, io, logging, pdfplumber
from playwright.async_api import async_playwright
logging.disable(logging.ERROR)
BASE, OUT = sys.argv[1], sys.argv[2]
def audit(raw, label, fails):
    with pdfplumber.open(io.BytesIO(raw)) as pdf:
        for i, pg in enumerate(pdf.pages, 1):
            ls = pg.extract_text_lines()
            f = [l for l in ls if 'App created by' in l['text']]
            if not f: fails.append(f'{label} p{i}: no footer'); continue
            top = f[-1]['top']
            body = [w for w in pg.extract_words() if w['bottom'] > top + 1 and w['top'] < top - 1]
            if body: fails.append(f'{label} p{i}: body runs into footer: ' + ' '.join(w['text'] for w in body)[:80])
            foot = [w for w in pg.extract_words() if w['top'] >= top - 1]
            if max(w['bottom'] for w in foot) > pg.height - 2: fails.append(f'{label} p{i}: footer leaves the page')
            above = max([w['bottom'] for w in pg.extract_words() if w['bottom'] <= top + 1] or [0])
            if above > top - 1: fails.append(f'{label} p{i}: no gap above footer ({top-above:.1f})')
            for a in foot:
                for b in foot:
                    if a is not b and a['x0'] < b['x0'] < a['x1'] - 1 and abs(a['top'] - b['top']) < 4: fails.append(f'{label} p{i}: footer words overlap {a["text"]}/{b["text"]}')
        return len(pdf.pages)
async def main():
    fails = []; n = 0
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page()
        await pg.goto(BASE + '#/psych/handout'); await pg.wait_for_selector('#hoPdf'); await pg.evaluate('App.pdfKit.load().then(()=>0)')
        presets = await pg.evaluate("[...document.querySelectorAll('[data-preset]')].map((x)=>x.dataset.preset)")
        js = "(a) => new Promise((ok, no) => { setTimeout(() => no('timeout'), 90000); pdfMake.createPdf(App[a[0]](a[1])).getBase64(ok); })"
        jobs = []
        for pr in presets:
            await pg.click(f'[data-preset="{pr}"]')
            o = await pg.evaluate("JSON.parse(JSON.stringify(App.state.settings.handout || {}))")
            for paper in ('A4', 'LETTER', 'A5'):
                for size in ('small', 'large'): jobs.append((f'{pr} {paper} {size}', ['handoutDoc', {**o, 'preparedFor': 'First years, Dept. of Psychiatry', 'paper': paper, 'size': size}]))
        for t in ('panlapi', 'verbs', 'lesson', 'reading', 'dialogue', 'listening', 'drills'):
            for paper in ('A4', 'LETTER', 'A5'):
                for size in ('small', 'large'): jobs.append((f'{t} {paper} {size}', ['grammarHandoutDoc', {'topic': t, 'paper': paper, 'size': size}]))
        for label, a in jobs:
            try: raw = base64.b64decode(await pg.evaluate(js, a))
            except Exception as e: fails.append(f'{label}: {str(e)[:150]}'); continue
            if 'A5' in label or 'card' in label: open(f'{OUT}/f-{label.replace(" ","_")}.pdf', 'wb').write(raw)
            n += audit(raw, label, fails)
        await b.close()
    print(len(jobs), 'PDFs', n, 'pages'); print('\n'.join(fails[:40]) if fails else 'PDF FOOTERS OK'); print(len(fails)); sys.exit(bool(fails))
asyncio.run(main())
