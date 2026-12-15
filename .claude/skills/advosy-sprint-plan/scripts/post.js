// Usage: node post.js <job.json> [--dry] [--no-note]
//   --dry      loads the ticket and prints what it would do, clicking nothing
//   --no-note  allows a job with no note (only followers, assign, link or change the stage)
//   (a job with "no_note": true, such as a <CODE>-move stage-only job, needs no flag)
// The note is note.html in the job's folder (or noteHtml in the job). Exits 1 on any failure, including a verify that
// does not match.
// job = { href: "/tickets/bug:<id>", title: "<new title>" (optional: renames the ticket through its Edit form),
//         marker: "<exact sentence from the note, unique to this ticket>", files: ["/abs/a.png"],
//         assign: "me" (the logged-in reviewer) | "<person name as shown in picker>" | null,
//         link: "<exact title of the bug / feature request / story>" (support tickets only),
//         stage: { action: "resolve" | "close" | "change" | null, text: "<one line>" (resolve/close only), to: "<stage name>" (change only) },
//         "change" uses the stage menu's Change stage: Backlog, Closed, Done, In progress, In review or Triage, exactly as the picker shows it.
//         kind: "Internal note" (default, the team) | "Comment" (anyone else: the requester, a colleague off the team),
//         followers: ["<Full Name>", ...] (added through Add a follower BEFORE the note; on a dev ticket, team members
//                    only, and only when the reviewer asked for them by name),
//         sprint: "<exact sprint name>" (add or move it to that sprint) | null (take it out of its sprint),
//         epic: "<exact epic title>" (add or move it to that epic) | null (take it out of its epic) }
//         move: true (only with sprint, when the reviewer asked: lets it leave a sprint that is still running),
//         Leave sprint or epic out to keep it as it is. Dev tickets only (bug, feature request, story); the names must
//         each match exactly one sprint or epic that is not archived (tickets.js lists them).
// On a support ticket, a Comment may reach only people who can open the ticket: everyone it mentions, and the person it
// is for, must be its reporter, a follower, its assignee or on the team, or be listed in `followers` (SKILL.md, Who can
// open a ticket); otherwise the job is refused.
// Support tickets move through In progress (SKILL.md, In progress): on a support ticket still in Triage or Backlog, a
// Comment job with no stage of its own also changes it to In progress, and a Resolve, or a change to In review or
// Done, goes to In progress first. Close without doing it does not (nothing was worked). Dev tickets are never moved
// this way. --dry reports it as "via".
// The Email and Text tabs are broken: never used. Mentions are links, <a href="/people/<key>">@Full Name</a> (people.js);
// before posting each is checked against the person record and against who the app will tell for this kind, and after
// posting the stored note must hold every one as [@Full Name](/people/<key>). The writer (the reviewer) is never told.
// The ONLY way tickets change: through the web app's own screens, as the logged-in reviewer. One ticket per run.
// Steps, in order: followers, title, note, files, assign, link, stage, then reload and verify. Every step is skipped if already done,
// so a rerun after a failure picks up where it stopped.
const { BASE, SITE } = require('./site.js');
const { openTab } = require('./tab.js');
const fs = require('fs'), path = require('path');
const job = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const DRY = process.argv.includes('--dry');
let step = 'load';   // the step in progress, reported as failedAt when something goes wrong
const fail = e => { console.log(JSON.stringify({ href: job.href, failedAt: step, error: e.message.split('\n')[0],
  hint: 'If a button or box was not found, the login may not have permission for this step: stop and tell the reviewer. Earlier steps are done; a rerun skips them.' })); process.exit(1); };
// The note is note.html beside the job (agents never put noteHtml in job.json). Without it, a job would assign/resolve with no note.
// A job names its site ("site": "staging"); without one it is production. Refuse to post a job on the other site.
if ((job.site || 'prod') !== SITE) fail(new Error(`site: this job is for ${job.site || 'prod'} but the command runs on ${SITE} (set ADVOSY_SITE=staging for a staging job)`));
if (!job.noteHtml) { const np = path.join(path.dirname(process.argv[2]), 'note.html'); if (fs.existsSync(np)) job.noteHtml = fs.readFileSync(np, 'utf8').trim(); }
if (!job.noteHtml && !job.no_note && !process.argv.includes('--no-note')) fail(new Error('no note: put note.html beside the job (or set "no_note": true in a stage-only job, or pass --no-note)'));
const { lintJob } = require('./lint.js');
const { runInPage } = require('./query.js');
(async () => {
  step = 'lint';
  const problems = lintJob(job); if (problems.length) throw new Error('lint: ' + problems.join('; '));
  step = 'load';
  const { page, done } = await openTab();
  try {
  const log = [];
  const act = () => page.getByRole('region', { name: 'Activity' });   // the ticket's notes and the composer
  const filesRegion = page.getByRole('region', { name: 'Files' });
  const titleNow = async () => (await page.locator('[data-test=ticket-title]').first().innerText()).trim();
  const stageText = async () => (await page.locator('[data-test=ticket-stage]').first().innerText()).trim();
  const assignedNow = async () => (await page.locator('dl').first().innerText()).split('\n')[1];   // first details list: "Assignee" then the name
  const me = async () => (await runInPage(page, 'RETURN $auth.person.name.full'))[0];
  // open the ticket and wait until the note editor is ready
  const load = async () => { await page.goto(BASE + job.href); await page.waitForTimeout(5000); await page.locator('.ProseMirror[contenteditable="true"]:visible').first().waitFor(); await page.waitForTimeout(2000); };
  await load();

  // 0. mentions: each link must name the person its key belongs to, and the app must tell them for this kind.
  //    Who is told is the same rule as people.js; keep the two in step.
  const KIND = job.kind || 'Internal note';
  const ticketId = job.href.replace(/^\/tickets\//, '');
  const mentions = [...(job.noteHtml || '').matchAll(/<a\s[^>]*href="\/people\/([A-Za-z0-9]+)"[^>]*>\s*@([^<]+?)\s*<\/a>/g)].map(m => ({ key: m[1], label: m[2].replace(/&amp;/g, '&') }));
  // Notes post as the person running the skill: what they did is "I", only other people are named (lint.js).
  step = 'voice';
  if (job.noteHtml) {
    const who = await me() || '';
    if (require('./lint.js').namesPoster(job.noteHtml, who))
      throw new Error(`voice: the note names ${who}, who is posting it; write what they did as "I" ("I tested", "my")`);
  }
  step = 'mentions';
  for (const m of mentions) {
    // the person's name; their active seats; the ticket's reporter
    const [[name], seats, [reporter]] = await runInPage(page, `SELECT VALUE name.full FROM person:⟨${m.key}⟩; SELECT VALUE array::flatten(->_accountable_[WHERE active = true]->seat.{ name, dept: department.name }) FROM user WHERE person = person:⟨${m.key}⟩; SELECT VALUE record::id(creator.person) FROM ${ticketId}`);
    if (name !== m.label) throw new Error(`mention @${m.label}: /people/${m.key} is ${name ? '"' + name + '"' : 'nobody'}`);
    const all = (seats || []).flat(2);
    // Comment: any active seat holder, or the reporter. Internal note: only Tech and Tools or Integrator seat holders.
    const onTeam = all.some(s => s.dept === 'Tech and Tools' || s.name === 'Tech and Tools' || s.name === 'Integrator');
    const isReporter = String(reporter) === m.key;
    // Anything to the team (who will take it, a nudge) is an Internal note: the requester can read a Comment, and the
    // board would read a question in a Comment as one for the requester.
    if (KIND === 'Comment' && onTeam && !isReporter) throw new Error(`mention @${m.label}: on the team and not the requester, so this belongs in an Internal note (a separate job from the Comment to the requester)`);
    const told = KIND === 'Comment' ? all.length > 0 || isReporter : onTeam;
    if (!told) throw new Error(`mention @${m.label}: the app will not tell them in ${KIND === 'Comment' ? 'a Comment (no active seat, not the reporter)' : 'an Internal note (not on the team): use a Comment'}`);
  }

  // 0b. who can open it: on a support ticket a Comment reaches only people who can open the ticket, so everyone it
  //     mentions and the person it is for must already be in its audience or be added as followers by this job.
  step = 'followers check';
  const follow = require('./follow.js');
  const run = q => runInPage(page, q);
  const wantFollow = job.followers || [];
  // On a dev ticket a follower must be on the team, added because the reviewer asked (follow.js --asked checks it).
  const followOpts = { asked: !follow.isSupport(ticketId) };
  // sprint / epic: dev tickets only, and each name must be exactly one sprint or one epic that is not archived
  step = 'plan check';
  const PLAN = ['sprint', 'epic'].filter(k => k in job);
  if (PLAN.length && follow.isSupport(ticketId)) throw new Error('sprint/epic: only a dev ticket can be in a sprint or an epic');
  const planNow = async () => (await runInPage(page, `SELECT VALUE { sprint: sprint.name, epic: epic.title } FROM ${ticketId}`))[0][0] || {};
  for (const k of PLAN) if (job[k] !== null) {
    const [n] = await runInPage(page, k === 'sprint' ? `SELECT VALUE id FROM sprint WHERE name = ${JSON.stringify(job.sprint)}`
      : `SELECT VALUE id FROM epic WHERE title = ${JSON.stringify(job.epic)} AND array::len(<-_term_<-taxonomy[WHERE name = 'Archived' AND parent.name = 'Ticket Archive']) = 0`);
    if ((n || []).length !== 1) throw new Error(`${k}: ${(n || []).length} ${k === 'sprint' ? 'sprints are named' : 'epics (not archived) are titled'} "${job[k]}", need exactly 1`);
  }
  // A ticket already in a running sprint is someone's sprint work: moving it to another sprint, or taking it out, needs
  // "move": true in the job, set only when the reviewer asked for that move (SKILL.md, Adding work mid-sprint).
  if ('sprint' in job && job.move !== true) {
    const [[cur]] = await runInPage(page, `SELECT VALUE { name: sprint.name, running: sprint.ends > time::now() } FROM ${ticketId} WHERE sprint != NONE`);
    if (cur && cur.running && cur.name !== job.sprint) throw new Error(`sprint: ${ticketId} is already in the running sprint "${cur.name}"; ${job.sprint === null ? 'taking it out' : `moving it to "${job.sprint}"`} needs "move": true in the job, and only when the reviewer asked for it`);
  }
  if (follow.isSupport(ticketId) && KIND === 'Comment') {
    const aud = await follow.audience(run, ticketId);
    const out = await follow.outsiders(run, ticketId, [...mentions.map(m => m.key), aud.forKey].filter(Boolean));
    const missing = out.filter(p => !wantFollow.includes(p.name));
    if (missing.length) throw new Error(`followers: ${missing.map(p => p.name || p.key).join(', ')} cannot open this ticket, so the Comment would reach them as a link to "Ticket not found". Add "followers": [${missing.map(p => JSON.stringify(p.name)).join(', ')}] to the job (SKILL.md, Who can open a ticket)`);
  }

  // Support work goes through In progress (header): 'auto' = a Comment with no stage of its own, 'via' = Resolve,
  // In review or Done from Triage or Backlog. Read again at the stage step (assigning can move Triage to Backlog).
  const throughWork = async () => {
    if (!ticketId.startsWith('support:') || !['Triage', 'Backlog'].includes(await stageText())) return null;
    const st = job.stage || {};
    if (st.action === 'resolve' || (st.action === 'change' && ['In review', 'Done'].includes(st.to))) return 'via';
    return !st.action && KIND === 'Comment' && job.noteHtml ? 'auto' : null;
  };

  // --dry: report what each step would do, then stop
  if (DRY) {
    const via = await throughWork();
    // open each Sprint / Epic menu and check the choice is offered, then close it without choosing
    const offered = {};
    for (const k of PLAN) if (job[k] !== null && ((await planNow())[k] || null) !== job[k]) {
      const btn = page.locator(`[data-test=ticket-${k}-change]`);
      if (!await btn.count()) { offered[k] = 'NOT OFFERED: no "Add to" / "Change" link (no permission, or the ticket is archived)'; continue; }
      await btn.click(); await page.waitForTimeout(1000);
      const n = await page.getByRole('menuitem', { name: job[k], exact: true }).count();
      offered[k] = n === 1 ? 'in the menu' : `menu has ${n} items named "${job[k]}"`;
      await page.keyboard.press('Escape'); await page.waitForTimeout(600);
    }
    const a = await act().innerText(), have = await filesRegion.innerText();
    console.log(JSON.stringify({ dry: true, href: job.href,
      stage: await stageText(), assigned: await assignedNow(),
      followers: await follow.addFollowers(page, ticketId, wantFollow, { dry: true, ...followOpts }),
      ...Object.fromEntries(await Promise.all(PLAN.map(async k => { const now = (await planNow())[k] || null; return [k, now === job[k] ? 'already ' + (now || 'in none') : (now || 'none') + ' -> ' + (job[k] || 'none') + (offered[k] ? ' (' + offered[k] + ')' : '')]; }))),
      note: !job.noteHtml ? 'none (--no-note)' : a.includes(job.marker) ? 'already there (would skip)' : 'would post', kind: KIND, mentions: mentions.map(m => m.label),
      files: (job.files || []).map(f => (have.includes(path.basename(f)) ? 'skip ' : 'upload ') + path.basename(f)),
      title: job.title ? ((await titleNow()) === job.title.trim() ? 'already' : JSON.stringify(await titleNow()) + ' -> ' + JSON.stringify(job.title.trim())) : 'unchanged',
      assign: job.assign || 'unchanged', link: job.link || 'none', stageAction: (via ? 'In progress' + (via === 'via' ? ', then ' : '') : '') + (job.stage?.action ? job.stage.action + (job.stage.to ? ' to ' + job.stage.to : '') : via ? '' : 'none') }));
    await done(); process.exit(0);
  }

  // 1. followers first, so the notice the note sends opens for them (each skipped if they can already open it)
  step = 'followers';
  if (wantFollow.length) log.push(...await follow.addFollowers(page, ticketId, wantFollow, followOpts));

  // 1a. title: the ticket's Edit (action bar), its Title box, Save. Any ticket kind; lint keeps it under 46 characters.
  step = 'title';
  if (job.title) {
    if (await titleNow() === job.title.trim()) log.push('title: already "' + job.title.trim() + '"');
    else {
      // the first Edit that opens a form with a Title box and Save (the description section has an Edit of its own)
      const edits = page.getByRole('button', { name: 'Edit', exact: true });
      let box = null;
      for (let i = 0; i < await edits.count() && !box; i++) {
        await edits.nth(i).click(); await page.waitForTimeout(2000);
        const f = page.locator('form').filter({ has: page.getByRole('button', { name: 'Save', exact: true }) }).filter({ has: page.getByLabel('Title', { exact: true }) });
        if (await f.count()) box = f.last();
      }
      if (!box) throw new Error('no Edit form with a Title box (the login may not be offered Edit on this ticket)');
      await box.getByLabel('Title', { exact: true }).fill(job.title.trim());
      await box.getByRole('button', { name: 'Save', exact: true }).click(); await page.waitForTimeout(3500);
      log.push('title: "' + job.title.trim() + '"');
    }
  }

  // 1b. note (skipped when the marker is already on the ticket, e.g. on a rerun)
  step = 'note';
  if (!job.noteHtml) log.push('note: none in this job');
  else if ((await act().innerText()).includes(job.marker)) log.push('note: already there');
  else {
    await page.locator('.ProseMirror[contenteditable="true"]:visible').first().waitFor(); await page.waitForTimeout(1500);
    // the composer tab first: switching it after the text is in could clear the editor
    const kindBtn = act().locator('[data-test="ticket-composer-kinds"]').getByRole('button', { name: KIND, exact: true });
    if (await kindBtn.getAttribute('aria-pressed') !== 'true') { await kindBtn.click(); await page.waitForTimeout(1200); }
    await page.locator('.ProseMirror[contenteditable="true"]:visible').first().waitFor();
    // The editor's own command (Tiptap setContent), not a simulated paste: the paste proved unreliable.
    const landed = await page.evaluate((html) => {
      // each composer tab has its own editor; the hidden ones stay in the page, so take the one showing
      const ed = [...document.querySelectorAll('.ProseMirror[contenteditable="true"]')].find(e => e.offsetWidth || e.offsetHeight);
      if (!ed?.editor) return false;
      ed.editor.commands.setContent(html, true);   // true = emit an update, so the app sees the text and enables Save
      return ed.innerText.trim().length > 0;
    }, job.noteHtml);
    if (!landed) throw new Error('could not put the note in the editor');
    if (await kindBtn.getAttribute('aria-pressed') !== 'true') throw new Error(KIND + ' is not selected');
    const save = act().getByRole('button', { name: 'Save', exact: true });
    for (let i = 0; i < 20 && await save.isDisabled(); i++) await page.waitForTimeout(250);   // up to 5 seconds
    if (await save.isDisabled()) throw new Error('note did not land in the editor (Save still disabled)');
    await save.click(); await page.waitForTimeout(3000);
    log.push('note: posted');
  }

  // 2. files (a file whose name is already in the Files list is skipped, so give screenshots names unique to the ticket)
  step = 'files';
  const have = await filesRegion.innerText();
  const todo = (job.files || []).filter(f => !have.includes(path.basename(f)));
  if (todo.length) {
    const [ch] = await Promise.all([page.waitForEvent('filechooser'), filesRegion.getByRole('button', { name: 'Add', exact: true }).click()]);
    await ch.setFiles(todo); await page.waitForTimeout(1000);
    const sel = (await filesRegion.innerText()).match(/(\d+) file\(s\) selected/)?.[1];
    if (sel !== String(todo.length)) throw new Error('selected ' + sel + ' files, expected ' + todo.length);
    await filesRegion.getByRole('button', { name: /^Upload( \(\d+\))?$/ }).click(); await page.waitForTimeout(7000);
    log.push('files: uploaded ' + todo.length);
  } else log.push('files: none to add');

  // 3. assign ("me" = one click on Assign to me; anyone else through the Assign picker)
  step = 'assign';
  if (job.assign) {
    const want = job.assign === 'me' ? await me() : job.assign;
    if ((await assignedNow()) === want) log.push('assign: already ' + want);
    else if (job.assign === 'me') { await page.getByRole('button', { name: 'Assign to me' }).click(); await page.waitForTimeout(2500); log.push('assign: me'); }
    else {
      await page.getByRole('button', { name: 'Assign', exact: true }).click(); await page.waitForTimeout(1500);
      const form = page.locator('form').filter({ hasText: 'A person or seat' }).last();
      await form.getByText('Pick a person or seat').click(); await page.waitForTimeout(800);
      await page.keyboard.type(want.split(' ')[0], { delay: 60 }); await page.waitForTimeout(2500);   // search by first name
      await page.locator('[role=option]', { hasText: want }).first().click(); await page.waitForTimeout(600);
      await form.getByRole('button', { name: 'Submit' }).click(); await page.waitForTimeout(3000);
      log.push('assign: ' + want);
    }
  }

  // 3b. link (support ticket only): job.link = exact title of the bug / feature request / story. It must match one option.
  step = 'link';
  if (job.link) {
    const linksTxt = await page.locator('main').innerText();
    if (linksTxt.split('Linked tickets')[1]?.includes(job.link)) log.push('link: already linked');
    else {
      await page.getByRole('button', { name: 'Link to a dev ticket' }).first().click(); await page.waitForTimeout(1500);
      const form = page.locator('form').filter({ hasText: 'Dev ticket' }).last();
      await form.getByText('Pick dev ticket').click(); await page.waitForTimeout(800);
      await page.keyboard.type(job.link.slice(0, 40), { delay: 40 }); await page.waitForTimeout(2500);
      const opt = page.locator('[role=option]').filter({ hasText: job.link });
      if (await opt.count() !== 1) throw new Error('link: expected 1 match for "' + job.link + '", got ' + await opt.count());
      await opt.first().click(); await page.waitForTimeout(600);
      await form.getByRole('button', { name: 'Submit' }).click(); await page.waitForTimeout(3500);
      log.push('link: ' + job.link);
    }
  }

  // 4. stage: "change" picks a stage; "resolve" / "close" use the menu items that ask for one line
  step = 'stage';
  const FINISHED = /done|closed|resolved|won/i;   // stage names that mean resolve/close already happened
  const STAGES = ['Backlog', 'Closed', 'Done', 'In progress', 'In review', 'Triage'];
  const changeStage = async to => {
    if (!STAGES.includes(to)) throw new Error('stage.to must be one of: ' + STAGES.join(', '));
    const stageNow = await stageText();
    if (stageNow === to) { log.push('stage: already ' + stageNow); return; }
    await page.getByRole('button', { name: /Stage: .* Change it/ }).click(); await page.waitForTimeout(800);
    await page.getByRole('menuitem', { name: 'Change stage' }).click(); await page.waitForTimeout(1500);
    const form = page.locator('form').filter({ hasText: 'Put a ticket in the stage you pick.' }).last();
    await form.getByRole('button', { name: 'Show popup' }).click(); await page.waitForTimeout(1200);
    const opt = page.locator('[role=option]').filter({ hasText: new RegExp('^\\s*' + to + '\\s*$') });
    if (await opt.count() !== 1) throw new Error('stage picker: expected 1 option "' + to + '", got ' + await opt.count());
    await opt.click(); await page.waitForTimeout(800);
    await form.getByRole('button', { name: 'Submit' }).click(); await page.waitForTimeout(3500);
    log.push('stage: changed to ' + to);
  };
  const via = await throughWork();
  if (via) await changeStage('In progress');
  if (job.stage?.action === 'change') await changeStage(job.stage.to);
  else if (job.stage?.action) {
    const stageNow = await stageText();
    if (FINISHED.test(stageNow)) log.push('stage: already ' + stageNow);
    else {
      const item = job.stage.action === 'resolve' ? 'Resolve' : 'Close without doing it';
      await page.getByRole('button', { name: /Stage: .* Change it/ }).click(); await page.waitForTimeout(800);
      await page.getByRole('menuitem', { name: item }).click(); await page.waitForTimeout(1500);
      // the one line, saved by the app as a second note: a rich-text editor (contenteditable) now, a textarea before
      const form = page.locator('form').filter({ has: page.locator('textarea, [contenteditable=true]') }).last();
      const rich = form.locator('[contenteditable=true]').first();
      if (await rich.count()) { await rich.click(); await page.keyboard.insertText(job.stage.text); await page.waitForTimeout(300); }
      else await form.locator('textarea').first().fill(job.stage.text);
      await form.getByRole('button', { name: 'Submit' }).click(); await page.waitForTimeout(3500);
      log.push('stage: ' + item);
    }
  }

  // 4b. sprint and epic: the ticket's own Sprint / Epic line in Details ("Add to a sprint" or "Change" opens a menu of
  //     every sprint, or every epic not archived; "Remove" takes it out). Each submits the app's Sprint / Epic form.
  for (const k of PLAN) {
    step = k;
    const now = (await planNow())[k] || null;
    if (now === job[k]) { log.push(`${k}: already ${now || 'in none'}`); continue; }
    if (job[k] === null) await page.locator(`[data-test=ticket-${k}-remove]`).click();
    else {
      await page.locator(`[data-test=ticket-${k}-change]`).click(); await page.waitForTimeout(1000);
      const item = page.getByRole('menuitem', { name: job[k], exact: true });
      if (await item.count() !== 1) throw new Error(`${k} menu: expected 1 item "${job[k]}", got ${await item.count()}`);
      await item.click();
    }
    await page.waitForTimeout(3500);
    log.push(`${k}: ${now || 'none'} -> ${job[k] || 'none'}`);
  }

  // 5. verify: reload and compare the real state with the job
  step = 'verify';
  await load();
  const a = await act().innerText();
  const filesNow = await filesRegion.innerText();
  const state = {
    stage: await stageText(),
    assigned: await assignedNow(),
    files: filesNow.match(/\((\d+)\)/)?.[1] ?? '0',
    noteCount: job.marker ? a.split(job.marker).length - 1 : undefined,
    linked: job.link ? (await page.locator('main').innerText()).split('Linked tickets')[1]?.includes(job.link) : undefined
  };
  if (job.noteHtml && state.noteCount !== 1) throw new Error('note appears ' + state.noteCount + ' times after posting, expected 1');
  // the stored record must hold the note once, in the right kind, with every mention stored as a mention
  if (job.noteHtml && job.marker) {
    step = 'verify note';
    const [[entries]] = await runInPage(page, `SELECT VALUE ->_action_->note_entry.{ text: description, private } FROM ${ticketId}`);
    const stored = (entries || []).filter(e => (e.text || '').includes(job.marker));
    if (stored.length !== 1) throw new Error('stored note with the marker: found ' + stored.length);
    if (stored[0].private !== (KIND !== 'Comment')) throw new Error('note was stored as ' + (stored[0].private ? 'an Internal note' : 'a Comment') + ', wanted ' + KIND);
    for (const m of mentions) if (!stored[0].text.includes(`[@${m.label}](/people/${m.key})`)) throw new Error(`mention @${m.label} was not stored as a mention`);
    state.kind = KIND; state.mentions = mentions.map(m => m.label);
  }
  step = 'verify';
  const missing = (job.files || []).filter(f => !filesNow.includes(path.basename(f)));
  if (missing.length) throw new Error('not in Files after posting: ' + missing.map(f => path.basename(f)).join(', '));
  if (job.link && !state.linked) throw new Error('link not shown after posting');
  if (wantFollow.length) {
    const left = await follow.outsiders(run, ticketId, (await run(`SELECT VALUE record::id(id) FROM person WHERE name.full INSIDE [${wantFollow.map(n => JSON.stringify(n)).join(',')}]`))[0] || []);
    if (left.length) throw new Error('still cannot open the ticket after posting: ' + left.map(p => p.name).join(', '));
    state.followers = wantFollow;
  }
  if (via === 'auto' && state.stage !== 'In progress') throw new Error('stage is ' + state.stage + ' after posting, wanted In progress');
  if (job.stage?.action === 'change' && state.stage !== job.stage.to) throw new Error('stage is ' + state.stage + ' after posting, wanted ' + job.stage.to);
  if (['resolve', 'close'].includes(job.stage?.action) && !FINISHED.test(state.stage)) throw new Error('stage is ' + state.stage + ' after posting, wanted it resolved/closed');
  if (job.assign && state.assigned !== (job.assign === 'me' ? await me() : job.assign)) throw new Error('assigned to ' + state.assigned + ' after posting');
  if (job.title) {
    const [[stored]] = await runInPage(page, `SELECT VALUE title FROM ${ticketId}`);
    if ((stored || '').trim() !== job.title.trim()) throw new Error('title is "' + stored + '" after posting, wanted "' + job.title.trim() + '"');
    state.title = stored;
  }
  if (PLAN.length) {
    step = 'verify plan';
    const p = await planNow();
    for (const k of PLAN) { if ((p[k] || null) !== job[k]) throw new Error(`${k} is ${p[k] || 'none'} after posting, wanted ${job[k] || 'none'}`); state[k] = p[k] || null; }
  }
  console.log(JSON.stringify({ href: job.href, log, state }));
  } finally { await done(); }
  process.exit(0);
})().catch(fail);
