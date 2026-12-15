#!/bin/bash
# Starts the shared browser if it is not running (its profile keeps the login across machine restarts),
# then reports whether it is logged in. Exit 0 = logged in, 2 = running but not logged in (run login.js),
# 1 = the browser could not be reached (see server.log).
# Logged in means the database answers, not just that the page loads: the app's connection expires after about an
# hour while the page still looks logged in (every read then fails with "Method not allowed").
cd "$(dirname "$0")"
# This skill's own browser and login: port 9334 and profiles/browser here (advosy-ticket-review uses 9333), or ADVOSY_PORT.
PORT="${ADVOSY_PORT:-9334}"
# Is the browser's debugging port answering? If not, start server.js in the background.
if ! curl -s -o /dev/null http://127.0.0.1:$PORT/json/version; then
  rm -f profiles/browser/SingletonLock          # left behind when the machine restarted with the browser open
  nohup node server.js profiles/browser $PORT > server.log 2>&1 &
  # wait up to 60 seconds for server.js to say how it went
  for i in $(seq 60); do grep -qE "READY|NOT LOGGED|ERR" server.log 2>/dev/null && break; sleep 1; done
fi
# Open a tab, load the tickets page, and run one trivial read through the app's database connection.
node -e "
const { openTab } = require('./tab.js');
(async () => { const { page, done } = await openTab(); const { BASE, SITE } = require('./site.js'); await page.goto(BASE + '/tickets'); await page.waitForTimeout(5000);
let ok = !page.url().includes('/auth/'), why = 'NOT LOGGED IN';
if (ok) { try { await require('./query.js').runInPage(page, 'RETURN 1'); } catch (e) { ok = false; why = 'SESSION EXPIRED (' + e.message.split('\\n')[0] + ')'; } }
console.log((SITE === 'staging' ? '[staging] ' : '') + (ok ? 'browser: LOGGED IN' : 'browser: running, ' + why + ' (run login.js)')); await done(); process.exit(ok ? 0 : 2); })()
.catch(e => { console.log('browser: NOT REACHABLE (' + e.message.split('\\n')[0] + '); see server.log'); process.exit(1); });"
