/* Packs the portal and its sample data into one HTML file for showing people. No server, nothing is saved. */
const fs = require('fs'), path = require('path'), pub = path.join(__dirname, '../public'), read = f => fs.readFileSync(path.join(pub, f), 'utf8'), b64 = f => fs.readFileSync(path.join(pub, f)).toString('base64');
const js = s => s.replace(/<\/script/gi, '<\\/script');
const css = read('style.css').replace('vendor/figtree.woff2', 'data:font/woff2;base64,' + b64('vendor/figtree.woff2'));
const out = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kerala Tourism surveys (preview)</title><style>${css}</style></head><body><div id="app"></div><script>window.PREVIEW={logo:"data:image/jpeg;base64,${b64('logo.jpg')}"}</script>${['vendor/qrcode.js', 'core.js', 'templates.js', 'import.js', 'ui.js', 'form.js', 'admin.js'].map(f => `<script>${js(read(f))}</script>`).join('')}</body></html>`;
fs.writeFileSync(path.join(__dirname, '../preview.html'), out); console.log('preview.html', Math.round(out.length / 1024) + ' KB');
