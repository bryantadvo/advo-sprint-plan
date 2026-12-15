// Usage: node sprint.js <job.json> [--dry]
// The sprint and epic changes that belong to no one ticket, made through the app's own screens as the logged-in
// reviewer, one per run, then checked by a database read. (Putting a ticket in a sprint or an epic, or taking it out,
// is a post.js job on that ticket: "sprint" / "epic".) --dry opens the form, fills it, prints it and cancels.
//   { "op": "sprint-create", "name": "Pre-holiday fixes", "goal": "<optional>", "starts": "2027-01-04", "ends": "2027-01-15" }
//       The name is a very short summary of what the sprint is for, 25 characters at most, never a number like
//       "Sprint 1" (the reviewer, Dec 15). It is shown on the drafts page before the sprint is made, since the app
//       cannot rename a sprint.
//       /tickets, Backlog's "Create sprint" (New sprint form). The app sets 9 AM on the first day and 2 PM on the last,
//       Arizona time. Refused when a sprint already has this name (the Sprint menus pick by name), when it starts or
//       ends on a weekend, and when a company holiday falls inside it (data/holidays.json, from the handbook's Holiday
//       Policy), unless the job says "holidays_ok": "<why, as the reviewer said it>".
//   { "op": "epic-create", "title": "<what this body of work delivers>", "description": "<optional>" }
//       /tickets, the Epics rail's New epic. The app files it in Triage, reported by the reviewer. Refused when an epic
//       already has this title.
//   { "op": "sprint-complete", "sprint": "<exact sprint name>" }
//       the sprint's page, Complete sprint. The app's "Start next sprint" flow makes the next sprint (same length,
//       starting the day after) and moves the unfinished tickets onto it; finished ones stay. Refused for a sprint that
//       has not started.
// The app has no edit or delete for a sprint (NTD80M): a wrong name or date is fixed by the developers, so check a
// sprint-create job's dates before it goes out.
// A job may also carry "why" (what it is and why), shown on the drafts page. Exits 1 on any failure.
const fs = require('fs');
const { BASE, SITE } = require('./site.js');
const { openTab } = require('./tab.js');
const { runInPage } = require('./query.js');
const { lint } = require('./lint.js');
const job = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const DRY = process.argv.includes('--dry');
let step = 'check';
const fail = e => { console.log(JSON.stringify({ op: job.op, failedAt: step, error: String(e.message || e).split('\n')[0] })); process.exit(1); };
if ((job.site || 'prod') !== SITE) fail(new Error(`site: this job is for ${job.site || 'prod'} but the command runs on ${SITE}`));
const q = s => JSON.stringify(s);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ARCHIVED = "array::len(<-_term_<-taxonomy[WHERE name = 'Archived' AND parent.name = 'Ticket Archive']) > 0";

(async () => {
  // what the job asks, before any page opens
  if (job.op === 'sprint-create') {
    if (!(job.name || '').trim()) throw new Error('name is required');
    if (/^\s*sprint\s*#?\d+\s*$/i.test(job.name)) throw new Error('name: a very short summary of the sprint, not a number like "Sprint 1"');
    if (job.name.trim().length > 25) throw new Error(`name: ${job.name.trim().length} characters; keep it to 25 or fewer, a very short summary`);
    if (!DAY.test(job.starts || '') || !DAY.test(job.ends || '')) throw new Error('starts and ends are days, yyyy-mm-dd');
    if (job.ends <= job.starts) throw new Error('a sprint must end after it starts');
    const wd = d => new Date(d + 'T12:00:00Z').getUTCDay();
    if ([0, 6].includes(wd(job.starts)) || [0, 6].includes(wd(job.ends))) throw new Error('a sprint starts and ends on a weekday');
    const H = JSON.parse(fs.readFileSync(require('path').join(__dirname, '..', 'data', 'holidays.json'), 'utf8')).days;
    const lastKnown = Object.keys(H).sort().pop();
    if (job.ends > lastKnown) throw new Error(`data/holidays.json only runs to ${lastKnown}: run python3 scripts/holidays.py for later years`);
    const inside = Object.entries(H).filter(([d]) => d >= job.starts && d <= job.ends);
    if (inside.length && !job.holidays_ok) throw new Error('company holiday inside the sprint: ' + inside.map(([d, n]) => `${n} ${d}`).join(', ') + '. Pick other dates, or add "holidays_ok" with the reviewer\'s reason');
  } else if (job.op === 'epic-create') {
    if (!(job.title || '').trim()) throw new Error('title is required');
  } else if (job.op === 'sprint-complete') {
    if (!(job.sprint || '').trim()) throw new Error('sprint (its exact name) is required');
  } else throw new Error('op must be sprint-create, epic-create or sprint-complete');
  const style = [job.name, job.goal, job.title, job.description].flatMap(v => lint(v || ''));
  if (style.length) throw new Error('lint: ' + style.join('; '));

  const { page, done } = await openTab();
  try {
    const read = sql => runInPage(page, sql);
    await page.goto(BASE + '/tickets'); await page.waitForTimeout(6000);
    if (page.url().includes('/auth/')) throw new Error('not logged in (run ensure-server.sh, then login.js)');

    if (job.op === 'sprint-create') {
      step = 'check';
      const [same] = await read(`SELECT VALUE id FROM sprint WHERE name = ${q(job.name.trim())}`);
      if (same.length) throw new Error(`a sprint is already named "${job.name}"`);
      step = 'form';
      const open = page.locator('[data-test=ticket-group-create-sprint]');
      if (!await open.count()) throw new Error('no Create sprint button on the Backlog (the login may not be on the team, or the page is not in its Backlog view)');
      await open.first().click(); await page.waitForTimeout(1500);
      const dlg = page.getByRole('dialog').filter({ hasText: 'New sprint' });
      await dlg.getByPlaceholder('Sprint 1').fill(job.name.trim());
      if (job.goal) await dlg.getByPlaceholder('What does this sprint set out to finish?').fill(job.goal.trim());
      const dates = dlg.locator('input[type=date]');
      await dates.nth(0).fill(job.starts); await dates.nth(1).fill(job.ends); await page.waitForTimeout(500);
      const make = dlg.getByRole('button', { name: 'Make sprint' });
      if (DRY) {
        console.log(JSON.stringify({ dry: true, op: job.op, form: (await dlg.innerText()).replace(/\s+/g, ' ').slice(0, 400), name: job.name, starts: await dates.nth(0).inputValue(), ends: await dates.nth(1).inputValue(), can_submit: await make.isEnabled() }));
        await dlg.getByRole('button', { name: 'Cancel' }).click(); return;
      }
      step = 'submit';
      await make.click(); await page.waitForTimeout(4000);
      step = 'verify';
      const [rows] = await read(`SELECT <string>id AS id, name, goal, starts, ends FROM sprint WHERE name = ${q(job.name.trim())}`);
      if (rows.length !== 1) throw new Error(`found ${rows.length} sprints named "${job.name}" after Make sprint (a refusal shows as a toast)`);
      const az = iso => new Date(Date.parse(iso) - 7 * 3600e3).toISOString().slice(0, 10);   // Arizona day
      if (az(rows[0].starts) !== job.starts || az(rows[0].ends) !== job.ends) throw new Error(`dates saved as ${rows[0].starts} to ${rows[0].ends}`);
      console.log(JSON.stringify({ op: job.op, done: true, sprint: rows[0], href: '/tickets/' + rows[0].id }));
    }

    if (job.op === 'epic-create') {
      step = 'check';
      const [same] = await read(`SELECT VALUE id FROM epic WHERE title = ${q(job.title.trim())}`);
      if (same.length) throw new Error(`an epic is already titled "${job.title}"`);
      step = 'form';
      const open = page.locator('[data-test=ticket-epic-new]');
      if (!await open.count()) throw new Error('no New epic in the Epics rail (the rail may be closed, the view may not be Backlog, or the login is not on the team)');
      await open.first().click(); await page.waitForTimeout(1500);
      const form = page.locator('[data-test=epic-create-form]');
      await form.getByPlaceholder('What this body of work delivers').fill(job.title.trim());
      if (job.description) await form.locator('textarea').first().fill(job.description.trim());
      const make = page.locator('[data-test=epic-create-submit]');
      if (DRY) {
        console.log(JSON.stringify({ dry: true, op: job.op, title: await form.getByPlaceholder('What this body of work delivers').inputValue(), can_submit: await make.isEnabled() }));
        await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click(); return;
      }
      step = 'submit';
      await make.click(); await page.waitForTimeout(4000);
      step = 'verify';
      const [rows] = await read(`SELECT <string>id AS id, title, description, ${ARCHIVED} AS archived FROM epic WHERE title = ${q(job.title.trim())}`);
      if (rows.length !== 1) throw new Error(`found ${rows.length} epics titled "${job.title}" after Make epic (a refusal shows as a toast)`);
      console.log(JSON.stringify({ op: job.op, done: true, epic: rows[0], href: '/tickets/' + rows[0].id }));
    }

    if (job.op === 'sprint-complete') {
      step = 'check';
      const [rows] = await read(`SELECT <string>id AS id, name, starts, ends, tickets.map(|$t| <string>$t) AS tickets FROM sprint WHERE name = ${q(job.sprint)}`);
      if (rows.length !== 1) throw new Error(`${rows.length} sprints are named "${job.sprint}", need exactly 1`);
      const s = rows[0];
      if (Date.parse(s.starts) > Date.now()) throw new Error('this sprint has not started');
      const [before] = await read('SELECT VALUE <string>id FROM sprint');
      step = 'page';
      await page.goto(BASE + '/tickets/' + s.id); await page.waitForTimeout(6000);
      const btn = page.locator('[data-test=sprint-complete]');
      if (!await btn.count()) throw new Error('no Complete sprint on the sprint page (the login may not be on the team)');
      await btn.click(); await page.waitForTimeout(1200);
      const dlg = page.getByRole('dialog').filter({ hasText: 'Complete ' });
      const confirm = dlg.getByRole('button', { name: 'Complete sprint' });
      if (DRY) {
        console.log(JSON.stringify({ dry: true, op: job.op, sprint: s.name, id: s.id, tickets: s.tickets.length, confirm: (await dlg.innerText()).replace(/\s+/g, ' ').slice(0, 300) }));
        await dlg.getByRole('button', { name: 'Cancel' }).click(); return;
      }
      step = 'submit';
      await confirm.click(); await page.waitForTimeout(6000);
      step = 'verify';
      // a refusal keeps the confirm open and shows a toast in the flow's own words
      if (await dlg.isVisible().catch(() => false)) {
        const toast = await page.locator('[role=alert], [data-sonner-toast], li[role=status]').allInnerTexts().catch(() => []);
        throw new Error('not completed: ' + (toast.join(' ').replace(/\s+/g, ' ').trim() || 'the confirm is still open'));
      }
      const [after] = await read('SELECT <string>id AS id, name, starts, ends, tickets.map(|$t| <string>$t) AS tickets FROM sprint');
      const next = after.filter(x => !before.includes(x.id));
      if (next.length !== 1) throw new Error(`expected one new sprint after Complete sprint, found ${next.length}`);
      console.log(JSON.stringify({ op: job.op, done: true, completed: s.name, next: next[0], href: '/tickets/' + next[0].id }));
    }
  } finally { await done(); }
  process.exit(0);
})().catch(fail);
