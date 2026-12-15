---
name: advosy-sprint-plan
description: Use when planning sprints for the Advosy ERP (advosy.app/tickets), sorting open bugs, feature requests and stories by area of the tool, sizing them (easy win, medium, large, epic), picking what goes in the next sprint, finding duplicates and related tickets, or refreshing the Advosy Sprint Planning page.
---

# Advosy Sprint Planning

One page, **Advosy Sprint Planning**, that shows every open bug, feature request and story on advosy.app/tickets,
grouped by area of the tool, with a rough estimate on each so a sprint can mix easy wins with bigger work.

## How it fits with ticket review

- **Reading** comes from the `advosy-ticket-review` skill. Its `board.js` writes `board.json` (every open ticket, in
  full) and its `query.js` reads the sprints. Both use the shared logged-in browser, so this skill needs that skill
  installed and a login (see Logging in).
- **Writing to tickets never happens here.** A merge note, a close, a re-check note or a sprint change is drafted as
  a ticket-review job and goes on the **Ticket Reply Drafts** page for the reviewer to accept, like any other
  ticket work.
- **This skill owns** `data/plan.json` (the planning record), `scripts/build.py` and `scripts/page.html`, and the
  Advosy Sprint Planning page.

## Logging in

The ticket review tools log in as the reviewer, with a code emailed to them. That is the only way in today. Better
options, for Gary to decide:

1. **A read-only service login** for Tech and Tools automation. A login that can read tickets and sprints and
   nothing else, with a key stored as an environment secret in the cloud session, so no one's email code is needed.
2. **A read-only export.** The app writes the open tickets and sprints to a file on a schedule (or an API endpoint
   returns them), and this skill reads that.

Until then, reuse the ticket review login (`ensure-server.sh`, then `login.js` if it says NOT LOGGED IN).

## Workflow

1. **Refresh the data** (ticket review tools in `$T`, scratch in `$SP`):
   - `node $T/board.js $SP/board --repo <platform repo>` (`board.json`)
   - `node $T/query.js --out $SP/sprints.json "SELECT name, goal, starts, ends, tickets.map(|\$t| <string>\$t) AS tickets FROM sprint"`
2. **Build** `python3 scripts/build.py --board $SP/board/board.json --plan data/plan.json --sprints $SP/sprints.json --out $SP/sprint-plan.html`.
   It prints the open tickets missing from the plan and the plan entries that are no longer open.
3. **Tidy the plan.** Size every new ticket (below). Remove closed ones from `tickets`, `epics` and `first_sprint`.
   Rebuild until it prints nothing to fix.
4. **Look at it once** (Playwright screenshot of the plan tab), then **publish**. Find the page by title with
   `list_artifacts` ("Advosy Sprint Planning") and republish it in place (`publish_files`, slug and live
   `base_version`, mode replace). Never make a second copy.
5. **Commit** `data/plan.json` with a short message saying what changed (new tickets sized, a merge, a re-check).

## The plan record (`data/plan.json`)

- `areas`: the tabs, in order: `id`, `name`, and a one-line `lede`.
- `tickets`: one entry per open dev ticket, keyed by short code:
  - `area`: an area id.
  - `summary`: one plain sentence or two on what is wrong or wanted, as a person would say it.
  - `size`: `easy` (half a day or less), `med` (one to two days), `large` (several days), `epic` (a week or more),
    or `check` (re-test, decide or merge before any build).
  - `review`: hours to confirm it and find the cause. `fix`: `[low, high]` hours to build, test on staging and ship.
  - `kind`: UI, Flow, Flow engine, Permission, Data, Email, Notifications, Integration, Docs, Code cleanup.
  - `next`: the one next step, in a sentence.
- `epics`: `name`, `why`, `tickets` (codes). A ticket can sit in an epic and a size column both.
- `first_sprint`: codes, in order. `notes.first_sprint` says why; `notes.sprints` says what can be done about the
  open sprints.
- `related`: hand-made pairs the build cannot find on its own (a duplicate pair, two halves of one fix).

Live facts (title, stage, assignee, severity, sprint) always come from `board.json`; never copy them into the plan.

## Estimating

- Estimates are rough, from the ticket's notes and the code findings already on it. Say so on the page (it does).
- Read the production code (`origin/main` of the platform repo) when a size is unclear. A ticket that may already be
  fixed is `check` until it is re-checked on the live site.
- A re-check that finds it fixed or still broken is a ticket-review note (drafted, accepted, posted), and the
  ticket's `next` here says what was found.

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
- Both jobs go on the Ticket Reply Drafts page; the keeper's note posts first.

## The page

- Advosy green `#0a8650` for the header and accents only (one CSS variable, `--g`, in `page.html`).
- Tabs: Sprint plan (suggested first sprint, everything by size, epics), one per area, Open sprints.
- Each ticket: short code as a link with a small copy button, a Bug / Feature / Story tag, title, summary, size,
  estimate, kind, severity, stage and owner, sprint, Next, and the related line.

## Writing

The ticket-review house style holds here too. Plain words, the way a person talks; no colon in the middle of a
sentence; record, field and entry, never row or column.
