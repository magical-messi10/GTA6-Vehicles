// 截图采集：三视口主界面 + 详情 + 对比 + 双皮肤，用于验收留证
const { chromium } = require('@playwright/test');
const fs = require('fs');
const path = require('path');

const BASE = 'http://localhost:8765';
const OUT = path.join(__dirname, 'screenshots');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();

  const shots = [
    { name: 'desktop', w: 1280, h: 900 },
    { name: 'tablet', w: 768, h: 1024 },
    { name: 'mobile', w: 375, h: 812 },
  ];

  for (const s of shots) {
    const page = await browser.newPage({ viewport: { width: s.w, height: s.h } });
    await page.goto(BASE + '/index.html', { waitUntil: 'networkidle' });
    await page.waitForSelector('#contentRoot .lookup-card');
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT, `01-home-${s.name}.png`) });

    // 详情抽屉
    await page.locator('#contentRoot .result-card-main').first().click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, `02-detail-${s.name}.png`) });
    await page.locator('#btnCloseDrawer').click();
    await page.waitForTimeout(500);

    // 对比：数据表视图加入 3 辆
    await page.locator('.view-btn[data-view="table"]').click();
    await page.waitForSelector('#contentRoot .compare-car');
    for (let i = 0; i < 3; i++) {
      await page.locator('#contentRoot .compare-car').nth(i).scrollIntoViewIfNeeded();
      await page.locator('#contentRoot .compare-car').nth(i).click();
    }
    await page.locator('#btnOpenCompare').click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(OUT, `03-compare-${s.name}.png`) });
    await page.locator('#btnCloseCompareModal').click();
    await page.waitForTimeout(400);

    // 霓虹日落皮肤
    await page.locator('#skinPicker summary').click();
    await page.locator('#skinPicker input[value="sunset"]').check();
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, `04-sunset-${s.name}.png`) });

    // 霓虹日落下的对比页
    await page.locator('#btnOpenCompare').click();
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, `05-sunset-compare-${s.name}.png`) });

    await page.close();
    console.log('done', s.name);
  }

  await browser.close();
})();
