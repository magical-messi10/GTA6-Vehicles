const { chromium } = require('@playwright/test');

(async () => {
  const browser = await chromium.launch();
  for (const vp of [{n:'mobile',w:375,h:812},{n:'desktop',w:1280,h:900}]) {
    const page = await browser.newPage({ viewport: { width: vp.w, height: vp.h } });
    const errs = [];
    page.on('pageerror', e => errs.push('pageerror: '+e.message));
    page.on('console', m => { if (m.type()==='error') errs.push('console: '+m.text()); });
    page.on('requestfailed', r => errs.push('reqfail: '+r.url()+' '+r.failure()?.errorText));
    await page.goto('http://localhost:8765/index.html', { waitUntil: 'networkidle' });
    await page.waitForSelector('#contentRoot .lookup-card', { timeout: 15000 }).catch(()=>{});

    const info = await page.evaluate(() => {
      const cards = document.querySelectorAll('#contentRoot .lookup-card');
      const ccs = document.querySelectorAll('#contentRoot .compare-car');
      const first = cards[0];
      const cc0 = ccs[0];
      const r = cc0 ? cc0.getBoundingClientRect() : null;
      const cs = cc0 ? getComputedStyle(cc0) : null;
      return {
        cards: cards.length,
        compareCars: ccs.length,
        firstCardHTML: first ? first.outerHTML.slice(0, 600) : null,
        cc0Rect: r ? {x:r.x,y:r.y,w:r.width,h:r.height} : null,
        cc0Display: cs ? cs.display : null,
        cc0Visibility: cs ? cs.visibility : null,
        cc0Opacity: cs ? cs.opacity : null,
        cc0Pointer: cs ? cs.pointerEvents : null,
        matchCount: document.getElementById('matchCount')?.textContent,
        viewBtns: [...document.querySelectorAll('.view-btn')].map(b=>b.dataset.view),
        displayOptionsOpen: document.getElementById('displayOptions')?.open,
        sortSelectVisible: (()=>{ const s=document.getElementById('sortFieldSelect'); if(!s) return null; const b=s.getBoundingClientRect(); return {w:b.width,h:b.height}; })(),
      };
    });
    console.log('=== '+vp.n+' ===');
    console.log(JSON.stringify(info, null, 2));
    console.log('ERRORS:', errs.slice(0,6));
    await page.close();
  }
  await browser.close();
})();
