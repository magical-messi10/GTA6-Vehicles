// Playwright 配置
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './tests',
  // 输出目录放到独立位置，避免清理旧产物时触发沙箱拦截
  outputDir: './.pw-runs',
  timeout: 60000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: './.pw-runs/report.json' }]],
  use: {
    baseURL: 'http://localhost:8765',
    headless: true,
    screenshot: 'only-on-failure',
    locale: 'zh-CN',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
  ],
});
