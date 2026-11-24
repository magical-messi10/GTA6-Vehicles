const { chromium } = require('@playwright/test');
(async () => {
  const b = await chromium.launch();
  for (const vp of [{n:'mobile',w:375,h:812},{n:'tablet',w:768,h:1024}]) {
    const p = await b.newPage({ viewport: { width: vp.w, height: vp.h } });
    await p.goto('http://localhost:8765/index.html', { waitUntil: 'networkidle' });
    await p.waitForSelector('#contentRoot .lookup-card');
    await p.locator('.view-btn[data-view="table"]').click();
    await p.waitForSelector('#contentRoot .compare-car');
    for (let i=0;i<3;i++){ await p.locator('#contentRoot .compare-car').nth(i).scrollIntoViewIfNeeded(); await p.locator('#contentRoot .compare-car').nth(i).click(); }
    await p.locator('#btnOpenCompare').click();
    await p.waitForTimeout(600);
    // 仅滚动真正的滚动容器，避免破坏 sticky
    await p.evaluate(() => { const b=document.getElementById('compareModalBody'); b.scrollLeft = b.scrollWidth; });
    await p.waitForTimeout(400);
    await p.screenshot({ path: `screenshots/06-compare-${vp.n}-scrolled-right.png` });
    // 纵向滚到底
    await p.evaluate(() => { const b=document.getElementById('compareModalBody'); b.scrollTop = b.scrollHeight; });
    await p.waitForTimeout(400);
    await p.screenshot({ path: `screenshots/07-compare-${vp.n}-scrolled-bottom.png` });
    await p.close();
    console.log('done', vp.n);
  }
  await b.close();
})();
