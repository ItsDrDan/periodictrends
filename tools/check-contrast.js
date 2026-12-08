// Contrast audit: every cell text in every trend x view, light + dark, laptop + phone (WCAG 4.5:1), plus axe.
// Run: ~/.local/node/bin/node tools/check-contrast.js   (exit code 1 on any problem)
const { chromium } = require(require('path').join(__dirname,'../../node_modules/playwright'));
const axeSrc = require('fs').readFileSync(require('path').join(__dirname,'../../node_modules/axe-core/axe.min.js'), 'utf8');
const url = 'file://' + require('path').join(__dirname,'../index.html');
(async () => {
  const b = await chromium.launch();
  let total = 0, fails = [];
  for (const scheme of ['light', 'dark']) for (const w of [1280, 375]) {
    const p = await b.newPage({ viewport: { width: w, height: 900 }, colorScheme: scheme });
    await p.goto(url); await p.waitForTimeout(300);
    for (const t of ['size', 'ie', 'ea', 'en', 'zeff', 'metal']) for (const s of ['neutral', 'cation', 'anion']) {
      const r = await p.evaluate(([t, s]) => {
        document.querySelector(`[data-t=${t}]`).click(); document.querySelector(`[data-s=${s}]`).click();
        const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
        const rgb = c => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
        const over = (f, bk, a) => f.map((v, i) => i < 3 ? v * a + bk[i] * (1 - a) : 1);
        const L = c => { const k = c.slice(0, 3).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }); return .2126 * k[0] + .7152 * k[1] + .0722 * k[2] };
        const CR = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) };
        const card = rgb(getComputedStyle(document.querySelector('.card')).backgroundColor);
        const out = [];
        // cells
        for (const c of document.querySelectorAll('#pt .cell:not(.ph)')) {
          const cs = getComputedStyle(c), op = +cs.opacity;
          let bg = rgb(cs.backgroundColor); bg = over(bg, card, bg[3]);
          const ring = c.querySelector('.ring');
          for (const el of c.querySelectorAll('.s,.v')) {
            if (getComputedStyle(el).display === 'none') continue;
            let under = bg;
            if (ring) { const rr = rgb(getComputedStyle(ring).backgroundColor); under = over(rr, bg, rr[3]); }
            const fg = over(rgb(getComputedStyle(el).color), under, 1);
            const bgEff = over(under, card, op), fgEff = over(fg, card, op);
            out.push({ what: c.dataset.e + (el.classList.contains('v') ? ' value' : ' symbol') + (ring ? ' (ring)' : ''), cr: +CR(fgEff, bgEff).toFixed(2) });
          }
        }
        return out;
      }, [t, s]);
      for (const x of r) { total++; if (x.cr < 4.5) fails.push(`${scheme} ${w}px ${t}/${s} ${x.what}: ${x.cr}`); }
    }
    // axe on a few states
    await p.addScriptTag({ content: axeSrc });
    for (const [t, s] of [['size', 'neutral'], ['ie', 'cation'], ['en', 'anion'], ['metal', 'neutral'], ['ea', 'anion']]) {
      const v = await p.evaluate(async ([t, s]) => {
        document.querySelector(`[data-t=${t}]`).click(); document.querySelector(`[data-s=${s}]`).click();
        const res = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'best-practice'] });
        return res.violations.map(v => v.id + ' x' + v.nodes.length + ': ' + v.nodes.slice(0, 6).map(n => n.target.join(' ') + (n.any[0]?.data?.contrastRatio ? ' ' + n.any[0].data.contrastRatio : '')).join(' | '));
      }, [t, s]);
      for (const x of v) fails.push(`AXE ${scheme} ${w}px ${t}/${s} ${x}`);
    }
    await p.close();
  }
  await b.close();
  const uniq = [...new Set(fails)];
  console.log(`checked ${total} cell texts; ${uniq.length} problems`);
  console.log(uniq.join("\n")); process.exitCode = uniq.length ? 1 : 0;
})();
