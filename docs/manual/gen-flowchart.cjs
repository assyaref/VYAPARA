const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const files = [
  { in: 'flowchart.html', out: 'VYAPARA_Flowchart_Aplikasi_v1.1.x.pdf' },
  { in: 'flowchart-penggunaan.html', out: 'VYAPARA_Flowchart_Penggunaan_v1.1.x.pdf' },
];

app.whenReady().then(async () => {
  for (const f of files) {
    const input = path.join(__dirname, f.in);
    const output = path.join(__dirname, f.out);
    console.log('Processing:', input);
    
    const win = new BrowserWindow({
      width: 1400,
      height: 1800,
      show: false,
      webPreferences: { contextIsolation: true, sandbox: false },
    });
    
    await win.loadFile(input);
    
    let ready = '';
    for (let i = 0; i < 60 && !ready.startsWith('1'); i++) {
      await new Promise((r) => setTimeout(r, 500));
      ready = await win.webContents.executeJavaScript('document.body.dataset.ready || ""');
      console.log('  waiting...', ready);
    }
    
    await new Promise((r) => setTimeout(r, 2000));
    
    const pdf = await win.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      margins: { top: 0.5, bottom: 0.5, left: 0.5, right: 0.5 },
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