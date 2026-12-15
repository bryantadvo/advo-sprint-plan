// Usage: node prep.js <tickets dir> <reviews dir> <CODE> [<CODE> ...]   (<tickets dir> is where tickets.js wrote tickets.json)
// For each ticket: writes <reviews dir>/<CODE>/ticket.json (the ticket's full record from tickets.js) and
// downloads the ticket's attached files into <reviews dir>/<CODE>/attachments/ (through the app's own tab, read-only),
// so the work (a merge, a split, a check) starts with everything in hand. Looking at an image costs tokens: open one only when it matters.
const { BASE, SITE } = require('./site.js');
const fs = require('fs'), path = require('path');
const { openTab } = require('./tab.js');
const [boardDir, reviewsDir, ...codes] = process.argv.slice(2);
const board = JSON.parse(fs.readFileSync(path.join(boardDir, 'tickets.json'), 'utf8'));
(async () => {
  const { page, done } = await openTab();
  try {
    await page.goto(BASE + '/tickets'); await page.waitForTimeout(3000);   // any app page, so fetch() carries the login
    for (const c of codes) {
      const t = board.find(x => x.code === c.toUpperCase());
      if (!t) { console.log(c, 'NOT AN OPEN TICKET (closed, or mistyped)'); continue; }
      const d = path.join(reviewsDir, t.code); fs.mkdirSync(d, { recursive: true });
      fs.writeFileSync(path.join(d, 'ticket.json'), JSON.stringify(t, null, 1));
      let got = 0;
      for (const f of t.files || []) {
        // stored paths are relative to the app's file host; fetched inside the logged-in page so the login applies
        const url = /^https?:/.test(f.path) ? f.path : 'https://af.advosy.app/' + f.path.replace(/^\//, '');
        const b64 = await page.evaluate(async (u) => { const r = await fetch(u); if (!r.ok) return null; const a = new Uint8Array(await r.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s); }, url);
        if (!b64) { console.log('  could not fetch', f.name); continue; }
        fs.mkdirSync(path.join(d, 'attachments'), { recursive: true });
        // file names are cleaned to letters, digits, dot, dash, underscore and space; two files with the same name overwrite
        fs.writeFileSync(path.join(d, 'attachments', f.name.replace(/[^\w.\- ]/g, '_')), Buffer.from(b64, 'base64')); got++;
      }
      console.log(t.code, BASE + '/tickets/' + t.id, '|', t.stage, '|', t.assignee || 'unassigned', '|', got + ' file(s)', '|', t.title);
    }
  } finally { await done(); }
  process.exit(0);
})().catch(e => { console.log('ERR', e.message.split('\n')[0]); process.exit(1); });
