const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const files = [
  { in: 'rumus-perhitungan.html', out: 'VYAPARA_Rumus_Perhitungan_v1.1.x.pdf' },
  { in: 'manual-full.html', out: 'VYAPARA_Panduan_Penggunaan_v1.1.x.pdf' },
];

app.whenReady().then(async () => {
  for (const f of files) {
    const input = path.join(__dirname, f.in);
    const output = path.join(__dirname, f.out);
    console.log('Processing:', input);
    
    const win = new BrowserWindow({
      width: 1200,
      height: 1600,
      show: false,
      webPreferences: { contextIsolation: true, sandbox: false },
    });
    
    await win.loadFile(input);
    await new Promise((r) => setTimeout(r, 4000));
    
    const pdf = await win.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      margins: { top: 0.55, bottom: 0.65, left: 0.55, right: 0.55 },
      displayHeaderFooter: false,
    });
    
    fs.writeFileSync(output, pdf);
    console.log('Written:', output, pdf.length, 'bytes');
    win.close();
    await new Promise((r) => setTimeout(r, 1000));
  }
  app.quit();
});

app.on('window-all-closed', () => {});