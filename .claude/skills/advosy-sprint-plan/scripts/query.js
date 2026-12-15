// Usage: node query.js [--out <file.json>] "<SurrealQL>"
// READ-ONLY database reads through the app's own logged-in connection, in your own tab of the shared browser.
// Tickets are only ever CHANGED through the web app's own screens (post.js, report.js, convert.js), never here.
// Guards (guard() below), applied to every statement:
//   - it must start with SELECT, INFO FOR TABLE or RETURN
//   - no write word outside quoted strings (field names like `update` included, so such a field must be read with
//     SELECT *); inside '...' or "..." words are data, so a path like 'create-a-new-user' is fine
//   - no backslash inside quoted strings or identifiers (`x`, ⟨x⟩) and no comments, so where a string starts and
//     ends is never in doubt
//   - no fn::/http::/api:: calls
//   - no INFO FOR DB/NS/ROOT/USER/INDEX, except exactly RETURN object::keys((INFO FOR DB).<part>) (names only)
//   - no parameters ($name) except SurrealDB's built-in ones and closure arguments (|$a| ...): a parameter can hold
//     a secret (for example the Google service-account key)
// Output is compact JSON; screen output is cut at 20000 characters, --out saves all of it.
// Also a module: run(sql) opens its own tab; runInPage(page, sql) reuses a page the caller already has open.
const { BASE, SITE } = require('./site.js');
const { openTab } = require('./tab.js');
const WRITE = /\b(CREATE|UPDATE|UPSERT|DELETE|RELATE|INSERT|DEFINE|REMOVE|ALTER|KILL|LIVE|USE|COMMIT|BEGIN|CANCEL|LET|SLEEP|REBUILD|ACCESS|THROW)\b/i;
// Parameters SurrealDB sets itself. None of them holds a stored secret.
const BUILTIN_PARAMS = new Set(['auth', 'session', 'token', 'access', 'this', 'parent', 'value', 'input', 'before', 'after', 'event']);
// Blank out the inside of quoted strings (same length, quotes kept), so the checks below see only the query's own
// words. Anything that could make a string's edges ambiguous is refused instead of guessed at: a backslash inside a
// string or quoted identifier, an unclosed one, and a comment outside them.
function mask(q) {
  let out = '';
  for (let i = 0; i < q.length;) {
    const c = q[i];
    if (c === "'" || c === '"') {
      const j = q.indexOf(c, i + 1);
      if (j < 0) throw new Error('refused, unclosed string: ' + q);
      if (q.slice(i + 1, j).includes('\\')) throw new Error('refused, backslash in a string: ' + q);
      out += c + ' '.repeat(j - i - 1) + c; i = j + 1; continue;
    }
    // a quoted identifier (`name`, ⟨key⟩) is kept as it is (still checked) and skipped, so a quote inside it opens nothing
    if (c === '`' || c === '⟨') {
      const j = q.indexOf(c === '`' ? '`' : '⟩', i + 1);
      if (j < 0) throw new Error('refused, unclosed identifier: ' + q);
      if (q.slice(i + 1, j).includes('\\')) throw new Error('refused, backslash in an identifier: ' + q);
      out += q.slice(i, j + 1); i = j + 1; continue;
    }
    if (c === '⟩' || c === '#' || q.startsWith('--', i) || q.startsWith('//', i) || q.startsWith('/*', i))
      throw new Error('refused, comment: ' + q);
    out += c; i++;
  }
  return out;
}
function guard(q) {
  const src = q.trim().replace(/;\s*$/, '');
  const masked = mask(src);
  // Split into statements at the ';' outside strings (same positions in src and masked).
  const stmts = [], checks = []; let from = 0;
  for (let i = 0; i <= masked.length; i++) if (i === masked.length || masked[i] === ';') {
    stmts.push(src.slice(from, i).trim()); checks.push(masked.slice(from, i).trim()); from = i + 1;
  }
  for (const s of checks) {
    if (!/^(SELECT|INFO FOR TABLE|RETURN)\b/i.test(s)) throw new Error('refused, not a read statement: ' + s);
    if (WRITE.test(s)) throw new Error('refused, write keyword: ' + s);
    if (/\bfn::|\bhttp::|\bapi::/i.test(s)) throw new Error('refused, custom or http function call: ' + s);
    // Any INFO FOR other than TABLE can print parameter values (secrets), even inside brackets: (INFO FOR DB).
    // The one exception lists names only, and must be the whole statement.
    const namesOnly = /^RETURN\s+object::keys\(\(INFO FOR DB\)\.[a-z_]+\)\s*$/i.test(s);
    if (/\bINFO\s+FOR\s+(?!TABLE\b)/i.test(s) && !namesOnly) throw new Error('refused, could print secrets: ' + s);
    // Parameters: only built-ins and the arguments of closures written in this statement (|$a, $b| ...).
    const closureArgs = new Set([...s.matchAll(/\|([^|]*)\|/g)].flatMap(m => [...m[1].matchAll(/\$(\w+)/g)].map(x => x[1])));
    for (const [, name] of s.matchAll(/\$(\w+)/g))
      if (!BUILTIN_PARAMS.has(name.toLowerCase()) && !closureArgs.has(name)) throw new Error('refused, parameter $' + name + ' (parameters can hold secrets): ' + s);
  }
  return stmts.filter(Boolean).join('; ');
}
// Run guarded SQL in an already open page of the app. Returns the result array (one entry per statement).
async function runInPage(page, sql) {
  const q = guard(sql);
  if (!page.url().startsWith(BASE)) { await page.goto(BASE + '/tickets'); }
  // wait up to 10 seconds for the app to create its database connection
  for (let i = 0; i < 40; i++) { if (await page.evaluate(() => !!document.querySelector('#__nuxt')?.__vue_app__?.config?.globalProperties?.$db)) break; await page.waitForTimeout(250); }
  const out = await page.evaluate(async (sql) => {
    const app = document.querySelector('#__nuxt')?.__vue_app__;
    const db = app?.config?.globalProperties?.$db || app?.$nuxt?.$db;
    if (!db) return { error: 'app database connection not found' };
    // JSON round trip so the result can leave the page: big integers become numbers, record ids become "table:id"
    try { return { result: JSON.parse(JSON.stringify(await db.query(sql), (k, v) => typeof v === 'bigint' ? Number(v) : (v && v.tb && v.id !== undefined ? v.tb + ':' + v.id : v))) }; }
    catch (e) { return { error: String(e.message || e) }; }
  }, q);
  if (out.error) throw new Error(out.error);
  return out.result;
}
// Open a tab, run, close the tab.
async function run(sql) { const { page, done } = await openTab(); try { return await runInPage(page, sql); } finally { await done(); } }
module.exports = { guard, runInPage, run };
// Command line: everything after the options is the query.
if (require.main === module) {
  const args = process.argv.slice(2);
  const oi = args.indexOf('--out'); const outFile = oi >= 0 ? args.splice(oi, 2)[1] : null;
  run(args.join(' ')).then(r => {
    const json = JSON.stringify(r);
    if (outFile) { require('fs').writeFileSync(outFile, json); console.log('saved', json.length, 'characters to', outFile); }
    else console.log(json.length > 20000 ? json.slice(0, 20000) + '\n... cut at 20000 characters, use --out <file>' : json);
    process.exit(0);
  }).catch(e => { console.log('ERR', e.message.split('\n')[0]); process.exit(1); });
}
