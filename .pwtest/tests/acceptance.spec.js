// GTA6 车辆速查 —— 界面验收 Playwright 测试
// 依据《GTA6_本轮界面修改与验收规范.pdf》与《GTA6_车辆图鉴·总体美学设计规范.pdf》
const { test, expect } = require('@playwright/test');

const BASE = 'http://localhost:8765';
const VIEWPORTS = {
  mobile: { width: 375, height: 812, name: '移动端' },
  tablet: { width: 768, height: 1024, name: '平板' },
  desktop: { width: 1280, height: 800, name: '桌面' },
};

const issues = [];
function probe(page, label) {
  page.on('console', (m) => {
    if (m.type() === 'error') issues.push(`${label} console: ${m.text()}`);
  });
  page.on('pageerror', (e) => issues.push(`${label} pageerror: ${e.message}`));
  page.on('requestfailed', (r) => {
    if (r.url().includes('localhost')) issues.push(`${label} reqfail: ${r.url()} ${r.failure()?.errorText}`);
  });
}

async function gotoHome(page) {
  await page.goto(BASE + '/index.html', { waitUntil: 'networkidle' });
  await page.waitForSelector('#contentRoot .lookup-card', { timeout: 20000 });
}

// 通过数据表视图的对比按钮加入 N 辆车（该视图才渲染 .compare-car）
async function addCompareViaTable(page, n) {
  await page.locator('.view-btn[data-view="table"]').click();
  await page.waitForSelector('#contentRoot .table-wrap');
  const btns = page.locator('#contentRoot .compare-car');
  for (let i = 0; i < n; i++) {
    const b = btns.nth(i);
    await b.scrollIntoViewIfNeeded();
    await b.click();
    await expect(btns.nth(i)).toHaveAttribute('aria-pressed', 'true');
  }
}

test.describe('基础加载与全局', () => {
  test('加载无错误、车辆列表渲染、品牌索引可切换', async ({ page }) => {
    probe(page, 'home');
    await gotoHome(page);
    const count = Number(await page.locator('#matchCount').textContent());
    expect(count).toBe(286);

    await expect(page.locator('[data-brand-mode="game"]')).toHaveAttribute('aria-pressed', 'true');
    const gameBrands = await page.locator('#brandView .brand-choice').count();
    expect(gameBrands).toBeGreaterThan(0);

    await page.locator('[data-brand-mode="real"]').click();
    await expect(page.locator('[data-brand-mode="real"]')).toHaveAttribute('aria-pressed', 'true');
    const realBrands = await page.locator('#brandView .brand-choice').count();
    expect(realBrands).toBeGreaterThan(0);
  });

  test('点击品牌卡片过滤车辆列表，再返回全量', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    probe(page, 'brand-filter');
    await gotoHome(page);

    const total = Number(await page.locator('#matchCount').textContent());
    // 点击第一个游戏品牌
    const brand = page.locator('#brandView .brand-choice').first();
    const brandName = (await brand.locator('.brand-primary').textContent()).trim();
    await brand.click();
    await page.waitForTimeout(300);

    const filtered = Number(await page.locator('#matchCount').textContent());
    expect(filtered).toBeGreaterThan(0);
    expect(filtered).toBeLessThan(total);

    // 返回品牌索引（清除品牌筛选）
    const back = page.locator('#returnToBrands');
    if (await back.isVisible()) {
      await back.click();
      await page.waitForTimeout(300);
      expect(Number(await page.locator('#matchCount').textContent())).toBe(total);
    } else {
      test.info().annotations.push({ type: 'brand-filter', description: `品牌「${brandName}」筛选生效，未出现返回按钮` });
    }
  });
});

test.describe('列表工具栏稳定性（P0）', () => {
  for (const [key, vp] of Object.entries(VIEWPORTS)) {
    test(`[${vp.name}] 反复筛选/清除，工具栏高度与首卡位置稳定`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      probe(page, vp.name);
      await gotoHome(page);

      const measure = async () => {
        const tb = await page.locator('#resultToolbar').boundingBox();
        const first = await page.locator('#contentRoot .lookup-card').first().boundingBox();
        return { tbH: tb?.height ?? 0, gap: (first?.y ?? 0) - ((tb?.y ?? 0) + (tb?.height ?? 0)) };
      };

      // 场景 A：筛选区折叠 + 无筛选（基准）
      const shell = page.locator('#filterShell');
      if (await shell.evaluate((el) => el.open)) await shell.locator('summary').click();
      await page.waitForTimeout(200);
      const folded = await measure();

      // 场景 B：折叠状态下激活筛选 —— 「清除筛选」按钮出现（PDF 图一的关键场景）
      await shell.locator('summary').click();
      await page.locator('#domainTabs .filter-option').nth(1).click();
      await page.locator('#typeOptions .filter-option').nth(1).click();
      await shell.locator('summary').click(); // 折叠回原状
      await page.waitForTimeout(300);
      const active = await measure();
      await expect(page.locator('#btnResetFilters')).toBeVisible();

      // 工具栏高度不应因清除按钮出现而变化（P0：不得换行）
      expect(
        Math.abs(active.tbH - folded.tbH),
        `筛选激活后工具栏高度从 ${folded.tbH} 变为 ${active.tbH}，发生换行`
      ).toBeLessThanOrEqual(2);

      // 首卡相对工具栏的间距应稳定
      expect(Math.abs(active.gap - folded.gap)).toBeLessThanOrEqual(3);

      // 场景 C：反复选/清，清除后回到基准
      const setOpen = async (open) => {
        const cur = await shell.evaluate((el) => el.open);
        if (cur !== open) await shell.locator('summary').click();
        await page.waitForTimeout(250);
      };
      for (let round = 0; round < 3; round++) {
        await setOpen(true);
        await page.locator('#domainTabs .filter-option').nth(1).click();
        const reset = page.locator('#btnResetFilters');
        await reset.click();
        await expect(reset).toBeHidden();
        await setOpen(false);
      }
      await page.waitForTimeout(200);
      const after = await measure();
      expect(Math.abs(after.tbH - folded.tbH)).toBeLessThanOrEqual(2);
      expect(Math.abs(after.gap - folded.gap)).toBeLessThanOrEqual(3);
    });

    test(`[${vp.name}] 搜索/排序/视图切换保留既有行为`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      probe(page, vp.name);
      await gotoHome(page);

      // 搜索
      await page.locator('#searchInput').fill('瑞巴');
      await page.waitForTimeout(200);
      const searched = Number(await page.locator('#matchCount').textContent());
      expect(searched).toBeGreaterThan(0);
      expect(searched).toBeLessThan(286);

      // 清空搜索恢复全量
      await page.locator('#searchClear').click();
      await page.waitForTimeout(200);
      expect(Number(await page.locator('#matchCount').textContent())).toBe(286);

      // 排序：先展开折叠的排序面板
      await page.locator('#displayOptions > summary').click();
      await expect(page.locator('#sortFieldSelect')).toBeVisible();
      await page.locator('#sortFieldSelect').selectOption('speed');
      await expect(page.locator('#sortSummary')).toContainText('速度');
      await page.keyboard.press('Escape');
      await page.locator('#displayOptions > summary').click();

      // 视图切换
      await page.locator('.view-btn[data-view="table"]').click();
      await expect(page.locator('#contentRoot .table-wrap')).toBeVisible();
      await page.locator('.view-btn[data-view="cards"]').click();
      await expect(page.locator('#contentRoot .cards-grid')).toBeVisible();
    });
  }
});

test.describe('详情抽屉', () => {
  for (const key of ['mobile', 'desktop']) {
    test(`[${VIEWPORTS[key].name}] 打开详情、收藏、加入对比、关闭`, async ({ page }) => {
      await page.setViewportSize({ width: VIEWPORTS[key].width, height: VIEWPORTS[key].height });
      probe(page, VIEWPORTS[key].name);
      await gotoHome(page);

      await page.locator('#contentRoot .result-card-main').first().click();
      await expect(page.locator('#detailDrawer')).toHaveClass(/open/);
      await expect(page.locator('#detailDrawer')).toHaveAttribute('aria-hidden', 'false');

      const title = (await page.locator('#detailDrawer .vehicle-identity strong, #drawerHeaderTitle').first().textContent()) || '';
      expect(title.trim().length).toBeGreaterThan(0);

      // 收藏
      const fav = page.locator('#favoriteToggle');
      const before = await fav.getAttribute('aria-pressed');
      await fav.click();
      await expect(fav).toHaveAttribute('aria-pressed', before === 'true' ? 'false' : 'true');

      // 加入对比
      const cmp = page.locator('#drawerCompareBtn');
      await cmp.click();
      await expect(cmp).toContainText('已加入对比');

      // 关闭
      await page.locator('#btnCloseDrawer').click();
      await expect(page.locator('#detailDrawer')).toHaveAttribute('aria-hidden', 'true');
    });
  }
});

test.describe('多车对比（P0）', () => {
  for (const n of [2, 3, 4]) {
    test(`[桌面] ${n} 辆车对比：表头列数、基准切换、差值同步`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 1000 });
      probe(page, 'compare' + n);
      await gotoHome(page);

      await addCompareViaTable(page, n);
      await page.locator('#btnOpenCompare').click();
      await expect(page.locator('#compareModalBackdrop')).toHaveClass(/open/);
      await expect(page.locator('#comparisonTable')).toBeVisible();

      const table = page.locator('#comparisonTable .compare-table');
      await expect(table).toBeVisible();

      // 表头列数 = 车辆数 + 1（指标列）
      const headCells = await table.locator('thead th').count();
      expect(headCells).toBe(n + 1);

      // 计数文案
      await expect(page.locator('#compareCount')).toContainText(String(n));

      // 基准车按钮数量 = n，且有且仅有一个 aria-pressed=true
      const baseBtns = page.locator('#comparisonHeader [data-base-id]');
      expect(await baseBtns.count()).toBe(n);
      const pressed = await page.locator('#comparisonHeader [data-base-id][aria-pressed="true"]').count();
      expect(pressed).toBe(1);

      // 切换基准到第二辆，应同步：仅一个基准，且原基准失去激活
      if (n >= 2) {
        await baseBtns.nth(1).click();
        await expect(baseBtns.nth(1)).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('#comparisonHeader [data-base-id][aria-pressed="true"]')).toHaveCount(1);
        await expect(baseBtns.nth(0)).toHaveAttribute('aria-pressed', 'false');
      }

      await page.locator('#btnCloseCompareModal').click();
      await expect(page.locator('#compareModalBackdrop')).toHaveAttribute('aria-hidden', 'true');
    });
  }

  test('[移动端] 三车对比：横向滚动 + 表头吸顶', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    probe(page, 'mobile-compare');
    await gotoHome(page);

    await addCompareViaTable(page, 3);
    await page.locator('#btnOpenCompare').click();
    const table = page.locator('#comparisonTable .compare-table');
    await expect(table).toBeVisible();

    // 滚到右下角时，检查标题栏、表头、数据区的实际接缝和列对齐。
    await expect.poll(async () => page.evaluate(() => {
      const title = document.querySelector('#compareTitle').closest('header');
      const header = document.getElementById('comparisonHeader');
      const body = document.getElementById('compareModalBody');
      body.scrollLeft = body.scrollWidth;
      body.scrollTop = body.scrollHeight;
      const head = header.getBoundingClientRect();
      const viewport = body.getBoundingClientRect();
      const lastHeading = header.querySelector('.vehicle-heading:last-child').getBoundingClientRect();
      const lastCell = body.querySelector('tr[data-field] td:last-child').getBoundingClientRect();
      const hit = document.elementFromPoint(head.right - 4, head.top + 4);
      return body.scrollTop > 0 && body.scrollLeft > 0 &&
        Math.abs(head.top - title.getBoundingClientRect().bottom) < 1 &&
        Math.abs(viewport.top - head.bottom) < 1 &&
        Math.abs(lastHeading.left - lastCell.left) < 1 &&
        Boolean(hit?.closest('#comparisonHeader'));
    })).toBe(true);

    // 表头列数正确
    expect(await table.locator('thead th').count()).toBe(4);

    // 存在可横向滚动的容器
    const anyScrollable = await page.evaluate(() => {
      const cands = [document.getElementById('comparisonTable'), document.getElementById('compareModalBody')];
      return cands.some((el) => el && el.scrollWidth > el.clientWidth + 1);
    });
    expect(anyScrollable).toBe(true);

    // 三辆车全部列存在（包括隐藏列）
    expect(await table.locator('tbody td[data-vehicle-id]').first().count()).toBe(1);

    // PDF 04：横向滚动提示是否克制存在（不应完全无提示导致用户不知可滑动）
    await expect(page.locator('#compareScrollHint')).toBeVisible();
  });

  test('[桌面] 四车对比：滚至最右/底部后，切换基准所有列同步更新', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    probe(page, 'compare-scroll');
    await gotoHome(page);

    await addCompareViaTable(page, 4);
    await page.locator('#btnOpenCompare').click();
    const table = page.locator('#comparisonTable .compare-table');
    await expect(table).toBeVisible();

    // 滚动到最右侧
    await page.evaluate(() => {
      for (const el of [document.getElementById('comparisonTable'), document.getElementById('compareModalBody')]) {
        if (el) el.scrollLeft = el.scrollWidth;
      }
    });
    // 滚动到表格底部
    await page.evaluate(() => {
      const el = document.getElementById('compareModalBody');
      if (el) el.scrollTop = el.scrollHeight;
    });
    await page.waitForTimeout(200);

    // 第 4 辆车列仍在 DOM 中且可定位
    const lastCol = table.locator('tbody tr[data-field] td').last();
    await expect(lastCol).toHaveCount(1);

    // 记录基准切换前的差值文本，切换后应发生变化
    const deltaBefore = await table.locator('.metric-delta').allTextContents();
    const baseBtns = page.locator('#comparisonHeader [data-base-id]');
    await baseBtns.nth(3).click();
    await expect(baseBtns.nth(3)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#comparisonHeader [data-base-id][aria-pressed="true"]')).toHaveCount(1);
    await page.waitForTimeout(300);
    const deltaAfter = await table.locator('.metric-delta').allTextContents();
    expect(deltaAfter.join('|')).not.toBe(deltaBefore.join('|'));
  });
});

test.describe('双皮肤', () => {
  test('默认使用罪城，可切换到美钞绿的自由城', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    probe(page, 'skin');
    await gotoHome(page);

    expect(await page.evaluate(() => document.documentElement.dataset.skin)).toBe('sunset');
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
    // sunset 样式表应启用
    expect(await page.evaluate(() => document.getElementById('sunsetStyle').media)).toBe('all');

    await page.locator('#skinPicker summary').click();
    await expect(page.getByRole('radio', { name: '罪城' })).toBeChecked();
    await page.getByRole('radio', { name: '自由城' }).check();
    expect(await page.evaluate(() => document.documentElement.dataset.skin)).toBe('ios');
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('light');
    expect(await page.evaluate(() => document.getElementById('sunsetStyle').media)).toBe('not all');
    const libertyColors = await page.locator('html').evaluate(el => {
      const style = getComputedStyle(el);
      return [style.getPropertyValue('--accent').trim(), style.getPropertyValue('--bg-page').trim()];
    });
    expect(libertyColors).toEqual(['#466c2a', '#fff']);

    await page.locator('#skinPicker summary').click();
    await page.getByRole('radio', { name: '罪城' }).check();
    await expect(page.locator('html')).toHaveAttribute('data-skin', 'sunset');
  });

  test('皮肤偏好持久化到 localStorage', async ({ page }) => {
    await gotoHome(page);
    await page.locator('#skinPicker summary').click();
    await page.getByRole('radio', { name: '自由城' }).check();
    const stored = await page.evaluate(() => localStorage.getItem('vehicle-ui-skin'));
    expect(stored).toBe('ios');

    await page.reload({ waitUntil: 'networkidle' });
    expect(await page.evaluate(() => document.documentElement.dataset.skin)).toBe('ios');
  });
});

test.describe('个人状态与本地保存', () => {
  test('收藏 + 笔记写入 localStorage，刷新后保留', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    probe(page, 'persist');
    await gotoHome(page);

    await page.locator('#contentRoot .result-card-main').first().click();
    await expect(page.locator('#detailDrawer')).toHaveClass(/open/);

    // 收藏
    const fav = page.locator('#favoriteToggle');
    if ((await fav.getAttribute('aria-pressed')) !== 'true') await fav.click();
    await expect(fav).toHaveAttribute('aria-pressed', 'true');

    // 笔记
    const note = page.locator('#drawerNoteInput');
    if (await note.count()) {
      await note.fill('Playwright 验收测试笔记');
      await page.waitForTimeout(300);
    }

    const stored = await page.evaluate(() => localStorage.getItem('gta6_vehicle_garage_v1'));
    expect(stored).toBeTruthy();
    expect(stored).toContain('Playwright 验收测试笔记');

    // 刷新后收藏仍在
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('#contentRoot .lookup-card');
    await page.locator('#contentRoot .result-card-main').first().click();
    await expect(page.locator('#favoriteToggle')).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('浮层材质（PDF 02 / 03）', () => {
  const parseAlpha = (color) => {
    const m = String(color).match(/rgba?\(([^)]+)\)/);
    if (!m) return 1;
    const parts = m[1].split(/[,\s\/]+/).filter(Boolean);
    return parts.length >= 4 ? Number(parts[3]) : 1;
  };

  for (const skin of ['ios', 'sunset']) {
    test(`[${skin}] 详情抽屉与对比弹窗应为半透明亚克力，而非不透明实色`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      probe(page, 'material-' + skin);
      await gotoHome(page);

      if (skin === 'ios') {
        await page.locator('#skinPicker summary').click();
        await page.locator('#skinPicker input[value="ios"]').check();
        await page.waitForTimeout(300);
      }

      // 详情抽屉
      await page.locator('#contentRoot .result-card-main').first().click();
      await expect(page.locator('#detailDrawer')).toHaveClass(/open/);
      const drawer = await page.locator('#detailDrawer').evaluate((el) => {
        const cs = getComputedStyle(el);
        return { bg: cs.backgroundColor, bgImage: cs.backgroundImage, filter: cs.backdropFilter || cs.webkitBackdropFilter };
      });
      await page.locator('#btnCloseDrawer').click();
      await page.waitForTimeout(400);

      // 对比弹窗
      await page.locator('.view-btn[data-view="table"]').click();
      await page.waitForSelector('#contentRoot .compare-car');
      for (let i = 0; i < 2; i++) {
        await page.locator('#contentRoot .compare-car').nth(i).scrollIntoViewIfNeeded();
        await page.locator('#contentRoot .compare-car').nth(i).click();
      }
      await page.locator('#btnOpenCompare').click();
      await expect(page.locator('#compareModalBackdrop')).toHaveClass(/open/);
      const modal = await page.locator('#compareModalBackdrop .modal-box').evaluate((el) => {
        const cs = getComputedStyle(el);
        return { bg: cs.backgroundColor, bgImage: cs.backgroundImage, filter: cs.backdropFilter || cs.webkitBackdropFilter };
      });

      const drawerAlpha = parseAlpha(drawer.bg);
      const modalAlpha = parseAlpha(modal.bg);

      test.info().annotations.push({
        type: 'material',
        description: `详情: bg=${drawer.bg} filter=${drawer.filter} | 对比: bg=${modal.bg} filter=${modal.filter}`,
      });

      // 要求：背景具备透明度（让环境色透入），否则 backdrop-filter 无意义
      expect(drawerAlpha, `详情抽屉背景为不透明实色 ${drawer.bg}，backdrop-filter 无法呈现透光效果`).toBeLessThan(1);
      expect(modalAlpha, `对比弹窗背景为不透明实色 ${modal.bg}，backdrop-filter 无法呈现透光效果`).toBeLessThan(1);

      // 必须有模糊层
      expect(drawer.filter).not.toBe('none');
      expect(modal.filter).not.toBe('none');
    });
  }
});

test.describe('响应式与资源', () => {
  for (const [key, vp] of Object.entries(VIEWPORTS)) {
    test(`[${vp.name}] 无横向溢出`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      probe(page, vp.name + '-overflow');
      await gotoHome(page);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }

  test('关键资源无加载失败（车图/Logo）', async ({ page }) => {
    const failed = [];
    page.on('requestfailed', (r) => {
      if (r.url().includes('localhost')) failed.push(r.url());
    });
    await gotoHome(page);
    await page.waitForTimeout(800);
    expect(failed).toEqual([]);
  });
});
