#!/bin/bash
# Usage: bash refresh.sh <scratch dir>
# After any change on advosy.app (a sprint made or completed, tickets moved, assigned or closed): reads every ticket,
# sprint and epic again (tickets.js) and rebuilds the Advosy Sprint Planning page (build.py), so a ticket in a sprint
# shows as taken and never as ready to pick. It prints what changed in the running sprints since the last build
# (data/snapshot.json, committed with plan.json), including changes the team made in the app. Then republish that ONE
# page in place (SKILL.md, Workflow step 4).
set -e
cd "$(dirname "$0")"
SP="${1:?usage: bash refresh.sh <scratch dir>}"
node tickets.js "$SP/sp"
mkdir -p "$SP/sprint-plan"
python3 build.py --board "$SP/sp/tickets.json" --plan ../data/plan.json --sprints "$SP/sp/sprints.json" --out "$SP/sprint-plan/index.html" --snapshot ../data/snapshot.json
echo "publish $SP/sprint-plan/index.html to the Advosy Sprint Planning page (slug f9cfa0c2-4ea0-44ee-abd3-25fe553252b2)"
