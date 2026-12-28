/* Builds the GitHub Pages site into site/. Needs the Supabase address and its publishable key (both are safe to publish).
   SUPABASE_URL=https://xxxx.supabase.co SUPABASE_KEY=sb_publishable_… npm run pages */
// The backend runs next to the database. SUPABASE_REGION defaults to Mumbai (ap-south-1).
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), out = path.join(root, 'site');
const { SUPABASE_URL: url, SUPABASE_KEY: key } = process.env;
if (!url || !key) { console.error('Set SUPABASE_URL and SUPABASE_KEY first.'); process.exit(1); }
let role = ''; try { role = JSON.parse(Buffer.from(key.split('.')[1], 'base64url')).role; } catch { }
if (/^sb_secret_/.test(key) || role === 'service_role') { console.error('That is a secret key. Use the publishable key.'); process.exit(1); }
fs.rmSync(out, { recursive: true, force: true }); fs.cpSync(path.join(root, 'public'), out, { recursive: true });
fs.writeFileSync(path.join(out, 'config.js'), `window.PORTAL = ${JSON.stringify({ url: new URL(url).origin, key, region: process.env.SUPABASE_REGION || 'ap-south-1' })};\n`);
// Each address carries a tag made from the file's content, so browsers never mix old and new files after an update.
const tag = f => require('crypto').createHash('sha256').update(fs.readFileSync(path.join(out, f))).digest('hex').slice(0, 8);
const csp = `default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src ${new URL(url).origin}; object-src 'none'; base-uri 'none'`;
for (const [from, to] of [['index.html', 'index.html'], ['form.html', 's.html']]) {
  const h = fs.readFileSync(path.join(root, 'public', from), 'utf8').replace(/(src|href)="\//g, '$1="').replace('<title>', `<meta http-equiv="Content-Security-Policy" content="${csp}">\n<meta name="robots" content="noindex">\n<title>`).replace('<script src="core.js">', '<script src="config.js"></script>\n<script src="core.js">').replace(/(src|href)="([\w./]+\.(?:js|css))"/g, (m, a, f) => `${a}="${f}?v=${tag(f)}"`);
  fs.writeFileSync(path.join(out, to), h);
}
fs.rmSync(path.join(out, 'form.html'));
fs.writeFileSync(path.join(out, '.nojekyll'), ''); console.log('Built site/');
