#!/usr/bin/env python3
"""A sprint check-in: where a running sprint stands, in plain words, for the team meeting or a chat post.

Usage:
  python3 checkin.py --dir <tickets.js out dir> [--sprint "<exact name>"] [--plan data/plan.json] [--asof 2026-12-22]

With no --sprint it takes every sprint that has started and not ended. --plan adds our hour estimates (the plan's
review + fix range) until the app has points. Reads tickets.json and sprints.json from tickets.js; changes nothing.

What it says, per sprint:
  - the day of the sprint (working days, Monday to Friday) and its goal
  - how many tickets are finished (Done or Closed), and the hours left on the open ones by our estimates
  - Finished, In review (waiting for a check), In progress, Not started, each with its owner
  - Needs a look: in progress or in review with no note and no stage change for 3 working days or more; a Critical
    or High bug with nothing for 2 working days; a ticket someone took that is still in Backlog after 2 working days;
    tickets nobody has picked up once half the sprint is gone. The team grabs its own work (assigns itself and moves
    the ticket to In progress); the check-in never assigns anyone and never suggests who should.
  - what each person holds that is still open
  - who is off during the sprint (team.json from tickets.js: the app's time-off records, approved or waiting)
  - finished tickets whose support ticket is still open, so its requester hears back (the ticket review skill drafts
    that reply)
  - any sprint that has ended with tickets still open: they go back to the Backlog and out of the sprint, to be
    reviewed and planned again (the reviewer, Dec 16)
In review means the work is done and waits for someone to test it (the reviewer or anyone) before it is closed; a
developer who has checked it themselves resolves it instead (the reviewer, Dec 16). An unassigned ticket shows who
will likely take it when the plan or the ticket says so, as a note for the Tuesday and Thursday meetings, never an
assignment. The header names the next of those meetings, skipping company holidays.
"""
import argparse, json, os
from datetime import datetime, timedelta, timezone, date

AZ = timezone(timedelta(hours=-7))      # Arizona, no daylight saving
FINISHED = ('Done', 'Closed')
KIND = {'bug': 'Bug', 'feature_request': 'Feature', 'story': 'Story', 'spike': 'Spike'}


def when(iso):
    return datetime.fromisoformat(str(iso).replace('Z', '+00:00')).astimezone(AZ)


# company holidays (data/holidays.json, from the handbook's Holiday Policy) are not working days
try:
    HOLIDAYS = set(json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'holidays.json')))['days'])
except (OSError, ValueError, KeyError):
    HOLIDAYS = set()


def workdays(a, b):
    """Working days (Mon to Fri, not a company holiday) after day a, up to and including day b."""
    n, d = 0, a
    while d < b:
        d += timedelta(days=1)
        if d.weekday() < 5 and d.isoformat() not in HOLIDAYS:
            n += 1
    return n


def say_day(d):
    return d.strftime('%a %b ') + str(d.day)


def first(name):
    return (name or 'Nobody').split(' ')[0]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dir', required=True)
    ap.add_argument('--sprint')
    ap.add_argument('--plan')
    ap.add_argument('--asof', help='the day to report as of, yyyy-mm-dd (default today, Arizona)')
    a = ap.parse_args()
    tickets = {t['id']: t for t in json.load(open(os.path.join(a.dir, 'tickets.json')))}
    sprints = json.load(open(os.path.join(a.dir, 'sprints.json')))
    plan = json.load(open(a.plan)).get('tickets', {}) if a.plan else {}
    tp = os.path.join(a.dir, 'team.json')
    team = json.load(open(tp)) if os.path.exists(tp) else {'me': '', 'team': []}
    others = {m['name'] for m in team['team']} - {team.get('me')}
    today = date.fromisoformat(a.asof) if a.asof else datetime.now(AZ).date()

    meet = today
    while not (meet.weekday() in (1, 3) and meet.isoformat() not in HOLIDAYS):   # Tuesday and Thursday
        meet += timedelta(days=1)
    print(f"For the team meeting on {say_day(meet)}{' (today)' if meet == today else ''}.\n")

    # Tickets left open in a sprint that has ended: back to the Backlog for review (drafted, see SKILL.md)
    for s in sprints:
        if s.get('ends') and when(s['ends']).date() < today:
            left = [tickets[i] for i in s.get('tickets') or [] if i in tickets and tickets[i].get('stage') not in FINISHED]
            if left:
                print(f"{s['name']} ended {say_day(when(s['ends']).date())} with {len(left)} ticket(s) still open. They go back to the "
                      f"Backlog and out of the sprint, to be reviewed and planned again: {', '.join(t['code'] for t in left)}.\n")

    if a.sprint:
        pick = [s for s in sprints if s['name'] == a.sprint]
        if not pick:
            raise SystemExit(f'no sprint named "{a.sprint}"')
    else:
        pick = [s for s in sprints if s.get('starts') and s.get('ends') and when(s['starts']).date() <= today <= when(s['ends']).date()]
        if not pick:
            print('No sprint is running today; name one with --sprint.')
            return

    for s in pick:
        start, end = when(s['starts']).date(), when(s['ends']).date()
        total_days = max(1, workdays(start - timedelta(days=1), end))
        day_n = min(total_days, max(0, workdays(start - timedelta(days=1), today)))
        rows = [tickets[i] for i in s.get('tickets') or [] if i in tickets]
        missing = len(s.get('tickets') or []) - len(rows)
        done = [t for t in rows if t.get('stage') in FINISHED]
        review = [t for t in rows if t.get('stage') == 'In review']
        work = [t for t in rows if t.get('stage') == 'In progress']
        todo = [t for t in rows if t not in done + review + work]

        def last_move(t):
            # quiet time counts from the sprint's start at the earliest: a ticket is not stale for time before it
            moves = [when(t['stage_at']).date()] if t.get('stage_at') else []
            moves += [when(n['at']).date() for n in t.get('notes') or [] if n.get('at')]
            return max(moves + [start - timedelta(days=1)])

        def likely(t):
            if t.get('assignee'):
                return ''
            lk = (plan.get(t['code']) or {}).get('likely')
            if lk:
                return f", likely {first(lk if isinstance(lk, str) else lk.get('who'))}"
            wrote = [n['by'] for n in reversed(t.get('notes') or []) if n.get('by') in others]
            return f", likely {first(wrote[0])}, who has looked into it" if wrote else ''

        def line(t, extra=''):
            who = first(t.get('assignee')) + likely(t)
            p = plan.get(t['code'])
            est = f", about {p['fix'][0]}-{p['fix'][1]} h" if p and p.get('fix') and t.get('stage') not in FINISHED else ''
            return f"  {t['code']} {KIND.get(t['type'], t['type'])}, {t['title']} ({who}{est}){extra}"

        out = [f"{s['name']}, {say_day(start)} to {say_day(end)}. Day {day_n} of {total_days} working days (company holidays left out)."]
        if s.get('goal'):
            out.append(f"The goal is {s['goal'].rstrip('.')}.")
        hrs = [plan[t['code']]['fix'] for t in rows if t.get('stage') not in FINISHED and plan.get(t['code'], {}).get('fix')]
        left = f" About {sum(h[0] for h in hrs)} to {sum(h[1] for h in hrs)} hours of work left by our estimates." if hrs else ''
        out.append(f"{len(done)} of {len(rows)} tickets finished.{left}")
        up = [t for t in todo if not t.get('assignee')]
        todo = [t for t in todo if t.get('assignee')]
        for head, group in (('Finished', done), ('In review, waiting for someone to test it', review), ('In progress', work), ('Taken, not started', todo), ('Up for grabs, nobody on it yet', up)):
            if group:
                out.append(f"\n{head} ({len(group)})")
                for t in group:
                    quiet = workdays(last_move(t), today)
                    out.append(line(t, f", {quiet} working days since its last note or move" if head in ('In review, waiting for someone to test it', 'In progress', 'Taken, not started') and quiet >= 2 else ''))

        flags = []
        for t in review + work:
            q = workdays(last_move(t), today)
            if q >= 3:
                flags.append(f"  {t['code']} has had no note or stage change for {q} working days. Ask {first(t.get('assignee'))} where it stands.")
        for t in rows:
            if t.get('stage') in FINISHED:
                continue
            if t['type'] == 'bug' and t.get('severity') in ('Critical', 'High') and workdays(last_move(t), today) >= 2:
                flags.append(f"  {t['code']} is a {t['severity']} bug with nothing for 2 working days or more.")
            # The team grabs its own work (assigns itself, moves it to In progress); nobody is assigned for them.
            # A ticket someone took but never started is worth a word.
            if t.get('assignee') and t.get('stage') in ('Backlog', 'Triage') and workdays(max(last_move(t), start - timedelta(days=1)), today) >= 2:
                flags.append(f"  {t['code']} is {first(t.get('assignee'))}'s but still in {t['stage']}. Is it started? It moves to In progress when work begins.")
        for t in review:
            q = workdays(last_move(t), today)
            if 2 <= q < 3:
                flags.append(f"  {t['code']} has waited {q} working days for someone to test it. Anyone can check it and close it.")
        # a finished ticket whose support ticket is still open: its requester should hear back
        for t in done:
            for sid in t.get('from_support') or []:
                st = tickets.get(sid)
                if st and st.get('open', True) and st.get('stage') not in FINISHED:
                    flags.append(f"  {t['code']} is finished but support ticket {st['code']} is still open. Reply to its requester (ticket review drafts it).")
        grabs = up
        if day_n * 2 >= total_days and grabs:
            flags.append(f"  {len(grabs)} ticket(s) nobody has picked up and half the sprint is gone ({', '.join(t['code'] for t in grabs)}). Keep them for the team to grab, or take them out at the next meeting?")
        if missing:
            flags.append(f"  {missing} ticket(s) in the sprint could not be read (archived, or not a dev ticket).")
        if flags:
            out.append(f"\nNeeds a look ({len(flags)})")
            out += flags

        off = []
        for m in team['team']:
            for o in m['off']:
                if o['from'] <= end.isoformat() and o['to'] >= start.isoformat():
                    d1, d2 = date.fromisoformat(o['from']), date.fromisoformat(o['to'])
                    off.append(f"{first(m['name'])} {say_day(d1)}{'' if d1 == d2 else ' to ' + say_day(d2)}{'' if o['approved'] else ' (not approved yet)'}")
        out.append('\n' + (f"Off during this sprint, from the app's time-off records: {'; '.join(off)}." if off else
                           "Nobody on the team has time off in the app during this sprint. Ask at the meeting in case some is not entered yet."))

        load = {}
        for t in rows:
            if t.get('stage') not in FINISHED and t.get('assignee'):
                load.setdefault(first(t.get('assignee')), []).append(t['code'])
        if load:
            out.append('\nStill open, by person')
            for who, codes in sorted(load.items(), key=lambda kv: -len(kv[1])):
                out.append(f"  {who} has {len(codes)}, {', '.join(codes)}")
        print('\n'.join(out) + '\n')


if __name__ == '__main__':
    main()
