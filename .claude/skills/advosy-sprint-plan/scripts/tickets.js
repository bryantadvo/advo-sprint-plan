// Usage: node tickets.js <out dir>
// Reads everything sprint planning needs in one database read (query.js, read only) and writes three files:
//   <out dir>/tickets.json  every open ticket: the dev tickets (bug, feature request, story, spike) in full, and the
//                           open support tickets in short (for the related lines and the support links); plus the
//                           finished dev tickets a sprint holds (open: false), for checkin.py
//   <out dir>/sprints.json  every sprint: name, goal, starts, ends, its tickets, and whether it has ended
//   <out dir>/epics.json    every epic: title, description, archived, its tickets
//   <out dir>/team.json     who ran it (me), the team (Tech and Tools and Integrator seat holders, as follow.js) and
//                           each member's time off from 60 days back to 120 ahead: the days and whether it is
//                           approved, nothing else (no kind of leave, no notes). The app's own records, read only.
// Open means not archived and not in Done or Closed. Then prints a short summary: open dev tickets by type, how many
// sit in no sprint, and the sprints running or coming.
// build.py reads tickets.json (as --board) and sprints.json (as --sprints); post.js and sprint.js change things.
const fs = require('fs'), path = require('path');
const { run } = require('./query.js');
const out = process.argv[2];
if (!out) { console.log('usage: node tickets.js <out dir>'); process.exit(1); }

// A ticket's stage and severity are taxonomy terms linked by _term_ edges.
const STAGE = "(<-_term_<-taxonomy[WHERE parent.name = 'Ticket Stages'].name)[0]";
const ARCHIVED = "array::len(<-_term_<-taxonomy[WHERE name = 'Archived' AND parent.name = 'Ticket Archive']) > 0";
const TEAM_SEAT = "name = 'Tech and Tools' OR name = 'Integrator' OR department.name = 'Tech and Tools'";   // as follow.js
const SQL = `RETURN $auth.person.name.full;
SELECT <string>id AS id, record::tb(id) AS type, title, created, description, steps_to_reproduce AS steps, expected, actual,
  problem_statement AS problem, proposed_solution AS solution,
  ${STAGE} AS stage,
  (<-_term_[WHERE in.parent.name = 'Ticket Stages'].created)[0] AS stage_at,
  (<-_term_<-taxonomy[WHERE parent.name IN ['Severity', 'Bug Severity']].name)[0] AS severity,
  array::first(<-_assigned_[WHERE until = NONE].map(|$a| $a.assignee.person.name.full ?? $a.assignee.name)) AS assignee,
  creator.person.name.full AS reporter,
  (<-_follows_<-user).map(|$u| $u.person.name.full) AS followers,
  (<-_source_[WHERE record::tb(in) = 'support'].in).map(|$s| <string>$s) AS from_support,
  <string>sprint AS sprint_id, sprint.name AS sprint, <string>epic AS epic_id, epic.title AS epic,
  ->_source_->file.{ name, path } AS files,
  ${ARCHIVED} AS archived,
  ->_action_->note_entry.{ at: created, by: creator.person.name.full, note: description, comment: private = false } AS notes
FROM bug, feature_request, story, spike;
SELECT <string>id AS id, 'support' AS type, title, created, description, ${STAGE} AS stage, ${ARCHIVED} AS archived,
  array::first(<-_assigned_[WHERE until = NONE].map(|$a| $a.assignee.person.name.full ?? $a.assignee.name)) AS assignee,
  ->_action_->note_entry.{ at: created, note: description } AS notes
FROM support;
SELECT <string>id AS id, name, goal, starts, ends, created, creator.person.name.full AS creator, tickets.map(|$t| <string>$t) AS tickets FROM sprint ORDER BY starts;
SELECT <string>id AS id, title, description, created, ${ARCHIVED} AS archived, tickets.map(|$t| <string>$t) AS tickets FROM epic ORDER BY created;
SELECT name.full AS name, (->_requested_->time[WHERE end >= time::now() - 60d AND start <= time::now() + 120d].{ start, end,
  approved: array::len(<-_approved_) > 0, declined: array::len(<-_declined_) > 0, canceled: array::len(<-_canceled_) > 0 }) AS off
FROM person WHERE id INSIDE (SELECT VALUE person FROM user WHERE active = true AND array::len(->_accountable_[WHERE active = true]->seat[WHERE ${TEAM_SEAT}]) > 0)`;

const open = t => !t.archived && !['Done', 'Closed'].includes(t.stage);
const code = id => String(id).slice(-6).toUpperCase();

(async () => {
  const [me, dev, support, sprints, epics, team] = await run(SQL);
  fs.mkdirSync(out, { recursive: true });
  const now = Date.now();
  // finished dev tickets stay in when a sprint holds them, so checkin.py can count them (build.py skips them)
  const inASprint = new Set(sprints.flatMap(s => s.tickets || []));
  const tickets = [...dev.filter(t => open(t) || inASprint.has(t.id)), ...support.filter(open)].map(t => ({ code: code(t.id), open: open(t), ...t }));
  for (const t of tickets) {
    // a field the record does not have comes back missing (or as "NONE" when cast to a string): always null here
    for (const k of ['sprint_id', 'sprint', 'epic_id', 'epic', 'assignee', 'severity']) if (t[k] === 'NONE' || t[k] == null) t[k] = null;
    t.followers = t.followers || [];
    t.notes = (t.notes || []).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  }
  const S = sprints.map(s => ({ ...s, codes: (s.tickets || []).map(code), ended: !!s.ends && Date.parse(s.ends) < now }));
  const E = epics.map(e => ({ ...e, codes: (e.tickets || []).map(code) }));
  fs.writeFileSync(path.join(out, 'tickets.json'), JSON.stringify(tickets, null, 1));
  fs.writeFileSync(path.join(out, 'sprints.json'), JSON.stringify(S, null, 1));
  fs.writeFileSync(path.join(out, 'epics.json'), JSON.stringify(E, null, 1));
  // time off still standing: not declined or canceled; days as yyyy-mm-dd (a requested day is stored as UTC midnight)
  const T = team.map(p => ({ name: p.name, off: (p.off || []).filter(o => !o.declined && !o.canceled)
    .map(o => ({ from: String(o.start).slice(0, 10), to: String(o.end || o.start).slice(0, 10), approved: !!o.approved })) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  fs.writeFileSync(path.join(out, 'team.json'), JSON.stringify({ me, team: T }, null, 1));

  const openDev = tickets.filter(t => t.type !== 'support' && t.open);
  const byType = openDev.reduce((m, t) => (m[t.type] = (m[t.type] || 0) + 1, m), {});
  // a sprint still counts while it has not ended (running or coming)
  const live = S.filter(s => !s.ended);
  const liveIds = new Set(live.map(s => s.id));
  const noSprint = openDev.filter(t => !t.sprint_id || !liveIds.has(t.sprint_id));
  console.log(`logged in as ${me}`);
  console.log(`open dev tickets: ${openDev.length} (${Object.entries(byType).map(([k, v]) => v + ' ' + k).join(', ')}); open support: ${tickets.filter(t => t.type === 'support').length}`);
  console.log(`in no running or coming sprint: ${noSprint.length}`);
  for (const s of live) {
    const openIn = s.codes.filter(c => openDev.some(t => t.code === c));
    console.log(`sprint "${s.name}" ${String(s.starts).slice(0, 10)} to ${String(s.ends).slice(0, 10)}: ${openIn.length} open, ${s.codes.length - openIn.length} done or closed`);
  }
  console.log(`epics: ${E.filter(e => !e.archived).length} not archived; wrote tickets.json, sprints.json, epics.json, team.json to ${out}`);
  const soon = T.flatMap(p => p.off.filter(o => o.to >= new Date().toISOString().slice(0, 10)).map(o => `${p.name} ${o.from}${o.to !== o.from ? ' to ' + o.to : ''}${o.approved ? '' : ' (not approved yet)'}`));
  console.log(`team: ${T.map(p => p.name).join(', ')}; time off booked from today: ${soon.length ? soon.join('; ') : 'none'}`);
  process.exit(0);
})().catch(e => { console.log('ERR', e.message.split('\n')[0]); process.exit(1); });
