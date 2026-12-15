// Usage: node follow.js <ticket href> "<Full Name>" ["<Full Name>" ...] [--dry] [--asked]
// Adds each person as a FOLLOWER of a support ticket through the ticket's own Details, Followers, "Add a follower"
// form (pick the person, Submit), as the logged-in reviewer, then reads the followers back and fails unless every one
// is there. A follower can open the ticket, read its Comments (never the Internal notes), comment, and is told of each
// new Comment; nobody else off the team can open it (SKILL.md, Who can open a ticket).
// Skips anyone already in the ticket's audience (the reporter, a follower, the assignee, a Tech and Tools or
// Integrator seat holder). Refuses: a dev ticket (bug, feature request, story...; people off the team are told, never
// added: SKILL.md, Dev tickets), a person with no active login, a name that is not exactly one person.
// --dry opens the form, picks nobody and submits nothing; it prints who would be added.
// --asked: the reviewer asked by name for these people to follow (to hear of its Comments). Adds a team member too,
// on any ticket kind, dev tickets included, unless they already follow it. Someone off the team still cannot be
// added to a dev ticket.
// Also a module: audience(runner, ticketId), outsiders(runner, ticketId, personKeys) and addFollowers, used by post.js.
const { BASE } = require('./site.js');
const { openTab } = require('./tab.js');
const { runInPage } = require('./query.js');

const TEAM_SEAT = "name = 'Tech and Tools' OR name = 'Integrator' OR department.name = 'Tech and Tools'";
const key = s => String(s || '').replace(/^person:/, '').replace(/^⟨|⟩$/g, '').replace(/^`|`$/g, '');
const isSupport = id => id.startsWith('support:');

// Who can open this ticket today, as person keys: its reporter, followers and current assignee (a person, or the
// active holders of the assigned seat). Plus who it is for (a support ticket's requested_for), which does NOT open it.
async function audience(run, ticketId) {
  const [[t]] = await run(`SELECT <string>requested_for AS for_key, <string>creator.person AS reporter_key, (<-_follows_<-user).map(|$u| <string>$u.person) AS follower_keys, array::flatten(<-_assigned_[WHERE until = NONE].map(|$a| IF record::tb($a.assignee) = 'user' { [<string>$a.assignee.person] } ELSE { ($a.assignee<-_accountable_[WHERE active = true]<-user).map(|$u| <string>$u.person) })) AS assignee_keys FROM ${ticketId}`);
  const forKey = t.for_key && t.for_key !== 'NONE' ? key(t.for_key) : null;
  return { forKey, reporter: key(t.reporter_key), followers: (t.follower_keys || []).map(key), assignees: (t.assignee_keys || []).map(key) };
}

// For each person key: their name, their active login (a follower is a login), whether they hold a team seat, and
// whether they can already open the ticket. Returns those who cannot: the people to add as followers.
async function outsiders(run, ticketId, keys) {
  const want = [...new Set(keys.map(key).filter(Boolean))];
  if (!want.length) return [];
  const a = await audience(run, ticketId);
  const inside = new Set([a.reporter, ...a.followers, ...a.assignees]);
  const [rows] = await run(`SELECT record::id(id) AS key, name.full AS name, (SELECT VALUE { id: <string>id, team: array::len(->_accountable_[WHERE active = true]->seat[WHERE ${TEAM_SEAT}]) > 0 } FROM user WHERE person = $parent.id AND active = true) AS logins FROM person WHERE record::id(id) INSIDE [${want.map(k => JSON.stringify(k)).join(',')}]`);
  return want.map(k => {
    const p = (rows || []).find(r => key(r.key) === k) || { key: k, name: null, logins: [] };
    const logins = p.logins || [];
    return { key: k, name: p.name, login: logins[0]?.id || null, team: logins.some(l => l.team) };
  }).filter(p => !inside.has(p.key) && !p.team);
}

// Add people (by full name) as followers on the ticket open in `page`. Returns a log line per person.
async function addFollowers(page, ticketId, names, { dry = false, asked = false } = {}) {
  const run = q => runInPage(page, q);
  const log = [];
  if (!names.length) return log;
  if (!isSupport(ticketId) && !asked) throw new Error(`followers: ${ticketId} is a dev ticket; people off the team are not added as followers there (SKILL.md, Dev tickets)`);
  const [people] = await run(`SELECT record::id(id) AS key, name.full AS name FROM person WHERE name.full INSIDE [${names.map(n => JSON.stringify(n)).join(',')}]`);
  for (const n of names) {
    const found = (people || []).filter(p => p.name === n);
    if (found.length !== 1) throw new Error(`followers: ${found.length ? 'more than one person' : 'no person'} named "${n}"`);
    let p;
    if (asked) {
      const a = await audience(run, ticketId);
      if (a.followers.includes(key(found[0].key))) { log.push(`follower ${n}: already follows it`); continue; }
      const [[me]] = await run(`SELECT VALUE { login: (SELECT VALUE <string>id FROM user WHERE person = $parent.id AND active = true)[0], team: array::len((SELECT VALUE id FROM user WHERE person = $parent.id AND active = true)->_accountable_[WHERE active = true]->seat[WHERE ${TEAM_SEAT}]) > 0 } FROM person:⟨${key(found[0].key)}⟩`);
      if (!isSupport(ticketId) && !(me && me.team)) throw new Error(`followers: ${n} is off the team, so is never added to a dev ticket (SKILL.md, Dev tickets)`);
      p = { key: key(found[0].key), login: me && me.login };
    } else {
      [p] = await outsiders(run, ticketId, [found[0].key]).then(r => r.length ? r : [null]);
      if (!p) { log.push(`follower ${n}: already can open it (reporter, follower, assignee or team)`); continue; }
    }
    if (!p.login) throw new Error(`followers: ${n} has no active login, so cannot follow (SKILL.md, Reaching someone the app cannot tell)`);
    const line = page.locator('[data-test=ticket-detail-followers]');
    await line.locator('[data-test=ticket-follower-add]').click(); await page.waitForTimeout(2000);
    const form = page.locator('form').filter({ hasText: 'A follower reads this ticket' }).last();
    await form.waitFor({ timeout: 10000 });
    if (dry) { log.push(`follower ${n}: would add`); await page.keyboard.press('Escape'); await page.waitForTimeout(800); continue; }
    await form.getByText('Pick person').click(); await page.waitForTimeout(800);
    await page.keyboard.type(n.split(' ')[0], { delay: 60 }); await page.waitForTimeout(2500);   // search by first name
    const opt = page.locator('[role=option]').filter({ hasText: n });
    if (await opt.count() < 1) throw new Error(`followers: "${n}" is not offered in the person picker`);
    await opt.first().click(); await page.waitForTimeout(600);
    await form.getByRole('button', { name: 'Submit', exact: true }).click(); await page.waitForTimeout(3500);
    const after = await audience(run, ticketId);
    if (!after.followers.includes(p.key)) throw new Error(`followers: ${n} is not a follower after Submit (a refusal shows as a toast)`);
    log.push(`follower ${n}: added`);
  }
  return log;
}

module.exports = { audience, outsiders, addFollowers, isSupport };

if (require.main === module) {
  const args = process.argv.slice(2), dry = args.includes('--dry');
  const asked = args.includes('--asked');
  const [href, ...names] = args.filter(a => a !== '--dry' && a !== '--asked');
  if (!href || !names.length) { console.log('usage: node follow.js <ticket href> "<Full Name>" ... [--asked] [--dry]'); process.exit(1); }
  const ticketId = href.replace(/^\/(tickets|support)\//, '');
  (async () => {
    const { page, done } = await openTab();
    try {
      await page.goto(BASE + href); await page.waitForTimeout(6000);
      await page.locator('[data-test=ticket-detail-followers]').waitFor({ timeout: 15000 });
      console.log(JSON.stringify({ href, dry, log: await addFollowers(page, ticketId, names, { dry, asked }) }));
    } catch (e) { console.log(JSON.stringify({ href, error: String(e.message || e).split('\n')[0] })); process.exitCode = 1; }
    finally { await done(); }
  })();
}
