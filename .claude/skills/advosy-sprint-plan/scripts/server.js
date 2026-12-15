// Usage: node server.js <profileDir> <port>
// Keeps one logged-in browser open. Agents attach with tab.js and each opens its OWN tab.
const { BASE, SITE } = require('./site.js');
const { chromium } = require('playwright');
const [dir, port] = process.argv.slice(2);
(async () => {
  // A persistent profile keeps the login across restarts. The remote-debugging port (localhost only) is how tab.js
  // attaches. Outbound traffic goes through the machine's proxy when there is one (cloud sessions have one).
  const ctx = await chromium.launchPersistentContext(dir, {
    ...(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}),
    args: ['--remote-debugging-port=' + port, '--remote-debugging-address=127.0.0.1'],
    viewport: { width: 1280, height: 900 }
  });
  // the first tab stays open on the tickets page; ensure-server.sh waits for the line printed below
  const p = ctx.pages()[0] || await ctx.newPage();
  await p.goto(BASE + '/tickets'); await p.waitForTimeout(4000);
  console.log(p.url().includes('/auth/') ? 'NOT LOGGED IN' : 'READY on port ' + port);
  setInterval(() => {}, 1 << 30);   // keep the process (and so the browser) alive until it is killed
})().catch(e => { console.log('ERR', e.message); process.exit(1); });
