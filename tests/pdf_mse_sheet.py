"""MSE interviewer sheet PDFs made by /home/claude/pdf/mk.py style printing. python3 pdf_mse_sheet.py file.pdf ... -> pages and, per page, column bottoms, footer top, page limit. Fails on text inside the footer."""
import sys, logging, pdfplumber
logging.disable(50); bad = 0
for f in sys.argv[1:]:
    pdf = pdfplumber.open(f); print(f.split('/')[-1], len(pdf.pages), 'pages')
    for i, p in enumerate(pdf.pages, 1):
        ws = p.extract_words(); foot = [w for w in ws if w['text'] == 'Pahina']
        if not foot: print('  ', i, 'no footer (runs on)'); continue
        t = foot[-1]['top']
        hit = [w['text'] for w in ws if w['bottom'] > t + .5 and w['top'] < t - 1]
        late = [w['text'] for w in ws if w['top'] > t + 4]
        cols = [round(max([w['bottom'] for w in ws if p.width*k/3 < (w['x0']+w['x1'])/2 < p.width*(k+1)/3 and w['bottom'] < t - 1] or [0])) for k in range(3)]
        bad += bool(hit or late); print('  ', i, cols, 'footer', round(t), 'limit', round(p.height - 25.5), 'OVERLAP ' + ' '.join((hit+late)[:8]) if hit or late else '')
print('MSE SHEET OK' if not bad else 'FAIL'); sys.exit(bool(bad))
