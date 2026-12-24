// Screenshot of the login screen after developer-credit footer change
const { _electron: electron } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');
const root = process.cwd();
(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'vyapara-credit-shot-'));
  const app = await electron.launch({
    executablePath: path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe'),
    args: ['--no-sandbox', `--user-data-dir=${profile}`, path.join(root, 'apps', 'desktop', 'out', 'main', 'main.js')],
    env: { ...process.env, NODE_ENV: 'production' },
    timeout: 45000,
  });
  const page = await app.firstWindow({ timeout: 45000 });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.waitForTimeout(3000);
  await page.screenshot({ path: 'evidence/login-credit.png', fullPage: false });
  const txt = await page.evaluate(() => document.body.innerText || '');
  const check = (name, ok) => console.log(`${ok ? 'PASS' : 'FAIL'} | ${name}`);
  check('Credit footer rendered', /Developed by/.test(txt) && /Assyaref\.dev/.test(txt));
  check('WhatsApp link present', await page.locator('a[href*="api.whatsapp.com"]').count() >= 1);
  await app.close();
  fs.rmSync(profile, { recursive: true, force: true });
  process.exit(0);
})().catch((e) => { console.error('ERR', e); process.exit(1); });
