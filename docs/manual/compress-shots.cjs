// Ubah screenshot PNG di sebuah folder menjadi JPEG yang lebih ringan untuk PDF.
// Usage: npx electron docs/manual/compress-shots.cjs <folder> [lebar=1400] [kualitas=80]
const { app, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');

app.whenReady().then(() => {
  const dir = path.resolve(process.argv[2]);
  const width = Number(process.argv[3] || 1400);
  const quality = Number(process.argv[4] || 80);
  let before = 0, after = 0, n = 0;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.png') || f.startsWith('_')) continue;
    const src = path.join(dir, f);
    let img = nativeImage.createFromPath(src);
    if (img.getSize().width > width) img = img.resize({ width, quality: 'best' });
    const jpg = img.toJPEG(quality);
    fs.writeFileSync(src.replace(/\.png$/, '.jpg'), jpg);
    before += fs.statSync(src).size; after += jpg.length; n++;
  }
  console.log(`${n} gambar: ${(before / 1e6).toFixed(1)} MB -> ${(after / 1e6).toFixed(1)} MB`);
  app.quit();
});
