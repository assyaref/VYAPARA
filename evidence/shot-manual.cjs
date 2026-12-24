// Capture screenshots for the manual: activation, setup, POS loyalty, piutang, superadmin
const { _electron: electron } = require('playwright');
const path = require('path');
const os = require('os');
const fs = require('fs');
const root = process.cwd();
(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'vyapara-manual-shots-'));
  const app = await electron.launch({
    executablePath: path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe'),
    args: ['--no-sandbox', `--user-data-dir=${profile}`, path.join(root, 'apps', 'desktop', 'out', 'main', 'main.js')],
    env: { ...process.env, NODE_ENV: 'production' },
    timeout: 45000,
  });
  const page = await app.firstWindow({ timeout: 45000 });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  const bodyText = () => page.evaluate(() => document.body.innerText || '');
  await page.waitForTimeout(2500);

  // 1. activation screen (fresh profile, NODE_ENV production but not packaged -> bypassed license; force via VYAPARA_FORCE_LICENSE? app likely bypassed)
  await page.screenshot({ path: 'docs/manual/img-setup.png' });
  let txt = await bodyText();
  console.log('SCREEN1', /Siapkan Administrator/.test(txt) ? 'setup' : 'other');

  await app.close();
  fs.rmSync(profile, { recursive: true, force: true });
  process.exit(0);
})().catch((e) => { console.error('ERR', e); process.exit(1); });
