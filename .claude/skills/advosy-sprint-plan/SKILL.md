---
name: advosy-sprint-plan
description: Use when planning sprints for the Advosy ERP (advosy.app/tickets), sorting open bugs, feature requests and stories by area of the tool, sizing them, picking what goes in the next sprint, making sprints and epics or completing one, putting tickets in a sprint or an epic, merging duplicates, assigning or adding followers to dev tickets, or refreshing the Advosy Sprint Planning page. Has its own login and tools; it does not need advosy-ticket-review running.
---

# Advosy Sprint Planning

One page, **Advosy Sprint Planning**, that shows every open bug, feature request and story on advosy.app/tickets,
grouped by area of the tool, with a rough estimate on each so a sprint can mix easy wins with bigger work.

## On its own

This skill has its own tools in `scripts/` and its own logged-in browser, so it never needs `advosy-ticket-review`
started. The tools that change tickets are copies of ticket review's, which are known to work; when one is fixed in
either skill, copy the fix to the other.

- **Reading**: `tickets.js` (every open ticket, every sprint, every epic, in one database read) and `query.js` (any
  other read). Both are read only.
- **Changing**: only through the app's own screens, as the logged-in reviewer, and only after the reviewer accepts
  the draft (Approval). `post.js` (one ticket), `sprint.js` (sprints and epics), `follow.js`, `report.js`.
- **This skill owns** `data/plan.json` (the planning record), `scripts/build.py` and `scripts/page.html`, the
  Advosy Sprint Planning page, and the Sprint Planning Drafts page.
- **Ticket review still owns** support tickets and their people: first replies, updates, follow-ups, closing them.
  A support ticket is touched here only as part of a merge or a split.

## Logging in

Its own browser runs on port 9334 with its profile in `scripts/profiles/` (ticket review's is 9333), and the profile
keeps the login between sessions on the same machine.

1. `bash scripts/ensure-server.sh`. Exit 0 means logged in; 2 means run login.js.
2. `node scripts/login.js <their email> > login.out &` with the email of the person running the session (from the
   session context; `defaults.json` holds only the reviewer's). It asks the app for a code and waits two minutes.
3. Read the newest code from their Gmail (`from:noreply@advosy.app subject:"Verification Code" newer_than:1h`,
   `THREAD_VIEW_SUMMARY`, newest message), write it to `scripts/login.code`, and wait for LOGGED IN in `login.out`.
   Never mark, label or archive the email.
4. **No Gmail connector, or no code in it within two minutes**: stop and tell them in chat why, before anything
   else, for example
   "To sign in to advosy.app as you, I need the one-time code the app emails you. Please connect Gmail
  (claude.ai, Settings, Connectors) so I can read it, or paste the 6-digit code here when it arrives. I read only
  that code; nothing else in your mail is opened, marked or changed."
   Then wait. Never try another address, someone else's mailbox or a shared login (the reviewer, Dec 16).

When ticket review's browser is already logged in during the same session, a command can borrow it with
`ADVOSY_PORT=9333` instead of logging in twice. Log in only as the person running the session.

Better options, for Gary to decide: a service login for Tech and Tools automation (its key a cloud secret, so no one's
email code is needed), or a read-only export the app writes on a schedule.

## Workflow

Scratch files go in the session scratchpad (`$SP`), never the repo.

1. **Refresh**: `node scripts/tickets.js $SP/sp` writes `tickets.json`, `sprints.json`, `epics.json` and `team.json`
   (the team and its time off), and prints the open dev tickets, how many sit in no running or coming sprint, each
   live sprint and any time off ahead.
2. **Build**: `bash scripts/refresh.sh $SP` runs step 1 and builds `$SP/sprint-plan/index.html` (build.py with
   `--snapshot data/snapshot.json`). It prints the open tickets missing from the plan, the plan entries that are no
   longer open, and **what changed in the running sprints since the last build**: tickets added or taken out, who
   picked one up, stage moves, sprints started or ended. The team makes these changes in the app, so read that line
   before drafting anything about a sprint, and trust the app over the page.
3. **Tidy the plan.** Size every new ticket (Estimating). Remove closed ones from `tickets`, `epics` and
   `next_sprint`. Rebuild until it prints nothing to fix.
4. **Look at it once** (a Playwright screenshot of the plan tab), then **publish**: find the page by title with
   `list_artifacts` ("Advosy Sprint Planning") and republish it in place (`publish_files`, slug and live
   `base_version`, mode replace). Never make a second copy.
5. **Changes** the reviewer asks for (a sprint, an epic, a merge, a note) are drafted as jobs, shown on the drafts
   page, and run only once accepted (below).
6. **Commit** `data/plan.json` and `data/snapshot.json` with a short message saying what changed.

## Changing tickets, sprints and epics

Each change is one job folder in `$SP/plan-jobs/<NAME>/` with a `job.json` (and a `note.html` when it writes on the
ticket). Every tool takes `--dry` first: it opens the screen, checks every choice is offered, and clicks nothing.
After a real run, each tool reloads and checks the result by a database read, and exits 1 if anything does not match.

| To | Job | Tool |
|---|---|---|
| Comment or Internal note on a ticket, with files | `href`, `kind`, `marker`, `files`, `note.html` | `post.js` |
| Change a ticket's title | `title` (under 46 characters) | `post.js` |
| Assign, reassign (support tickets, or when the reviewer names the person) | `assign`: `"me"` or the person's name as the picker shows it | `post.js` |
| Change the stage, Resolve, Close without doing it | `stage` (`change` + `to`, or `resolve`/`close` + `text`) | `post.js` |
| Put a ticket in a sprint, move it, take it out | `sprint`: exact name, or `null`; `"move": true` to take it out of a running sprint | `post.js` |
| Put a ticket in an epic, move it, take it out | `epic`: exact title, or `null` | `post.js` |
| Add followers | `followers` (on a dev ticket, team members the reviewer named) | `post.js` or `follow.js --asked` |
| Make a sprint | `{"op": "sprint-create", name, goal, starts, ends}` (days, yyyy-mm-dd) | `sprint.js` |
| Make an epic | `{"op": "epic-create", title, description}` | `sprint.js` |
| Complete a sprint (also makes the next one, below) | `{"op": "sprint-complete", sprint}` | `sprint.js` |
| File a new bug or feature request (a split) | `{"op": "report", entry, then}`, with `note.html` for its first note | `report.js`, then a `post.js` job |

- A job with no note sets `"no_note": true`. Every job has a `why` (what it is and why now), shown on its card.
- `people.js "<Full Name>"` prints the mention link for a note and whether the app will tell that person.
- `prep.js $SP/sp $SP/plan-jobs <CODE>` saves a ticket's whole record and its files, for a merge or a split.
- Not possible in the app today: editing or deleting a sprint (NTD80M, and the feature request to edit one), or
  setting a ticket's points (Z1VS8P). Ask the developers, never the database.
- **Completing a sprint makes the next one.** The app's Start next sprint flow mints a sprint the same length,
  starting the day after, books a Planning meeting (1 hour at its start) and a Review meeting (1.5 hours at its end)
  on the app's calendar from the Dev Sprint Planning and Dev Sprint Review series, and moves every unfinished ticket
  onto it. Making a sprint with Make sprint books no meetings. The flow fails today (CXT8FY).
- **We run several sprints at once**, which Scrum does not, so completing each one would leave a trail of empty,
  unnamed sprints (the reviewer, Dec 16). Until 4YNKS1 is built (Complete asks where open work goes and makes
  nothing unless chosen), do not complete sprints at all: a sprint simply ends on its date, and the skill handles
  what was left open (below). Draft a `sprint-complete` only when the reviewer asks for one by name, and say on the
  card what it would make.

## Who works what

The team picks its own work: each person assigns themselves to a ticket in a sprint and moves it to In progress
(the reviewer, Dec 15). The skill never drafts an assignment for sprint work. Planning decides what goes in a sprint;
the page and the check-in show what is still up for grabs.

**Likely to take it.** For the Tuesday and Thursday team meetings (company holidays skipped), an unassigned ticket
shows "likely <name>" on the planning page and in the check-in (the reviewer, Dec 16). It is a note, never an
assignment. It comes from the plan's `likely` (what the team said at a meeting, in chat), or else from a team member
other than the person running the skill who has written on the ticket ("has looked into it"). Nothing else counts:
not who wrote the code (Gary writes it all) and not who was assigned before. When the reviewer says who will likely
take something, put it in `plan.json` and republish the page.

## When work is finished

- **In review** means the work is done and needs testing before it is closed. The reviewer or anyone on the team
  tests it and closes it. The check-in lists these as waiting for someone to test, and flags one that has waited
  2 working days.
- **Resolve** means the developer checked it themselves; nobody needs to step in (the reviewer, Dec 16).
- Either way, a finished dev ticket's open support ticket (from_support) needs a reply to its requester. The
  check-in names it; the ticket review skill drafts the reply.

## When a sprint ends

A ticket still open when its sprint's end date passes goes back to the Backlog and out of the sprint, to be reviewed
again and planned into a new sprint (the reviewer, Dec 16). The refresh prints them ("left open in an ended
sprint"), the check-in names them and the planning page lists them under Left open when a sprint ended. Draft one
`post.js` job each, `"sprint": null` with `"stage": {"action": "change", "to": "Backlog"}` and a short Internal note
saying which sprint it was in and that it waits for the next planning, and run them once accepted. At the next
planning, put each one back into a sprint or leave it in the Backlog.

## Adding work mid-sprint

Refresh first (Workflow step 2) and read what changed since the last build, then draft against the live sprint,
never the page alone. A ticket already in a running sprint is someone's sprint work: post.js refuses to move it to
another sprint or take it out unless the job says `"move": true`, which goes in only when the reviewer asked for that
move, and its card says Leaves a running sprint. Adding a ticket to a sprint is an ordinary `sprint` job. After it
runs, refresh and republish the planning page so the ticket shows as taken.

## Naming a sprint

A sprint's name is a very short summary of what it is for, 25 characters at most ("Pre-holiday fixes"), never a
number like "Sprint 1" (the reviewer, Dec 15). The name goes on the drafts page's Make a sprint card for the person
running the skill to accept or change **before** the sprint is made; the app cannot rename a sprint yet, so a
wrong name sticks until a developer changes it. sprint.js refuses a numbered or long name.

## Sprint dates

A sprint runs only while we are in the office (the reviewer's ruling, Dec 15, after a first draft ran over
Christmas).

- **Company holidays.** The handbook's 7.3 Holiday Policy (https://advosy.app/kb/handbook/holiday-policy) names New
  Year's Day, Presidents' Day, Memorial Day, Independence Day, Labor Day, Veterans Day, Thanksgiving and the Friday
  after, Christmas Eve (half day) and Christmas Day; a weekend holiday moves to the nearest weekday.
  `scripts/holidays.py` turns that into `data/holidays.json`. When the policy page changes, change the script to
  match and run it again; run it each December for the year after next.
- **sprint.js refuses** a sprint that starts or ends on a weekend, or holds a company holiday, unless the job says
  `"holidays_ok"` with the reviewer's reason. Pick the dates around the holidays instead: two full weeks, Monday to
  Friday.
- **Time off.** The 7.1 Vacation Policy (https://advosy.app/kb/handbook/vacation-policy) asks for PTO a week ahead
  (3 days at the least). tickets.js reads each team member's time off from the app (the Time section of their
  profile, approved or waiting) into `team.json`: the days only, never the kind of leave or a note. The Make a sprint
  card and the check-in name who is off inside the sprint's dates. At planning, still ask the reviewer whether anyone
  will be out that is not entered yet, and plan less work for them. Google Calendar is not read: the connector sees
  only the person's own calendar.
- **Length.** Two weeks is the default, but a sprint can be shorter to finish before a break: Sprint 1 ran six
  working days, Dec 16 to 23, ending before Christmas Eve (the reviewer, Dec 15). Fill a short sprint with what fits
  and add more as tickets finish, since our hour estimates may run high.
- checkin.py leaves company holidays out of its working-day counts.

## Sprint check-in

`python3 scripts/checkin.py --dir $SP/sp --plan data/plan.json` (after tickets.js) says where each running sprint
stands: the day of the sprint, how many tickets are finished, the hours left by our estimates, each ticket by stage
with its owner (Taken, not started and Up for grabs, nobody on it yet, listed apart), what needs a look (no note or
move for 3 working days, a Critical or High bug quiet for 2, a ticket someone holds that is still in Backlog after 2
working days, and past halfway, how many nobody has picked up) and what each assigned person still holds. A ticket
nobody holds is never a problem on its own, since the team picks its own work. `--sprint "<name>"` picks one,
`--asof yyyy-mm-dd` reports as of another day. It also names the next team meeting, who is off during the sprint,
In review tickets waiting to be tested, finished tickets whose support requester still needs a reply, likely names
on unassigned tickets, and any ended sprint with tickets left open. Run it before each Tuesday and Thursday team
meeting (skipping company holidays) and at the sprint's halfway point; it changes nothing. Anything in Needs a look becomes a drafted Internal note to the owner, never a nudge sent
without approval.

## Points

The app stores and totals points per sprint, but nothing sets them yet (the "Set points on dev tickets" feature
request). The scale, for planning now and for that feature:

- 1, a small clear change with nothing unknown, a few hours. 2, small with a little to check, about a day.
- 3, a normal piece of work, one to two days. 5, bigger or touching several parts of the app, several days.
- 8, large or with real unknowns, about a week; look for a split. 13, too big for one sprint; split it first.
- Bugs get points like anything else; a spike gets the points of the time given; a re-check gets a 1.
- The team points a ticket at planning, before it enters a sprint; the developer doing it has the last word.
  Points don't change once the sprint starts. After three sprints the average finished per sprint is our pace.
- Our sizes map across: easy is 1 or 2, med is 3, large is 5 or 8, epic is 13 and gets split.

## Approval

Nothing changes on advosy.app until the reviewer accepts it. All drafts go on one standing page, **Sprint Planning
Drafts** (slug f13c95c3-eb96-4ec6-9c3f-fdc7ca569f30), republished in place for every batch (`publish_files`, slug and
live `base_version`, mode replace). It declares `{"db": {}}`; never make a second one.

1. `python3 scripts/build-review.py $SP/plan-jobs $SP/drafts.html <FOLDER> ... --board $SP/sp` builds it and prints
   the answers collection for this build.
2. The reviewer marks each card Accept, Modify or Don't send, with a comment if they like.
3. Read the answers with `db_list` on that collection, saved to a file, then
   `python3 scripts/answers.py $SP/plan-jobs <answers file> <FOLDER> ...`. Only the folders it lists under accept are
   run. A comment that asks for a change on an Accept is done as asked. A draft changed after it was marked shows as
   changed and is shown again, never run.
4. Run each accepted job (`post.js`, `sprint.js` or `report.js`), one at a time, in page order (a sprint is made
   before tickets go into it), and report what each did.
   A `report` job files the ticket, then its `then` runs as a `post.js` job on the new ticket's href, with the
   same `note.html`.
5. **Then refresh the planning page, every time.** `bash scripts/refresh.sh $SP` reads everything again and rebuilds
   it; republish it in place. A ticket put in a sprint then shows under In a sprint now and leaves the lists to pick
   from, so nobody grabs it twice. Take those tickets out of `next_sprint` and commit `plan.json`.
6. Once everything accepted has run, rebuild the drafts page with only what is still waiting (an empty batch shows
   that nothing is waiting).

## Who can open a ticket

A support ticket opens only for its reporter, its followers, its assignee and the team (Tech and Tools or
Integrator seat holders). `post.js` refuses a Comment that would reach someone who cannot open it, and names the
followers to add. People off the team are never added to a dev ticket; they hear about it on their support ticket.

## Dev tickets

A team member follows a dev ticket when the reviewer asks for them by name (`followers` in a job, or
`follow.js <href> "<Full Name>" --asked`). An Internal note mentions team members; a Comment is for the person who
filed it.

## Reaching someone the app cannot tell

Someone with no active seat gets no notice from the app. `people.js` says so and prints their work email, for a
Google Chat or email message instead, drafted for the reviewer like any other.

## In progress

`post.js` moves a support ticket through In progress before a Resolve, or when a Comment answers it from Triage or
Backlog. Dev tickets are never moved that way.

## Filing new tickets

`report.js <tickets file> <index> [--dry]` files one bug or feature request through the app's Report dialog and
prints its link. Then add its details note with a `post.js` job. Use it to split a ticket that holds two pieces of
work; the old ticket gets an Internal note naming the new one.

## The plan record (`data/plan.json`)

- `next_sprint`: codes suggested for the next sprint, and `notes.next_sprint` says when and why. Once a sprint is
  made, take its tickets out (build.py names any still listed).
- `areas`: the tabs, in order: `id`, `name`, and a one-line `lede`.
- `tickets`: one entry per open dev ticket, keyed by short code:
  - `area`: an area id.
  - `summary`: one plain sentence or two on what is wrong or wanted, as a person would say it.
  - `size`: `easy` (half a day or less), `med` (one to two days), `large` (several days), `epic` (a week or more),
    or `check` (re-test, decide or merge before any build).
  - `review`: hours to confirm it and find the cause. `fix`: `[low, high]` hours to build, test on staging and ship.
  - `kind`: UI, Flow, Flow engine, Permission, Data, Email, Notifications, Integration, Docs, Code cleanup.
  - `next`: the one next step, in a sentence.
  - `likely` (optional): who will likely take it, as the team said, a name or `{"who", "why"}`. A note for the
    meetings, never an assignment (Who works what).
- `epics`: `name`, `why`, `tickets` (codes). A ticket can sit in an epic and a size column both.
- `notes.sprints` says what can be done about the open sprints.
- `related`: hand-made pairs the build cannot find on its own (a duplicate pair, two halves of one fix).

Live facts (title, stage, assignee, severity, sprint, epic) always come from `tickets.json`; never copy them into the plan.

## Estimating

- Estimates are rough, from the ticket's notes and the code findings already on it. Say so on the page (it does).
- Read the production code (`origin/main` of the platform repo) when a size is unclear. A ticket that may already be
  fixed is `check` until it is re-checked on the live site.
- A re-check that finds it fixed or still broken is an Internal note on the ticket (drafted, accepted, posted), and
  the ticket's `next` here says what was found.

## Related tickets

The build lists, under each ticket, the open tickets related to it: a support ticket linked to it, a ticket either
one names by code in its description or notes, and the pairs in `related`. Only short codes with a copy button.

## Duplicates

- The **oldest** ticket is the keeper. **No data is lost.** Everything on the newer one moves to the keeper word for
  word in one Internal note (title, description, steps, expected and actual, severity, every note, who filed it, who
  follows it), with its files attached and its assignee carried over. Before the close, read the posted note back and
  check every field is in it. Followers on the team are added to the keeper (`follow.js --asked`, when the reviewer
  asks). Only then is the newer one closed (Close without doing it, reason naming the keeper).
- Whoever reported or follows the ticket being closed gets a **Comment explaining why** it is closing (the same ask
  as the keeper, filed earlier; everything copied there; the work still open), never a bare close. A follower is told
  of every Comment, so a team member needs no mention (the app refuses one in a Comment). When their own ticket is
  the keeper and another was folded into it, they get a Comment on theirs saying what was added and why.
- People can be attached to their own ticket. When a merge could upset the person who filed either one, hold both
  jobs and ask the team first (Dec 15, the Plate pair 1XZQWR and VC5D6P).
- Both jobs go on the Sprint Planning Drafts page; the keeper's note posts first.

## The page

- Advosy green `#0a8650` for the header and accents only (one CSS variable, `--g`, in `page.html`).
- Tabs: Sprint plan, one per area, Open sprints. The Sprint plan tab runs: **In a sprint now** (each running sprint's
  open tickets, split into Up for grabs, with nobody assigned, and Someone is on it), **Suggested next sprint**,
  **Ready to pick, by size** (only tickets in no running sprint), and Epics. A ticket in a sprint is dimmed on its
  area tab and carries the sprint's name. There is ONE planning page: always republish it, never a copy.
- Each ticket: short code as a link with a small copy button, a Bug / Feature / Story tag, title, summary, size,
  estimate, kind, severity, stage and owner, sprint, Next, and the related line.

## Writing

`note-rules.md` is the house style (a copy of ticket review's; keep the two in step), and `lint.js` checks every
note before it posts. Plain words, the way a person talks; no colon in the middle of a sentence; record, field and
entry, never row or column; never "paper" or "paperwork". A note posts as the reviewer, so what they did is "I".
