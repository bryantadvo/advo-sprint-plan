// Usage: node people.js "<Full Name>" ["<Full Name>" ...]
// Prints, per person, the mention to put in note.html, the same link the app's mention menu stores:
//   <a href="/people/<person key>">@<Full Name></a>
// and whether the app will tell them: an Internal note tells only mentioned holders of an active Tech and Tools or
// Integrator seat; a Comment tells mentioned active seat holders and the ticket's reporter. The writer is never told.
// Someone with no active seat cannot be told by the app at all: their work email is printed too, for a Google Chat
// or email message instead (SKILL.md, Reaching someone the app cannot tell).
// Read only (query.js).
const { run } = require('./query.js');
const names = process.argv.slice(2);
if (!names.length) { console.log('usage: node people.js "<Full Name>" ...'); process.exit(1); }
const q = s => JSON.stringify(s);
// the work address only (never a personal one); null when none is on file
const workEmail = e => (Array.isArray(e) ? (e.find(x => /work_email/.test(String(x.type))) || {}).address : null) || null;
(async () => {
  // every person with one of these exact names, then the active seats of their user accounts
  const [people] = await run(`SELECT record::id(id) AS key, name.full AS name, email FROM person WHERE name.full INSIDE [${names.map(q).join(',')}]`);
  const [users] = await run(`SELECT record::id(person) AS key, array::flatten(->_accountable_[WHERE active = true]->seat.{ name, dept: department.name }) AS seats FROM user WHERE person.name.full INSIDE [${names.map(q).join(',')}]`);
  let bad = 0;
  for (const n of names) {
    const found = people.filter(p => p.name === n);
    if (found.length !== 1) { bad++; console.log(JSON.stringify({ name: n, error: found.length ? 'more than one person has this name: pick by key' : 'no person with this exact full name' })); continue; }
    const key = String(found[0].key);
    const seats = users.filter(u => String(u.key) === key).flatMap(u => u.seats || []);
    // the same rule post.js checks before posting; keep the two in step
    const team = seats.some(s => s.dept === 'Tech and Tools' || s.name === 'Tech and Tools' || s.name === 'Integrator');
    console.log(JSON.stringify({ name: n, key, html: `<a href="/people/${key}">@${n}</a>`,
      internal_note_tells: team,
      // a team member is mentioned in an Internal note (post.js refuses a Comment to them unless they are the reporter)
      comment_tells: team ? 'use an Internal note (unless they reported the ticket)' : seats.length > 0 ? true : 'only if they reported the ticket',
      ...(seats.length ? {} : { no_active_seat: 'the app cannot tell them: Google Chat or email them', work_email: workEmail(found[0].email) }) }));
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('ERR', e.message.split('\n')[0]); process.exit(1); });
