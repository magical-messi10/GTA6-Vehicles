// 对照：newPage 与 setViewportSize 两种方式在 375px 下的工具栏布局差异
const { chromium } = require('@playwright/test');

(async () => {
  const browser = await chromium.launch();

  const probePage = async (page, label) => {
    await page.goto('http://localhost:8765/index.html', { waitUntil: 'networkidle' });
    await page.waitForSelector('#contentRoot .lookup-card');
    await page.waitForTimeout(500);
    const m = await page.evaluate(() => {
      const tb = document.getElementById('resultToolbar');
      const meta = tb.querySelector('.result-meta');
      const tools = tb.querySelector('.result-tools');
      return {
        innerW: window.innerWidth,
        clientW: document.documentElement.clientWidth,
        scrollbar: window.innerWidth - document.documentElement.clientWidth,
        tbH: +tb.getBoundingClientRect().height.toFixed(1),
        metaY: +meta.getBoundingClientRect().y.toFixed(1),
        toolsY: +tools.getBoundingClientRect().y.toFixed(1),
        toolsW: +tools.getBoundingClientRect().width.toFixed(1),
        wrapped: tools.getBoundingClientRect().y > meta.getBoundingClientRect().y + 6,
        fontLoaded: document.fonts.status,
      };
    });
    console.log(label, JSON.stringify(m));
  };

  // 方式 1：newPage 指定 viewport
  const p1 = await browser.newPage({ viewport: { width: 375, height: 812 } });
  await probePage(p1, 'A newPage(375)      ');
  await p1.close();

  // 方式 2：默认 context + setViewportSize
  const ctx = await browser.newContext();
  const p2 = await ctx.newPage();
  await p2.setViewportSize({ width: 375, height: 812 });
  await probePage(p2, 'B setViewportSize   ');
  await p2.close();
  await ctx.close();

  // 方式 3：newPage 再 setViewportSize（完全复刻测试）
  const p3 = await browser.newPage();
  await p3.setViewportSize({ width: 375, height: 812 });
  await probePage(p3, 'C newPage+setVS     ');
  await p3.close();

  await browser.close();
})();
