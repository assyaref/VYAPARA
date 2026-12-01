// Render docs/manual/flowchart.html (Mermaid) to PDF.
// Usage: npx electron docs/manual/print-flowchart.cjs docs/manual/flowchart.html VYAPARA_Flowchart.pdf
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const input = path.resolve(process.argv[2]);
const output = path.resolve(process.argv[3]);

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1100, height: 1500, show: false });
  await win.loadFile(input);
  let state = '';
  for (let i = 0; i < 120 && !state; i++) {
    await new Promise((r) => setTimeout(r, 250));
    state = await win.webContents.executeJavaScript('document.body.dataset.ready || ""');
  }
  if (state !== '1') { console.error('mermaid render failed:', state || 'timeout'); app.exit(1); return; }
  await new Promise((r) => setTimeout(r, 500));
  const pdf = await win.webContents.printToPDF({
    printBackground: true,
    pageSize: 'A4',
    margins: { top: 0.5, bottom: 0.5, left: 0.5, right: 0.5 },
  });
  fs.writeFileSync(output, pdf);
  console.log('written', output, pdf.length, 'bytes');
  app.quit();
});
app.on('window-all-closed', () => {});
