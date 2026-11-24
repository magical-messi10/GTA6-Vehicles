// 移动端三车对比：能否横向滚到第 3 辆；是否存在滑动提示；表头与顶栏间距
const { chromium } = require('@playwright/test');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
  await page.goto('http://localhost:8765/index.html', { waitUntil: 'networkidle' });
  await page.waitForSelector('#contentRoot .lookup-card');

  // 数据表视图加入 3 辆
  await page.locator('.view-btn[data-view="table"]').click();
  await page.waitForSelector('#contentRoot .compare-car');
  for (let i = 0; i < 3; i++) {
    await page.locator('#contentRoot .compare-car').nth(i).scrollIntoViewIfNeeded();
    await page.locator('#contentRoot .compare-car').nth(i).click();
  }
  await page.locator('#btnOpenCompare').click();
  await page.waitForTimeout(600);

  const before = await page.evaluate(() => {
    const heads = [...document.querySelectorAll('#comparisonTable thead .vehicle-heading')];
    const rows = [...document.querySelectorAll('#comparisonTable thead th')];
    const modalHead = document.querySelector('#compareModalBackdrop .modal-head');
    const thead = document.querySelector('#comparisonTable thead tr');
    const cands = [document.getElementById('comparisonTable'), document.getElementById('compareModalBody')];
    const scroller = cands.find(el => el && el.scrollWidth > el.clientWidth + 1);
    return {
      headCount: heads.length,
      headRects: heads.map(h => { const r = h.getBoundingClientRect(); return { x: +r.x.toFixed(0), w: +r.width.toFixed(0), right: +r.right.toFixed(0) }; }),
      scrollerId: scroller ? scroller.id : null,
      scrollW: scroller ? scroller.scrollWidth : null,
      clientW: scroller ? scroller.clientWidth : null,
      theadY: thead ? +thead.getBoundingClientRect().y.toFixed(0) : null,
      modalHeadBottom: modalHead ? +modalHead.getBoundingClientRect().bottom.toFixed(0) : null,
      theadPos: getComputedStyle(rows[1] || rows[0]).position,
    };
  });
  console.log('滚动前:', JSON.stringify(before));

  // 横向滚到最右
  await page.evaluate(() => {
    for (const el of [document.getElementById('comparisonTable'), document.getElementById('compareModalBody')]) {
      if (el) el.scrollLeft = el.scrollWidth;
    }
  });
  await page.waitForTimeout(400);

  const after = await page.evaluate(() => {
    const heads = [...document.querySelectorAll('#comparisonTable thead .vehicle-heading')];
    const vp = window.innerWidth;
    return {
      headRects: heads.map(h => { const r = h.getBoundingClientRect(); return { x: +r.x.toFixed(0), right: +r.right.toFixed(0), visible: r.right > 0 && r.x < vp }; }),
      thirdVisible: (() => { const h = heads[2]; if (!h) return null; const r = h.getBoundingClientRect(); return r.right > 0 && r.x < vp; })(),
      scrollHintEl: !!document.querySelector('#compareModalBody .scroll-hint, #comparisonTable .scroll-hint, [class*="swipe"], [class*="scroll-hint"]'),
      maskImage: getComputedStyle(document.getElementById('compareModalBody')).maskImage,
    };
  });
  console.log('滚动后:', JSON.stringify(after));
  await page.screenshot({ path: 'screenshots/06-compare-mobile-scrolled.png' });

  await browser.close();
})();
