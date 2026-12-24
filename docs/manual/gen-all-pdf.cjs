const { chromium } = require('playwright');
const path = require('path');

const files = [
  { in: 'rumus-perhitungan.html', out: 'VYAPARA_Rumus_Perhitungan_v1.1.x.pdf' },
  { in: 'manual-full.html', out: 'VYAPARA_Panduan_Penggunaan_v1.1.x.pdf' },
  { in: 'flowchart.html', out: 'VYAPARA_Flowchart_Aplikasi_v1.1.x.pdf' },
  { in: 'flowchart-penggunaan.html', out: 'VYAPARA_Flowchart_Penggunaan_v1.1.x.pdf' },
  { in: 'panduan-singkat.html', out: 'VYAPARA_Panduan_Singkat_v1.1.x.pdf' },
];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  
  for (const f of files) {
    const input = 'file:///' + path.resolve(__dirname, f.in).replace(/\\/g, '/');
    const output = path.join(__dirname, f.out);
    
    console.log('Processing:', f.in);
    await page.goto(input, { waitUntil: 'networkidle', timeout: 120000 });
    await new Promise(r => setTimeout(r, 5000));
    
    await page.pdf({
      path: output,
      format: 'A4',
      printBackground: true,
      margin: { top: '14mm', bottom: '16mm', left: '14mm', right: '14mm' },
    });
    
    console.log('Written:', f.out);
  }
  
  await browser.close();
  console.log('All done!');
  process.exit(0);
})().catch((e) => { console.error('ERR', e); process.exit(1); });