#!/usr/bin/env python3
"""Build the Advosy Sprint Planning page.

Usage:
  python3 build.py --board <tickets.json> --plan <plan.json> [--sprints <sprints.json>] --out <index.html>

  tickets.json  every open ticket, as tickets.js writes it (the live facts: title, stage,
                assignee, severity, sprint, description, notes, linked support tickets)
  plan.json     our planning record (data/plan.json): area, summary, size, estimate, kind and next step per
                ticket, plus the areas, epics, the suggested first sprint and hand-made relations
  sprints.json  optional, the sprints as tickets.js writes them

Live facts always come from tickets.json; plan.json only adds what a person decided. The script prints what the
plan is missing (open tickets not sized yet) and what it holds that is no longer open, so the plan can be tidied.
"""
import argparse, json, re, sys
from datetime import datetime, timezone, timedelta

DEV = ('bug', 'feature_request', 'story')
AZ = timezone(timedelta(hours=-7))          # Arizona, no daylight saving


def load(p):
    with open(p) as f:
        return json.load(f)


def text(t):
    parts = [t.get(k) or '' for k in ('title', 'description', 'steps', 'expected', 'actual', 'problem', 'solution')]
    return ' '.join(parts + [n.get('note') or '' for n in t.get('notes') or []])


def mentions(txt, code):
    return re.search(r'(?<![a-z0-9])' + re.escape(code) + r'(?![a-z0-9])', txt, re.I) is not None


def day(ms_or_iso):
    if isinstance(ms_or_iso, (int, float)):
        d = datetime.fromtimestamp(ms_or_iso / 1000, timezone.utc)
    else:
        d = datetime.fromisoformat(ms_or_iso.replace('Z', '+00:00'))
    d = d.astimezone(AZ)
    return d.strftime('%a %b ') + str(d.day)


def plain(s, n=180):
    s = re.sub(r'<[^>]+>|\(/people/[^)]+\)', ' ', s or '')
    s = re.sub(r'\[@([^\]]+)\]', r'\1', s)
    s = re.sub(r'\s+', ' ', s).strip()
    return s if len(s) <= n else s[:n].rsplit(' ', 1)[0] + '…'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--board', required=True)
    ap.add_argument('--plan', required=True)
    ap.add_argument('--sprints')
    ap.add_argument('--out', required=True)
    ap.add_argument('--snapshot', help='data/snapshot.json: what the last published page showed; prints what changed since, then saves the new one')
    ap.add_argument('--asof', help='the date shown in the header, e.g. "Tue Dec 15" (default today, Arizona)')
    a = ap.parse_args()

    board = [t for t in load(a.board) if not t.get('archived') and t.get('stage') not in ('Done', 'Closed')]
    by = {t['code']: t for t in board}
    plan = load(a.plan)
    pt = plan.get('tickets', {})
    dev = [t for t in board if t['type'] in DEV]

    # related: linked support tickets, either ticket naming the other, and the plan's hand-made pairs; open only
    tx = {c: text(t) for c, t in by.items()}
    rel = {}
    for t in dev:
        c = t['code']
        r = [o for o, ot in by.items() if o != c and (ot['id'] in (t.get('from_support') or []) or mentions(tx[c], o) or mentions(tx[o], c))]
        rel[c] = r
    for x, y in plan.get('related', []):
        for p, q in ((x, y), (y, x)):
            if p in rel and q in by and q not in rel[p]:
                rel[p].append(q)

    # A sprint is live until it ends. A ticket in a live sprint is taken: the page shows it under that sprint and
    # leaves it out of what is ready to pick (the reviewer, Dec 15).
    raw = []
    if a.sprints:
        raw = load(a.sprints)
        raw = raw[0] if raw and isinstance(raw[0], list) else raw
    now = datetime.now(timezone.utc)
    live = {s['name'] for s in raw if s.get('ends') and datetime.fromisoformat(s['ends'].replace('Z', '+00:00')) > now}

    # Who will likely take an unassigned ticket: a note for the Tuesday and Thursday meetings, never an assignment (the
    # team assigns itself; the reviewer, Dec 16). The plan's "likely" (what the team said) wins; otherwise a team
    # member other than the person running this who has written on the ticket. team.json comes from tickets.js.
    import os
    tp = os.path.join(os.path.dirname(os.path.abspath(a.board)), 'team.json')
    team = load(tp) if os.path.exists(tp) else {'me': '', 'team': []}
    members = {m['name'] for m in team['team']} - {team.get('me')}
    short = lambda n: (n or '').replace('Gary W Fenn', 'Gary')
    def likely(t, p):
        if t.get('assignee'):
            return '', ''
        lk = p.get('likely') if p else None
        if lk:
            return (lk, 'what the team said') if isinstance(lk, str) else (lk.get('who', ''), lk.get('why', 'what the team said'))
        wrote = [n['by'] for n in reversed(t.get('notes') or []) if n.get('by') in members]
        return (short(wrote[0]), 'has looked into it on the ticket') if wrote else ('', '')

    # A ticket left open in a sprint that has ended goes back to the Backlog to be reviewed and planned again (the
    # reviewer, Dec 16). Printed below for drafting; the page lists them apart until they are moved.
    leftover = [t['code'] for t in dev if t.get('sprint') and t.get('sprint') not in live]

    tickets, unsized = [], []
    for t in sorted(dev, key=lambda t: t['created']):
        c, p = t['code'], pt.get(t['code'])
        if not p:
            unsized.append(c)
            p = {'area': 'unsorted', 'summary': plain(t.get('description') or t.get('problem') or t['title']), 'size': 'unsized'}
        tickets.append({
            'c': c, 'id': t['id'], 't': t['title'], 'a': p['area'], 's': p.get('summary', ''), 'size': p.get('size', 'unsized'),
            'est': [p.get('review', 0)] + list(p.get('fix', [0, 0])) if p.get('size') != 'unsized' else None,
            'k': p.get('kind', ''), 'n': p.get('next', ''), 'sev': t.get('severity') or '', 'st': t['stage'],
            'who': (t.get('assignee') or 'Unassigned').replace('Gary W Fenn', 'Gary'),
            'sprint': t.get('sprint') if t.get('sprint') in live else '',
            'lk': likely(t, pt.get(c))[0], 'lkw': likely(t, pt.get(c))[1],
            'ended': t.get('sprint') if c in leftover else '',
        })
    areas = list(plan.get('areas', []))
    if unsized:
        areas.append({'id': 'unsorted', 'name': 'Not sorted yet', 'lede': 'Open since the last planning pass. Give each an area, a summary and an estimate in plan.json.'})

    sprints = []
    if raw:
        for s in sorted(raw, key=lambda s: s.get('starts') or ''):
            codes = [i[-6:].upper() for i in s.get('tickets') or []]
            sprints.append({'name': s['name'], 'dates': f"{day(s['starts'])} to {day(s['ends'])}" if s.get('starts') and s.get('ends') else '',
                            'goal': s.get('goal') or '', 'tickets': [c for c in codes if c in by], 'closed': sum(c not in by for c in codes),
                            'live': s['name'] in live})

    asof = a.asof or datetime.now(AZ).strftime('%a %b ') + str(datetime.now(AZ).day)
    data = {'asof': asof, 'tickets': tickets, 'areas': areas, 'epics': plan.get('epics', []),
            'next_sprint': [c for c in plan.get('next_sprint', []) if c in by and not by[c].get('sprint') in live],
            'notes': plan.get('notes', {}), 'sprints': sprints,
            'related': {c: [[o, by[o]['id']] for o in v] for c, v in rel.items() if v}}
    tpl = open(__file__.rsplit('/', 1)[0] + '/page.html').read()
    blob = json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    with open(a.out, 'w') as f:
        f.write(tpl.replace('__DATA__', blob))

    if leftover:
        print('left open in an ended sprint, draft each back to Backlog and out of the sprint for review: '
              + ', '.join(f"{c} ({by[c]['sprint']}, {by[c]['stage']}{', ' + by[c]['assignee'] if by[c].get('assignee') else ''})" for c in leftover))

    # What the page showed last time vs now, for every running sprint: tickets added or taken out by anyone (in the
    # app, not only through this skill), who picked one up, and stage moves. So the page is never trusted over the app.
    if a.snapshot:
        now_snap = {s['name']: {c: {'who': by[c].get('assignee') or '', 'stage': by[c].get('stage') or ''} for c in s['tickets']}
                    for s in sprints if s.get('live')}
        try:
            old = load(a.snapshot)
        except (OSError, ValueError):
            old = None
        if old is not None:
            notes = []
            for name in sorted(set(old) | set(now_snap)):
                o, n = old.get(name), now_snap.get(name)
                if o is None:
                    notes.append(f'new sprint "{name}" with {len(n)} open ticket(s)')
                    continue
                if n is None:
                    notes.append(f'"{name}" is no longer running (ended or completed)')
                    continue
                for c in sorted(set(n) - set(o)):
                    notes.append(f'{c} was added to "{name}"')
                for c in sorted(set(o) - set(n)):
                    notes.append(f'{c} left "{name}" ({"finished or closed" if c not in by else "taken out"})')
                for c in sorted(set(o) & set(n)):
                    if o[c]['who'] != n[c]['who']:
                        notes.append(f'{c} in "{name}" was picked up by {n[c]["who"] or "nobody (unassigned)"}')
                    if o[c]['stage'] != n[c]['stage']:
                        notes.append(f'{c} in "{name}" moved from {o[c]["stage"]} to {n[c]["stage"]}')
            print('since the last build: ' + ('; '.join(notes) if notes else 'no change in the running sprints'))
        with open(a.snapshot, 'w') as f:
            json.dump(now_snap, f, indent=1, sort_keys=True)

    gone = sorted(c for c in pt if c not in by)
    print(f'wrote {a.out}: {len(tickets)} open dev tickets ({len(unsized)} not in the plan), {len(sprints)} sprints')
    if unsized:
        print('not in plan.json yet (size them): ' + ', '.join(unsized))
    if gone:
        print('in plan.json but no longer open (remove them, and from epics/next_sprint): ' + ', '.join(gone))
    taken = [c for c in plan.get('next_sprint', []) if c in by and by[c].get('sprint') in live]
    if taken:
        print('in next_sprint but already in a sprint (take them out of next_sprint): ' + ', '.join(taken))


if __name__ == '__main__':
    sys.exit(main())
