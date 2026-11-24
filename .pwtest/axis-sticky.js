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

  const read = () => p.evaluate(() => {
    const axis = document.querySelector('#comparisonTable thead .axis-heading');
    const rowTh = document.querySelector('#comparisonTable tbody th[scope="row"]');
    const body = document.getElementById('compareModalBody');
    const tbl = document.getElementById('comparisonTable');
    const R = el => { const r = el.getBoundingClientRect(); return { x:+r.x.toFixed(0), right:+r.right.toFixed(0), w:+r.width.toFixed(0) }; };
    return {
      bodyScrollLeft: body.scrollLeft, bodyMax: body.scrollWidth - body.clientWidth,
      tblScrollLeft: tbl.scrollLeft, tblScrollW: tbl.scrollWidth, tblClientW: tbl.clientWidth,
      bodyOverflowX: getComputedStyle(body).overflowX,
      tblOverflowX: getComputedStyle(tbl).overflowX,
      axis: R(axis), axisPos: getComputedStyle(axis).position, axisLeft: getComputedStyle(axis).left,
      rowTh: rowTh ? R(rowTh) : null, rowPos: rowTh ? getComputedStyle(rowTh).position : null,
      bodyBox: R(body),
    };
  });

  console.log('滚动前:', JSON.stringify(await read(), null, 1));
  await p.evaluate(() => { const b=document.getElementById('compareModalBody'); b.scrollLeft = b.scrollWidth; });
  await p.waitForTimeout(400);
  console.log('滚动后:', JSON.stringify(await read(), null, 1));
  await b.close();
})();
