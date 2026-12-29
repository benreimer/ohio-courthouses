// Throwaway: repeats "a new release is offered, and visits and friends stay" as it is, several at once, and says what fails to load.
import {it, site, until, VERSION} from './phone.js';
const release = v => (name, b) => name === 'sw.js' ? String(b).replace(`'${VERSION}'`, `'${v}'`) : name === 'index.html' ? String(b).replace(`content="${VERSION}"`, `content="${v}"`).replace('<title>Ohio courthouses', '<title>Newer app') : b;
const kept = (app, v) => until(() => app.page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return {copies: await caches.keys(), inUse: r?.active?.state === 'activated' && !r.installing && !r.waiting}; }), k => k.copies.includes(v) && k.inUse, 'kept');
for (let i = 1; i <= 26; i++) it(`probe ${i}`, async ({phone}) => {
  const p = await phone(); let app = await p.open(); await kept(app, VERSION); await app.mark('39001', 'Before'); await app.close(); site.edit = release('app-next');
  const t0 = Date.now(), log = [], at = () => `${Date.now() - t0}ms`; let tapped = 0, bad = false;
  p.on('request', r => log.push(`${at()} ask ${r.url().replace(/^http:..localhost:\d+/, '').slice(0, 60)}`)); p.on('requestfailed', r => log.push(`${at()} FAILED ${r.url().replace(/^http:..localhost:\d+/, '').slice(0, 60)} ${r.failure()?.errorText}`)); p.on('console', m => { if (m.type() === 'error') log.push(`${at()} CONSOLE ${m.text().slice(0, 160)} @${m.location()?.url?.slice(0, 80)}`); });
  p.on('page', page => page.on('pageerror', e => { bad = true; log.push(`${at()} PAGEERROR ${e.name}: ${e.message} STACK ${String(e.stack).replace(/\s+/g, ' ').slice(0, 200)}`); }));
  app = await p.open(); await app.see('#note', /^A new version is ready\./); await app.county('39001'); await app.$('#notes').fill('Typed just before'); await app.$('#x').tap();
  tapped = log.length; log.push(`${at()} TAP`); await app.tap('#fresh'); await until(() => app.page.title(), 'Newer app'); await app.count(1); await app.visit('39001'); await new Promise(ok => setTimeout(ok, 300));
  if (bad) throw new Error('PROBE ' + log.slice(Math.max(0, tapped - 10)).join(' ; ').replace(/\s+/g, ' ').replace(/'/g, ''));
});
