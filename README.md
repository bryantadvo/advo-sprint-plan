# Advosy Sprint Planner

Advosy Sprint Planning skill for Claude. It builds the **Advosy Sprint Planning** page from the open bugs, feature
requests and stories on advosy.app/tickets, grouped by area of the tool and sized for sprint planning.

- `.claude/skills/advosy-sprint-plan/SKILL.md` — how to run it
- `.claude/skills/advosy-sprint-plan/data/plan.json` — the planning record (areas, sizes, estimates, epics, first sprint)
- `.claude/skills/advosy-sprint-plan/scripts/build.py` + `page.html` — the page builder
- `.claude/skills/advosy-sprint-plan/scripts/tickets.js` — reads every open ticket, sprint and epic (read only)
- `.claude/skills/advosy-sprint-plan/scripts/post.js`, `sprint.js`, `follow.js`, `report.js` — the changes (notes,
  assigning, stages, sprints, epics, followers, new tickets), made through the app's own screens
- `.claude/skills/advosy-sprint-plan/scripts/build-review.py` + `answers.py` — the Sprint Planning Drafts page, where
  every change is accepted before it runs

It runs on its own, with its own login (an emailed code) and its own browser; it does not need the
`advosy-ticket-review` skill. The tools that change tickets are copies of that skill's, so a fix to one is copied to
the other.
