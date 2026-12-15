# Advosy Sprint Planner

Advosy Sprint Planning skill for Claude. It builds the **Advosy Sprint Planning** page from the open bugs, feature
requests and stories on advosy.app/tickets, grouped by area of the tool and sized for sprint planning.

- `.claude/skills/advosy-sprint-plan/SKILL.md` — how to run it
- `.claude/skills/advosy-sprint-plan/data/plan.json` — the planning record (areas, sizes, estimates, epics, first sprint)
- `.claude/skills/advosy-sprint-plan/scripts/build.py` + `page.html` — the page builder

It reads tickets through the `advosy-ticket-review` skill and never writes to tickets itself; ticket changes go on that
skill's Ticket Reply Drafts page.
