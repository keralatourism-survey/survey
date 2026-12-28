/* Shared helpers: escaping, icons, API access, banner artwork. */
const UI = (() => {
  'use strict';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const I = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    clip: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"/>', chart: '<path d="M3 3v18h18M8 17v-5M13 17V8M18 17v-7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>', pulse: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
    people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 4.800a3.500 3.500 0 0 1 0 6.400M18 14.500c2.200.8 3.500 2.700 3.500 5.500"/>', check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', chev: '<path d="m9 6 6 6-6 6"/>', up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
    share: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>', eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    down2: '<path d="M12 4v11M7 11l5 5 5-5M4 20h16"/>', up2: '<path d="M12 16V5M7 9l5-5 5 5M4 20h16"/>', print: '<path d="M7 9V3h10v6M7 18H4v-7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v7h-3M7 14h10v7H7z"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3"/>',
    single: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" fill="currentColor"/>', multi: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 3 3 5-6"/>', text: '<path d="M4 6h16M4 11h16M4 16h9"/>', rank: '<path d="M10 6h10M10 12h10M10 18h10M4 5l1.500-1v5M4 14h3l-3 4h3"/>', number: '<path d="M9 4 7 20M17 4l-2 16M4 9h16M3 15h16"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>', out: '<path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9"/>', lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2v2h-2zM20 14v2M18 18h2v2M14 20h1"/>', eyeoff: '<path d="M4 4l16 16M10 6c8-2 12 6 12 6a18 18 0 0 1-3 3.600M6 8c-2.500 1.700-4 4-4 4s4 7 10 7c1.500 0 2.900-.4 4-1M10 10a3 3 0 0 0 4 4"/>', filter: '<path d="M4 5h16l-6 8v6l-4-2v-4z"/>'
  };
  const icon = (n, s = 18) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n] || ''}</svg>`;

  // Backwaters at first light: hills, palms, a kettuvallam and its reflection.
  const frond = (a, l, c) => `<path transform="rotate(${a})" d="M0 0C${l * .3} ${-l * .28} ${l * .75} ${-l * .2} ${l} ${l * .16} ${l * .72} ${-l * .02} ${l * .35} ${-l * .06} 0 0z" fill="${c}"/>`;
  const palm = (x, y, h, lean, c, s = 1) => `<g transform="translate(${x} ${y})"><path d="M-3 0C${lean * .2} ${-h * .4} ${lean * .5} ${-h * .8} ${lean} ${-h}l3 1C${lean * .6 + 4} ${-h * .75} ${lean * .3 + 5} ${-h * .4} 4 0z" fill="${c}"/><g transform="translate(${lean + 1} ${-h}) scale(${s})">${[-78, -38, -8, 24, 58].map(a => frond(a, 40, c)).join('')}<g transform="scale(-1 1)">${[-62, -24, 6, 42].map(a => frond(a, 40, c)).join('')}</g></g></g>`;
  const scene = () => `<svg class="scene" viewBox="0 0 1200 190" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
<defs><linearGradient id="sk" x1="0" x2="1"><stop offset=".2" stop-color="#063a2d"/><stop offset=".62" stop-color="#0f6b52"/><stop offset="1" stop-color="#eaa14a"/></linearGradient>
<linearGradient id="wt" x1="0" x2="1"><stop offset=".2" stop-color="#05302a"/><stop offset=".62" stop-color="#0d5a57"/><stop offset="1" stop-color="#c98a4c"/></linearGradient>
<linearGradient id="rf" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#d9a45c"/><stop offset="1" stop-color="#8b5426"/></linearGradient></defs>
<rect width="1200" height="190" fill="url(#sk)"/><circle cx="1010" cy="92" r="66" fill="#f6bd62" opacity=".35"/><circle cx="1010" cy="92" r="42" fill="#fbd68a"/>
<path d="M470 134C560 92 620 104 690 76s120 22 190 6 130-34 190-10 90 14 130 6v60H470z" fill="#1d7a5c" opacity=".75"/>
<path d="M560 136c90-36 150-14 230-28s150-8 210 2 130-20 200-8v36H560z" fill="#0d5b45"/>
<rect y="134" width="1200" height="56" fill="url(#wt)"/>
<g fill="#fbd68a"><rect x="972" y="139" width="78" height="2.500" rx="1.200"/><rect x="984" y="147" width="52" height="2.500" rx="1.200" opacity=".8"/><rect x="966" y="172" width="70" height="2.500" rx="1.200" opacity=".5"/></g>
<g fill="#fff" opacity=".22"><rect x="620" y="150" width="90" height="1.600"/><rect x="560" y="166" width="130" height="1.600"/><rect x="1080" y="156" width="80" height="1.600"/><rect x="900" y="181" width="110" height="1.600"/></g>
${palm(676, 138, 62, 12, '#0a4a39', .8)}${palm(712, 138, 48, -9, '#0a4a39', .68)}${palm(1068, 137, 54, -10, '#0a4a39', .7)}
<g transform="translate(772 100)"><path d="M-14 38C10 58 150 60 196 28c-6 0-14 5-24 7H4c-8 0-12 1-18 3z" fill="#2a160c"/><path d="M4 35h168l-4 6H8z" fill="#5a3218"/><path d="M12 35C10 6 26-6 48-6h70c26 0 40 14 42 41z" fill="url(#rf)"/><path d="M48-6c-20 0-32 14-30 41M76-6c-8 10-10 28-9 41M106-6c8 10 9 28 8 41M130-3c12 8 18 24 17 38" stroke="#6f411b" stroke-width="1.500" fill="none"/><g fill="#ffdf9a"><path d="M32 33V20a7 7 0 0 1 14 0v13zM84 33V20a7 7 0 0 1 14 0v13zM121 33V20a7 7 0 0 1 14 0v13z"/></g><path d="M4 62c50 8 130 6 176-3" stroke="#04211d" stroke-width="3" fill="none" opacity=".45"/></g>
${palm(1150, 194, 138, -26, '#042a22', 1.55)}${palm(1192, 194, 104, -8, '#042a22', 1.25)}
<path d="M1050 190c40-16 100-22 150-18v18z" fill="#042a22"/></svg>`;

  const embedded = typeof window !== 'undefined' && !!window.PREVIEW;
  const cloud = typeof window !== 'undefined' && window.PORTAL || null; // set by config.js on GitHub Pages
  const logo = () => embedded ? window.PREVIEW.logo : cloud ? 'logo.jpg' : '/logo.jpg';
  let local = null;
  /* Staff sign-in through Supabase Auth. "Remember me" keeps the session on this device; otherwise it ends with the tab. */
  const KEY = 'kt-portal'; let mem = null;
  const box = keep => { try { return keep ? localStorage : sessionStorage; } catch { return null; } };
  const stored = () => { for (const keep of [false, true]) try { const v = JSON.parse(box(keep).getItem(KEY)); if (v) return v; } catch { } return null; };
  const session = v => {
    if (v === undefined) return mem ||= stored();
    mem = v;
    for (const keep of [false, true]) try { v && !!v.keep === keep ? box(keep).setItem(KEY, JSON.stringify(v)) : box(keep).removeItem(KEY); } catch { }
    return v;
  };
  async function grant(type, body, keep) {
    let r; try { r = await fetch(`${cloud.url}/auth/v1/token?grant_type=${type}`, { method: 'POST', headers: { apikey: cloud.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch { throw new Error('Could not reach the portal. Check your connection and try again.'); }
    if (r.status === 429) throw new Error('Too many attempts. Please wait a few minutes and try again.');
    if (r.status >= 500) throw new Error('The portal is not responding. Please try again in a moment.');
    if (!r.ok) { if (type === 'refresh_token') { session(null); return null; } throw new Error('That email or password is not right.'); }
    const d = await r.json(); return session({ token: d.access_token, refresh: d.refresh_token, until: Date.now() + (d.expires_in - 60) * 1000, email: d.user?.email || session()?.email, keep: !!keep });
  }
  // Tabs share one remembered session, so only one renews it at a time and the others pick up the result.
  async function renew() {
    const s = stored() || mem; if (!s) { mem = null; return null; }
    if (s.until > Date.now()) return mem = s;
    return grant('refresh_token', { refresh_token: s.refresh }, s.keep);
  }
  let renewing = null;
  async function bearer() {
    const s = session(); if (!s) return null; if (s.until > Date.now()) return s.token;
    renewing ||= (navigator.locks ? navigator.locks.request(KEY, renew) : renew()).finally(() => { renewing = null; });
    return (await renewing)?.token;
  }
  if (cloud) addEventListener('storage', e => { if (e.key === KEY && !e.newValue && mem?.keep) { mem = null; location.reload(); } }); // signed out in another tab
  const signIn = (email, password, keep) => grant('password', { email, password }, keep);
  function signOut() { const s = session(); session(null); if (s) fetch(`${cloud.url}/auth/v1/logout?scope=local`, { method: 'POST', headers: { apikey: cloud.key, Authorization: `Bearer ${s.token}` } }).catch(() => { }); }

  async function call(area, name, ...args) {
    if (embedded) {
      local = local || Core.createService(Core.memoryStore(Templates.sample()));
      return JSON.parse(JSON.stringify(local[area][name](...JSON.parse(JSON.stringify(args))) ?? null));
    }
    let r, d; const headers = { 'Content-Type': 'application/json' };
    if (cloud) { headers.apikey = cloud.key; if (area === 'admin') { const t = await bearer(); if (!t) throw Object.assign(new Error('Please sign in.'), { status: 401 }); headers.Authorization = `Bearer ${t}`; } }
    try { r = await fetch(`${cloud ? cloud.url + '/functions/v1/portal' : '/api'}/${area}${name ? '/' + name : ''}${cloud?.region ? '?forceFunctionRegion=' + cloud.region : ''}`, { method: 'POST', headers, body: JSON.stringify(args) }); d = await r.json(); }
    catch { throw new Error('Could not reach the portal. Check your connection and try again.'); }
    if (!r.ok) throw Object.assign(new Error(d.message), { status: r.status, errors: d.errors, problems: d.problems });
    return d;
  }
  return { esc, icon, scene, call, logo, embedded, cloud, session, signIn, signOut };
})();
