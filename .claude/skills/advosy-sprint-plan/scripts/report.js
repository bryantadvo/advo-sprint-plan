// Usage: node report.js <tickets.json> <index> [--dry]  or  node report.js <job.json with op report> [--dry]
//   Files ONE bug or feature request through the app's Report
// dialog and prints its link. Then add the details note with post.js (a job for the new link): unassigned, moved to
// Backlog, mentioning nobody (SKILL.md, Filing new tickets for the developer).
// An entry is a bug unless it says "type": "Feature request": then { title, description, problem, solution } fill
// Title, Description, Problem and Proposed solution (Impact keeps the dialog's default). --dry fills the dialog,
// prints it and cancels without submitting.
const { BASE, SITE } = require('./site.js');
const { openTab } = require('./tab.js');
const fs = require('fs');
const all = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
// A drafts-page job ({"op": "report", "entry": {...}}, Approval in SKILL.md) is one entry: no index needed.
const entry = all.op === 'report' ? all.entry : all[Number(process.argv[3])];
// defaults for fields the entry leaves out
const t = { severity: 'Medium', steps: '', expected: '', actual: '', problem: '', solution: '', ...entry };
const FR = t.type === 'Feature request', DRY = process.argv.includes('--dry'), TABLE = FR ? 'feature_request' : 'bug';
const { lintJob } = require('./lint.js');
const { runInPage } = require('./query.js');
(async () => {
  const problems = lintJob(t); if (problems.length) throw new Error('lint: ' + problems.join('; '));
  const { page, done } = await openTab();
  try {
  await page.goto(BASE + '/tickets'); await page.waitForTimeout(6000);
  // refuse a duplicate title (any of that kind, open or closed, compared without case or outer spaces)
  const titles = (await runInPage(page, 'SELECT VALUE title FROM ' + TABLE))[0].map(x => (x || '').trim().toLowerCase());
  if (titles.includes(t.title.trim().toLowerCase())) throw new Error(`a ${TABLE} with this title already exists: ` + t.title);
  await page.getByRole('button', { name: 'Report', exact: true }).click(); await page.waitForTimeout(1500);
  const dlg = page.getByRole('dialog');
  // Description, Steps, Expected, Actual, Problem and Proposed solution are rich-text editors (contenteditable), found
  // by their label; Title is a plain input (placeholder "Short summary").
  const rich = async (label, text) => {
    if (!text) return;
    const box = dlg.locator(`xpath=.//label[normalize-space()="${label}"]/ancestor::div[.//*[@contenteditable="true"]][1]//*[@contenteditable="true"]`).first();
    await box.click(); await page.keyboard.insertText(text); await page.waitForTimeout(150);
  };
  if (FR) {
    await dlg.locator('button:has-text("Bug")').first().click(); await page.waitForTimeout(1000);   // Type
    await page.locator('[role=option]', { hasText: 'Feature request' }).first().click(); await page.waitForTimeout(1200);
    await dlg.getByPlaceholder('Short summary').fill(t.title);
    await rich('Description', t.description);
    await rich('Problem', t.problem);
    await rich('Proposed solution', t.solution);
    await page.waitForTimeout(800);
    if (DRY) { console.log(JSON.stringify({ dry: true, dialog: (await dlg.innerText()).replace(/\s+/g, ' ').slice(0, 600) })); await dlg.getByRole('button', { name: 'Cancel', exact: true }).click(); await page.waitForTimeout(800); const d = page.getByRole('button', { name: 'Discard', exact: true }); if (await d.count()) await d.click(); return; }
    await dlg.getByRole('button', { name: 'Submit' }).click();
    await page.waitForURL(/\/tickets\/feature_request:/, { timeout: 30000 });
    await page.waitForTimeout(5000);
    const url = page.url();
    await page.reload(); await page.waitForTimeout(5000);
    console.log(JSON.stringify({ url, href: new URL(url).pathname, code: url.slice(-6).toUpperCase(), stage: await page.locator('[data-test=ticket-stage]').first().innerText() }));
    return;
  }
  await dlg.getByPlaceholder('Short summary').fill(t.title);
  await rich('Description', t.description);
  if (t.severity !== 'Medium') {
    await dlg.locator('button:has-text("Medium")').click(); await page.waitForTimeout(800);
    await page.locator('[role=option]', { hasText: t.severity }).first().click(); await page.waitForTimeout(300);
  }
  await rich('Steps to reproduce', t.steps);
  await rich('Expected', t.expected);
  await rich('Actual', t.actual);
  // No images here: post.js attaches them afterwards (Files), where the screenshot sentence in its note goes with them.
  await page.waitForTimeout(800);
  // the second Show popup control in the dialog is severity: check it shows what we asked for
  const sev = (await dlg.locator('button[aria-label="Show popup"]').nth(1).innerText()).trim();
  if (sev !== t.severity) throw new Error('severity is ' + sev);
  if (DRY) { console.log(JSON.stringify({ dry: true, dialog: (await dlg.innerText()).replace(/\s+/g, ' ').slice(0, 600) })); await dlg.getByRole('button', { name: 'Cancel', exact: true }).click(); await page.waitForTimeout(800); const d = page.getByRole('button', { name: 'Discard', exact: true }); if (await d.count()) await d.click(); return; }
  await dlg.getByRole('button', { name: 'Submit' }).click();
  // the app opens the new bug's page; reload it to read its stage
  await page.waitForURL(/\/tickets\/bug:/, { timeout: 30000 });
  await page.waitForTimeout(5000);
  const url = page.url();
  await page.reload(); await page.waitForTimeout(5000);
  console.log(JSON.stringify({ url, href: new URL(url).pathname, code: url.slice(-6).toUpperCase(), stage: await page.locator('[data-test=ticket-stage]').first().innerText() }));
  } finally { await done(); }
  process.exit(0);
})().catch(e => { console.log('ERR', e.message.split('\n')[0]); process.exit(1); });
