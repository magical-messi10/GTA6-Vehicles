const { chromium } = require('@playwright/test');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 375, height: 812 } });
  await p.goto('http://localhost:8765/index.html', { waitUntil: 'networkidle' });
  await p.waitForSelector('#contentRoot .lookup-card');
  await p.locator('.view-btn[data-view="table"]').click();
  await p.waitForSelector('#contentRoot .compare-car');
  for (let i=0;i<3;i++){ await p.locator('#contentRoot .compare-car').nth(i).scrollIntoViewIfNeeded(); await p.locator('#contentRoot .compare-car').nth(i).click(); }
  await p.locator('#btnOpenCompare').click();
  await p.waitForTimeout(500);
  const r = await p.evaluate(() => {
    const els = [...document.querySelectorAll('#compareModalBody [class*="scroll-hint"], #comparisonTable [class*="scroll-hint"], #compareModalBody [class*="swipe"], #comparisonTable [class*="hint"]')];
    return els.map(e => ({ cls: e.className, tag: e.tagName, text: (e.textContent||'').trim().slice(0,40), vis: e.offsetParent !== null, rect: (()=>{const b=e.getBoundingClientRect();return {w:+b.width.toFixed(0),h:+b.height.toFixed(0)};})() }));
  });
  console.log(JSON.stringify(r, null, 2));
  await b.close();
})();
