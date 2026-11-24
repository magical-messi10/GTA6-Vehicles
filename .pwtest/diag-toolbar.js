// 专项诊断：筛选激活（清除按钮出现）时，工具栏是否换行 / 高度变化 / 首卡位移
const { chromium } = require('@playwright/test');

(async () => {
  const browser = await chromium.launch();
  for (const vp of [{n:'mobile',w:375,h:812},{n:'tablet',w:768,h:1024},{n:'desktop',w:1280,h:900}]) {
    const page = await browser.newPage({ viewport: { width: vp.w, height: vp.h } });
    await page.goto('http://localhost:8765/index.html', { waitUntil: 'networkidle' });
    await page.waitForSelector('#contentRoot .lookup-card');
    await page.waitForTimeout(400);

    const snap = async (tag) => page.evaluate((tag) => {
      const tb = document.getElementById('resultToolbar');
      const meta = tb.querySelector('.result-meta');
      const tools = tb.querySelector('.result-tools');
      const first = document.querySelector('#contentRoot .lookup-card');
      const reset = document.getElementById('btnResetFilters');
      const r = (el) => { const b = el.getBoundingClientRect(); return { y: +b.y.toFixed(1), h: +b.height.toFixed(1), w: +b.width.toFixed(1), right: +b.right.toFixed(1) }; };
      return {
        tag,
        toolbarH: +tb.getBoundingClientRect().height.toFixed(1),
        meta: r(meta), tools: r(tools),
        firstCardTop: +first.getBoundingClientRect().top.toFixed(1),
        resetVisible: !reset.hidden && reset.offsetParent !== null,
        // 判断 tools 是否被挤到第二行：tools.y 明显大于 meta.y
        wrapped: tools.getBoundingClientRect().y > meta.getBoundingClientRect().y + 6,
      };
    }, tag);

    const before = await snap('无筛选');
    // 折叠状态下激活筛选：展开->选->再折叠
    await page.locator('#filterShell > summary').click();
    await page.locator('#domainTabs .filter-option').nth(1).click();
    await page.locator('#typeOptions .filter-option').nth(1).click();
    await page.locator('#filterShell > summary').click(); // 折叠回去
    await page.waitForTimeout(300);
    const after = await snap('有筛选(清除可见)');

    console.log('===', vp.n, '===');
    console.log(JSON.stringify(before));
    console.log(JSON.stringify(after));
    console.log('工具栏高度变化:', +(after.toolbarH - before.toolbarH).toFixed(1),
                '| 首卡位移:', +(after.firstCardTop - before.firstCardTop).toFixed(1),
                '| 换行:', after.wrapped);
    await page.close();
  }
  await browser.close();
})();
