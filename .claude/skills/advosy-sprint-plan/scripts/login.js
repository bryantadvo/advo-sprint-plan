// Usage: node login.js [<reviewer email>]   (or set REVIEWER_EMAIL; else reviewer_email in defaults.json)
// Logs the shared browser in (start it first with ensure-server.sh), inside its own tab. Requests the email code,
// then waits up to 2 minutes for the code in <tools>/login.code. The code expires in about 90 seconds.
const { BASE, SITE } = require('./site.js');
const { openTab } = require('./tab.js');
const fs = require('fs');
const DEFAULTS = (() => { try { return JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'defaults.json'), 'utf8')); } catch { return {}; } })();   // SKILL.md, Defaults
const email = process.argv[2] || process.env.REVIEWER_EMAIL || DEFAULTS.reviewer_email;
if (!email) { console.log('usage: node login.js <reviewer email>'); process.exit(1); }
const codeFile = require('path').join(__dirname, 'login.code');
(async () => {
  const { page, done } = await openTab();
  try {
    // a login page (/auth/...) means logged out; anything else may still have an expired database connection
    await page.goto(BASE + '/tickets'); await page.waitForTimeout(5000);
    if (!page.url().includes('/auth/')) {
      // the page can look logged in after the database connection expired: test it, and clear a stale session
      try { await require('./query.js').runInPage(page, 'RETURN 1'); console.log('ALREADY LOGGED IN'); return; }
      catch (e) {
        await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await page.context().clearCookies();
        await page.goto(BASE + '/tickets'); await page.waitForTimeout(5000);
      }
    }
    // a code left over from an earlier, interrupted login would be typed in at once: remove it first
    if (fs.existsSync(codeFile)) fs.unlinkSync(codeFile);
    // ask for a code by email, then wait for it to appear in login.code (written from the reviewer's Gmail)
    await page.getByRole('button', { name: 'Use email instead' }).click();
    await page.getByRole('textbox').fill(email); await page.getByRole('textbox').press('Enter');
    await page.waitForURL(/auth\/verify/, { timeout: 15000 });
    console.log('CODE REQUESTED', new Date().toISOString());
    for (let i = 0; i < 120 && !fs.existsSync(codeFile); i++) await page.waitForTimeout(1000);
    if (!fs.existsSync(codeFile)) throw new Error('no code in login.code within 2 minutes');
    // one use only: read the code, delete the file, type the code in
    const code = fs.readFileSync(codeFile, 'utf8').trim(); fs.unlinkSync(codeFile);
    await page.getByRole('spinbutton').fill(code); await page.getByRole('spinbutton').press('Enter');
    await page.waitForURL(u => !u.toString().includes('/auth/'), { timeout: 15000 });
    console.log('LOGGED IN');
  } finally { await done(); }
  process.exit(0);
})().catch(e => { console.log('ERR', e.message.split('\n')[0]); process.exit(1); });
