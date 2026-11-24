const { chromium } = require('@playwright/test');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 3 });
  await p.goto('http://localhost:8765/index.html', { waitUntil: 'networkidle' });
  await p.waitForSelector('#contentRoot .lookup-card');
  await p.locator('.view-btn[data-view="table"]').click();
  await p.waitForSelector('#contentRoot .compare-car');
  for (let i=0;i<3;i++){ await p.locator('#contentRoot .compare-car').nth(i).scrollIntoViewIfNeeded(); await p.locator('#contentRoot .compare-car').nth(i).click(); }
  await p.locator('#btnOpenCompare').click();
  await p.waitForTimeout(700);
  await p.evaluate(() => { const b=document.getElementById('compareModalBody'); b.scrollLeft = b.scrollWidth; });
  await p.waitForTimeout(500);
  await p.screenshot({ path: 'screenshots/crop-left-mobile.png', clip: { x: 0, y: 180, width: 200, height: 380 } });
  await b.close();
})();
