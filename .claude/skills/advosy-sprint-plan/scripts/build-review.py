#!/usr/bin/env python3
# Usage: python3 build-review.py <reviews dir> <out.html> <CODE> [<CODE> ...] [--extra <file.html>] [--title "<page title>"]
# --title names the page: "Sprint Planning Drafts" (the default). It is ONE standing Artifact, republished in place for
# every batch and every redraft (SKILL.md, Approval); never a new page per batch.
# A sprint.js job ("op": sprint-create, epic-create or sprint-complete) shows as a card under "Sprints and epics",
# saying what will be made or completed. A post.js job's "sprint" / "epic" show as pills (null = taken out).
# --board <tickets dir or tickets.json> (optional): the ticket's title is read from tickets.js's tickets.json when a job has
# no "ticket_title".
# Each ticket heading shows the ticket's title to the right of the Copy buttons, so the reviewer knows which ticket it is.
# (The No reply owed button is advosy-ticket-review's, for its Metric Sentinel; this copy never shows it.) Every job carries a "why" (what the card is and why it is due), shown under its title; the
# build names any card without one. A redraft carries "redraft": "<what the reviewer asked for>", shown on the card with
# a Redrafted pill, so the reviewer sees their feedback beside the new text.
# One page with every draft for the reviewer: ticket link, action line, note, screenshots (embedded), and on every card
# Accept / Modify buttons with a comment box. Each <CODE> is a folder in <reviews dir> holding note.html and job.json.
# Cards appear in the order the codes are given, which must be the order of the table in chat. --extra appends a block
# (e.g. a proposed new ticket).
# Each card says which composer tab the note posts to (job "kind": "Internal note", the default, or "Comment") and who it
# mentions; post.js posts mentions itself. A job with "manual": true (only when the reviewer wants to post it themselves)
# gets a Copy button (copies with formatting).
# Cards for the same ticket sit under one heading (the ticket code, linked), each titled by what it is: "Comment to <who>"
# or "Internal note to <who>". A job with no note.html (it only assigns or changes the stage) shows as such. A Resolve
# or Close line is shown under the note, since the app saves it as a second note.
#
# Answers. The page is published as a private Artifact with capabilities {"db": {}} (SKILL.md, Approval). Each
# click saves one document in the collection "answers", id = the folder name:
#   {folder, verdict: "accept" | "modify" | "skip" | "noreply", comment, hash, at}   (skip = Don't send: the draft is
#   dropped; noreply = No reply owed: dropped, and the comment is the reason for the "No reply owed." note)
# `hash` is draftHash() of the draft as built (note.html + job.json). A saved answer only counts for the draft it was
# given on: answers.py recomputes the hash from the files at posting time, so a draft changed after the reviewer marked it
# reads as "changed since marked", never as approved. The page does the same on load (a stale answer shows unmarked).
# Without the db (viewer offline, capability missing), clicks still work on the page and "Copy my answers" gives a block
# to paste in chat. Nothing counts as approved unless Accept was clicked on that exact draft. Modify with an empty
# comment box highlights the box (and focuses it) until the reviewer says what to change.
import json, base64, sys, os, html, re, hashlib

def draftHash(d, c):
    """First 16 hex of sha256 over the draft's note.html (empty if none) and job.json bytes. answers.py uses the same."""
    h = hashlib.sha256()
    for name in ('note.html', 'job.json'):
        p = os.path.join(d, c, name)
        h.update(open(p, 'rb').read() if os.path.exists(p) else b'')
        h.update(b'\0')
    return h.hexdigest()[:16]

if __name__ == '__main__':
    # ---- arguments ----
    a = sys.argv[1:]; extra = None; page_title = 'Sprint Planning Drafts'
    if '--title' in a:
        i = a.index('--title'); page_title = a[i + 1]; del a[i:i + 2]
    titles, team = {}, []
    if '--board' in a:
        i = a.index('--board'); bdir = a[i + 1]; del a[i:i + 2]
        try:
            # tickets.json from tickets.js: a file, or the folder holding it
            bp = bdir if os.path.isfile(bdir) else os.path.join(bdir, 'tickets.json')
            with open(bp) as f: titles = {t.get('code'): t.get('title') or '' for t in json.load(f)}
        except (OSError, ValueError): titles = {}
        try:
            # team.json beside it (tickets.js): time off, for the Make a sprint card
            with open(os.path.join(os.path.dirname(bp), 'team.json')) as f: team = json.load(f)['team']
        except (OSError, ValueError, KeyError, NameError): team = []
    if '--extra' in a:
        i = a.index('--extra')
        with open(a[i + 1]) as f: extra = f.read()
        del a[i:i + 2]
    d, out, codes = a[0], a[1], a[2:]

    # ---- page style (light and dark) ----
    css = """:root{--bg:#fff;--fg:#1d1d1f;--mut:#666;--card:#f6f6f8;--bd:#ddd;--acc:#5b4bd6;--ok:#1f7a3d;--okbg:#e3f4e8;--ch:#a05a00;--chbg:#fdf0dc;--bar:rgba(255,255,255,.94)}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){--bg:#17171a;--fg:#eee;--mut:#aaa;--card:#222227;--bd:#333;--acc:#a99cff;--ok:#6fd393;--okbg:#17321f;--ch:#f0b45c;--chbg:#3a2a12;--bar:rgba(23,23,26,.94)}}
:root[data-theme=dark]{--bg:#17171a;--fg:#eee;--mut:#aaa;--card:#222227;--bd:#333;--acc:#a99cff;--ok:#6fd393;--okbg:#17321f;--ch:#f0b45c;--chbg:#3a2a12;--bar:rgba(23,23,26,.94)}
*{box-sizing:border-box}
body{background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,sans-serif;padding:0 16px 40px;max-width:860px;margin:auto;overflow-wrap:anywhere}
.top{position:sticky;top:0;z-index:2;background:var(--bar);backdrop-filter:blur(6px);border-bottom:1px solid var(--bd);padding:10px 0;margin-bottom:6px}
.top .row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.top .cnt{font-weight:600;margin-right:auto}
.st{font-size:13px;color:var(--mut);margin-top:4px}
.c{background:var(--card);border:1px solid var(--bd);border-left:4px solid var(--bd);border-radius:10px;padding:14px 16px;margin:18px 0}
.c.accept{border-left-color:var(--ok)}.c.modify{border-left-color:var(--ch)}.c.skip,.c.noreply{border-left-color:var(--mut);opacity:.6}.c.noreply{opacity:.8}.why{font-size:13px;margin:-2px 0 8px}
.a{font-size:13px;color:var(--mut);margin-bottom:8px}.a b{color:var(--acc)} img{max-width:100%;border:1px solid var(--bd);border-radius:6px}
.n{background:var(--bg);border-radius:8px;padding:4px 12px} code{font-size:13px} a{color:var(--acc)}
.t{font-size:17px;margin:26px 0 4px;display:flex;flex-wrap:wrap;align-items:center;gap:6px}.tt{font-size:15px;font-weight:600;margin-left:6px;min-width:0;overflow-wrap:anywhere}.k{font-weight:600;margin-bottom:8px;display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.p{font-size:12px;font-weight:600;line-height:1;padding:5px 10px;border-radius:999px;white-space:nowrap;border:1px solid transparent}
.p.rd{background:#fde68a;color:#78350f}.asked{font-size:13px;margin:-2px 0 8px;padding:6px 10px;border-left:3px solid var(--ch);background:var(--chbg);border-radius:4px}
.p.mut{background:transparent;color:var(--mut);border-color:var(--bd);font-weight:500}
.p.cm{background:#dbeafe;color:#1d4ed8}.p.in{background:#ede9fe;color:#6d28d9}.p.as{background:#ccfbf1;color:#0f766e}.p.fl{background:#fce7f3;color:#be185d}
.p.s-prog{background:#dbeafe;color:#1e40af}.p.s-back{background:#e2e8f0;color:#334155}.p.s-rev{background:#fef3c7;color:#92400e}.p.s-done{background:#dcfce7;color:#166534}.p.s-close{background:#fee2e2;color:#991b1b}.p.s-tri{background:#f1f5f9;color:#475569}
.p.t-support{background:#e0f2fe;color:#0369a1}.p.t-bug{background:#fee2e2;color:#b91c1c}.p.t-feature{background:#fef9c3;color:#854d0e}.p.t-story{background:#f3e8ff;color:#7e22ce}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]) .p.cm{background:rgba(59,130,246,.22);color:#93c5fd}:root:not([data-theme=light]) .p.in{background:rgba(139,92,246,.22);color:#c4b5fd}:root:not([data-theme=light]) .p.as{background:rgba(20,184,166,.22);color:#5eead4}:root:not([data-theme=light]) .p.fl{background:rgba(236,72,153,.22);color:#f9a8d4}:root:not([data-theme=light]) .p.s-prog{background:rgba(59,130,246,.22);color:#93c5fd}:root:not([data-theme=light]) .p.s-back{background:rgba(148,163,184,.22);color:#cbd5e1}:root:not([data-theme=light]) .p.s-rev{background:rgba(245,158,11,.22);color:#fcd34d}:root:not([data-theme=light]) .p.s-done{background:rgba(34,197,94,.22);color:#86efac}:root:not([data-theme=light]) .p.s-close{background:rgba(239,68,68,.22);color:#fca5a5}:root:not([data-theme=light]) .p.s-tri{background:rgba(148,163,184,.22);color:#cbd5e1}:root:not([data-theme=light]) .p.t-support{background:rgba(14,165,233,.22);color:#7dd3fc}:root:not([data-theme=light]) .p.t-bug{background:rgba(239,68,68,.22);color:#fca5a5}:root:not([data-theme=light]) .p.t-feature{background:rgba(234,179,8,.22);color:#fde047}:root:not([data-theme=light]) .p.t-story{background:rgba(168,85,247,.22);color:#d8b4fe}}:root[data-theme=dark] .p.cm{background:rgba(59,130,246,.22);color:#93c5fd}:root[data-theme=dark] .p.in{background:rgba(139,92,246,.22);color:#c4b5fd}:root[data-theme=dark] .p.as{background:rgba(20,184,166,.22);color:#5eead4}:root[data-theme=dark] .p.fl{background:rgba(236,72,153,.22);color:#f9a8d4}:root[data-theme=dark] .p.s-prog{background:rgba(59,130,246,.22);color:#93c5fd}:root[data-theme=dark] .p.s-back{background:rgba(148,163,184,.22);color:#cbd5e1}:root[data-theme=dark] .p.s-rev{background:rgba(245,158,11,.22);color:#fcd34d}:root[data-theme=dark] .p.s-done{background:rgba(34,197,94,.22);color:#86efac}:root[data-theme=dark] .p.s-close{background:rgba(239,68,68,.22);color:#fca5a5}:root[data-theme=dark] .p.s-tri{background:rgba(148,163,184,.22);color:#cbd5e1}:root[data-theme=dark] .p.t-support{background:rgba(14,165,233,.22);color:#7dd3fc}:root[data-theme=dark] .p.t-bug{background:rgba(239,68,68,.22);color:#fca5a5}:root[data-theme=dark] .p.t-feature{background:rgba(234,179,8,.22);color:#fde047}:root[data-theme=dark] .p.t-story{background:rgba(168,85,247,.22);color:#d8b4fe}.s{margin-top:8px;font-size:14px;color:var(--mut)}.n blockquote{margin:6px 0 0;padding:4px 0 4px 12px;border-left:3px solid var(--mut)}
.m{display:flex;gap:10px;align-items:center;margin:0 0 8px}.m span{font-size:13px;font-weight:600;color:var(--acc)}
button{font:inherit;font-size:13px;padding:6px 14px;border-radius:6px;border:1px solid var(--acc);background:var(--acc);color:#fff;cursor:pointer}
button.ghost{background:transparent;color:var(--acc)}
button.cpy{font-size:12px;padding:3px 10px;font-weight:500}
.ans{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:12px}
.ans button{background:transparent;color:var(--fg);border-color:var(--bd)}
.ans button.g[aria-pressed=true]{background:var(--okbg);color:var(--ok);border-color:var(--ok);font-weight:600}
.ans button.x[aria-pressed=true]{background:var(--chbg);color:var(--ch);border-color:var(--ch);font-weight:600}
.ans button.d[aria-pressed=true],.ans button.q[aria-pressed=true]{background:var(--bg);color:var(--fg);border-color:var(--fg);font-weight:600}
.ans .stale{font-size:12px;color:var(--ch)}
textarea{width:100%;margin-top:8px;font:inherit;font-size:14px;padding:8px 10px;border-radius:6px;border:1px solid var(--bd);background:var(--bg);color:var(--fg);min-height:38px;resize:vertical}
.c.modify textarea:placeholder-shown,.c.noreply textarea:placeholder-shown{border:2px solid var(--ch);background:var(--chbg)}.c.modify textarea:placeholder-shown::placeholder,.c.noreply textarea:placeholder-shown::placeholder{color:var(--ch);opacity:1}"""

    # A mention in a draft: <a href="/people/<key>">@Full Name</a> (what people.js prints).
    MENTION = re.compile(r'href="/people/[A-Za-z0-9]+"[^>]*>\s*(@[^<]+?)\s*</a>')

    parts = [f"<title>{html.escape(page_title)}</title><style>{css}</style>"
             f"<div class=top><div class=row><span class=cnt id=cnt>{len(codes)} drafts</span>"
             "<button class=ghost onclick='acceptAll()'>Accept all</button><button onclick='copyAnswers(this)'>Copy my answers</button></div>"
             "<div class=st id=st>Nothing is posted until you Accept a draft. Don't send drops it. When you are finished, say done in chat.</div></div>"]
    prev = None; nowhy = []
    def offline(a_, b_):
        # who has time off in the app inside the sprint's dates (dates only, never the kind of leave)
        if not (a_ and b_): return ''
        from datetime import date as _d
        md = lambda x: _d.fromisoformat(x).strftime('%b ') + str(_d.fromisoformat(x).day)
        off = [f"{html.escape(m['name'].split(' ')[0])} {md(o['from'])}{'' if o['to'] == o['from'] else ' to ' + md(o['to'])}{'' if o['approved'] else ' (not approved yet)'}"
               for m in team for o in m.get('off', []) if o['from'] <= b_ and o['to'] >= a_]
        return (f"<p>Time off in the app during these dates: {'; '.join(off)}. Plan less work for them.</p>" if off
                else "<p>Nobody on the team has time off in the app during these dates. Tell me if someone will be out.</p>")

    def answer_box(f_, noreply_ok=False):
        return (f"<div class=ans><button class=g aria-pressed=false onclick=\"mark('{f_}','accept')\">Accept</button>"
                f"<button class=x aria-pressed=false onclick=\"mark('{f_}','modify')\">Modify</button>"
                f"<button class=d aria-pressed=false onclick=\"mark('{f_}','skip')\">Don't send</button>"
                + (f"<button class=q aria-pressed=false onclick=\"mark('{f_}','noreply')\">No reply owed</button>" if noreply_ok else '')
                + "<span class=stale></span></div>"
                f"<textarea autocomplete='off' placeholder='{'What should change, or why no reply is owed? (needed with Modify or No reply owed)' if noreply_ok else 'What should change? (needed with Modify)'}' oninput=\"typed('{f_}')\" onblur=\"saveComment('{f_}')\"></textarea>")
    for c in codes:
        with open(os.path.join(d, c, 'job.json')) as f: j = json.load(f)
        np = os.path.join(d, c, 'note.html')
        if j.get('op'):
            # a sprint.js job: no ticket, so it sits under one "Sprints and epics" heading
            e = lambda k: html.escape(str(j.get(k) or ''))
            if prev != 'OPS': parts.append("<div class=t><b>Sprints and epics</b></div>"); prev = 'OPS'
            if j['op'] == 'sprint-create':
                head, body = 'Make a sprint', (f"<p>Make the sprint <b>{e('name')}</b>, from {e('starts')} at 9 AM to {e('ends')} at 2 PM, Arizona time. "
                                              "Its name stays as it is once made, so change it with Modify if it doesn't fit.</p>"
                                              + (f"<p>Its goal is “{e('goal')}”</p>" if j.get('goal') else '<p>It has no goal written yet.</p>')
                                              + offline(j.get('starts'), j.get('ends'))
                                              + "<p><em>The app has no edit or delete for a sprint yet, so check the name and dates.</em></p>")
            elif j['op'] == 'epic-create':
                head, body = 'Make an epic', (f"<p>Make the epic <b>{e('title')}</b>. The app files it in Triage, reported by you.</p>"
                                              + (f"<p>{e('description')}</p>" if j.get('description') else ''))
            elif j['op'] == 'report':
                en = j.get('entry') or {}
                ee = lambda k: html.escape(str(en.get(k) or ''))
                fr = en.get('type') == 'Feature request'
                head = 'File a new ' + ('feature request' if fr else 'bug')
                fields = ([('Title', 'title'), ('Description', 'description'), ('Problem', 'problem'), ('Proposed solution', 'solution')] if fr
                          else [('Title', 'title'), ('Description', 'description'), ('Severity', 'severity'), ('Steps to reproduce', 'steps'), ('Expected', 'expected'), ('Actual', 'actual')])
                body = ''.join(f"<p><em>{lab}</em><br>{ee(k)}</p>" for lab, k in fields if en.get(k))
                th = j.get('then') or {}
                if os.path.exists(np):
                    body += f"<p><em>Then this {html.escape(th.get('kind') or 'Internal note')} goes on the new ticket" + (f", and it moves to {html.escape(th['stage']['to'])}" if (th.get('stage') or {}).get('to') else '') + ":</em></p>" + open(np).read()
            else:
                head, body = 'Complete a sprint', (f"<p>Complete <b>{e('sprint')}</b>. The app makes the next sprint, the same length, starting the day after "
                                                   "it ends, and moves its unfinished tickets onto it. Finished tickets stay with it.</p>")
            f_ = html.escape(c)
            why = f"<div class=why>{e('why')}</div>" if j.get('why') else ''
            if not j.get('why'): nowhy.append(c)
            rd = "<span class='p rd'>Redrafted</span>" if j.get('redraft') else ''
            if j.get('redraft'): why = f"<div class=asked>You asked: {e('redraft')}</div>" + why
            parts.append(f"<div class=c id='c-{f_}' data-folder='{f_}' data-hash='{draftHash(d, c)}'><div class=k>{rd}<span class='p as'>{head}</span></div>"
                         f"{why}<div class=n id='n-{f_}'>{body}</div>{answer_box(f_)}</div>")
            continue
        # A Resolve or Close always saves its reason on the ticket as a note, so a job with no note.html still writes
        # that one line: say so plainly, and never call it "no note".
        act = {'resolve': 'Resolve', 'close': 'Close without doing it'}.get((j.get('stage') or {}).get('action'))
        reason = html.escape((j.get('stage') or {}).get('text', ''))
        if os.path.exists(np): n = open(np).read()
        elif act: n = f"<p><em>No Comment to the person. {act} saves this reason on the ticket as its note:</em></p><blockquote>{reason}</blockquote>"
        else: n = '<p><em>Nothing is written on the ticket. This job only changes what the pills above say.</em></p>'
        st = j.get('stage') or {}
        kind = html.escape(j.get('kind') or 'Internal note')
        # the action line: assign, stage (with its one line), files, composer tab, mentions
        stage = st.get('action') or 'unchanged'
        if st.get('action') == 'change': stage += f" to {html.escape(st.get('to', ''))}"
        elif st.get('action'): stage += f" ({html.escape(st.get('text', ''))})"
        # post.js moves support work through In progress (SKILL.md, In progress): show it so the card says what happens
        if '/tickets/support:' in j['href']:
            if not st.get('action') and (j.get('kind') == 'Comment') and os.path.exists(np): stage = 'In progress if in Triage or Backlog'
            elif st.get('action') == 'resolve' or (st.get('action') == 'change' and st.get('to') in ('In review', 'Done')): stage += ' (through In progress if in Triage or Backlog)'
        who = MENTION.findall(n)
        # the action pills: composer tab, assign, stage, files (what posting does, in colour, on the card's title line)
        def pill(cls, text): return f"<span class='p {cls}'>{text}</span>"
        sk = (st.get('to') if st.get('action') == 'change' else st.get('action')) or ''
        scls = {'In progress': 's-prog', 'Backlog': 's-back', 'In review': 's-rev', 'Done': 's-done', 'resolve': 's-done',
                'close': 's-close', 'Closed': 's-close', 'Triage': 's-tri'}.get(sk, 's-tri')
        a_ = j.get('assign')
        # the pill's words: the stage it ends in (Resolve / Close show their line under the note)
        sword = {'resolve': 'Resolve', 'close': 'Close'}.get(st.get('action'), st.get('to') if st.get('action') == 'change' else '')
        if '/tickets/support:' in j['href'] and not st.get('action') and j.get('kind') == 'Comment' and os.path.exists(np):
            sword, scls = 'In progress (from Triage or Backlog)', 's-prog'
        pills = ((pill('cm' if j.get('kind') == 'Comment' else 'in', kind) if os.path.exists(np) else '')
                 + (pill('as', 'Assign: ' + ('you' if a_ == 'me' else html.escape(str(a_)))) if a_ else pill('mut', 'Assign: no change'))
                 + (pill(scls, 'Stage: ' + sword) if sword else pill('mut', 'Stage: no change'))
                 + (pill('fl', f"{len(j['files'])} file{'s' if len(j['files']) != 1 else ''}") if j.get('files') else '')
                 + (pill('as', 'New title: ' + html.escape(j['title'])) if j.get('title') else '')
                 + ''.join(pill('as', f"{k.title()}: " + (html.escape(str(j[k])) if j[k] else 'take it out')) for k in ('sprint', 'epic') if k in j)
                 + (pill('as', 'Leaves a running sprint') if j.get('move') else '')
                 + (pill('as', 'Followers: ' + html.escape(', '.join(j['followers']))) if j.get('followers') else ''))
        # screenshots are embedded so the page works on its own
        imgs = ''
        for p in j.get('files', []):
            with open(p, 'rb') as f: imgs += f"<p><img src='data:image/png;base64,{base64.b64encode(f.read()).decode()}'></p>"
        man = f"<div class=m><button onclick=\"cp('n-{c}',this)\">Copy</button><span>Post by hand as {kind}</span></div>" if j.get('manual') else ''
        code = j['href'][-6:].upper()
        base = 'https://staging.advosy.app' if j.get('site') == 'staging' else 'https://advosy.app'
        tb = j['href'].split('/tickets/')[-1].split(':')[0]
        tkind = {'bug': 'Bug', 'feature_request': 'Feature request', 'story': 'Story', 'support': 'Support'}.get(tb, '')
        tcls = {'bug': 't-bug', 'feature_request': 't-feature', 'story': 't-story', 'support': 't-support'}.get(tb, 'mut')
        url = base + j['href']
        if code != prev: parts.append(f"<div class=t><a href='{html.escape(url)}' target=_blank rel=noopener><b>{code}</b></a> <span class='p {tcls}'>{tkind}</span>"
                                      f"<button class='ghost cpy' onclick=\"cpText('{code}',this)\">Copy #</button><button class='ghost cpy' onclick=\"cpText('{html.escape(url)}',this)\">Copy URL</button>"
                                      + (f"<span class=tt>{html.escape(tt)}</span>" if (tt := (j.get('ticket_title') or titles.get(code) or '').strip()) else '') + "</div>"); prev = code
        title = f"<span>To {html.escape(', '.join(w.lstrip('@') for w in who))}</span>" if who else ''
        line = f"<div class=s>Then {act}, which saves this reason as a second note: “{reason}”</div>" if act and os.path.exists(np) else ''
        f_ = html.escape(c)
        why = f"<div class=why>{html.escape(j['why'])}</div>" if j.get('why') else ''
        if not j.get('why'): nowhy.append(c)
        if j.get('redraft'):
            pills = pill('rd', 'Redrafted') + pills
            why = f"<div class=asked>You asked: {html.escape(j['redraft'])}</div>" + why
        noreply_ok = False   # No reply owed is advosy-ticket-review's (its Metric Sentinel); never offered here
        ans = (f"<div class=ans><button class=g aria-pressed=false onclick=\"mark('{f_}','accept')\">Accept</button>"
               f"<button class=x aria-pressed=false onclick=\"mark('{f_}','modify')\">Modify</button>"
               f"<button class=d aria-pressed=false onclick=\"mark('{f_}','skip')\">Don't send</button>"
               + (f"<button class=q aria-pressed=false onclick=\"mark('{f_}','noreply')\">No reply owed</button>" if noreply_ok else '')
               + "<span class=stale></span></div>"
               f"<textarea autocomplete='off' placeholder='{'What should change, or why no reply is owed? (needed with Modify or No reply owed)' if noreply_ok else 'What should change? (needed with Modify)'}' oninput=\"typed('{f_}')\" onblur=\"saveComment('{f_}')\"></textarea>")
        parts.append(f"<div class=c id='c-{f_}' data-folder='{f_}' data-hash='{draftHash(d, c)}'><div class=k>{pills}{title}</div>"
                     f"{why}{man}<div class=n id='n-{f_}'>{n}</div>{line}{imgs}{ans}</div>")
    if extra: parts.append(f"<div class=c>{extra}</div>")

    # ---- page script: answers kept in `A`, saved to db "answers/<folder>" when the db is there ----
    parts.append("""<script>
// a republished page opens at the top, so nothing new is missed below where the reader was
if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; window.scrollTo(0, 0);
const A={};                                   // folder -> {verdict, comment}
const cards=[...document.querySelectorAll('.c[data-folder]')];
const H=Object.fromEntries(cards.map(c=>[c.dataset.folder,c.dataset.hash]));
let db=null, col=null; const timers={}; const busy={}; const again={};
const $=f=>document.getElementById('c-'+f);
const B={g:'accept',x:'modify',d:'skip',q:'noreply'};
function paint(f){const c=$(f),a=A[f]||{};for(const v of Object.values(B))c.classList.toggle(v,a.verdict===v);
  for(const k in B){const b=c.querySelector('.'+k); if(b)b.setAttribute('aria-pressed',a.verdict===B[k]);}}
function count(){let g=0,x=0,k=0;for(const f in H){const v=(A[f]||{}).verdict;if(v==='accept')g++;else if(v==='modify')x++;else if(v==='skip'||v==='noreply')k++;}
  document.getElementById('cnt').textContent=g+' accepted \\u00b7 '+x+' to modify \\u00b7 '+k+' not sent \\u00b7 '+(cards.length-g-x-k)+' not marked';}
function status(t){document.getElementById('st').textContent=t;}
async function save(f){                       // one write at a time per draft; a change made meanwhile is written next
  if(!col)return; if(busy[f]){again[f]=true;return;} busy[f]=true;
  try{const a=A[f]||{}; if(!a.verdict&&!a.comment) await col.doc(f).delete();
      else await col.doc(f).set({folder:f,verdict:a.verdict||'',comment:a.comment||'',hash:H[f],at:new Date().toISOString()});
      status('Answers saved. When you are finished, say done in chat.');}
  catch(e){status('Could not save your answers here ('+(e&&e.code||'error')+'). Use Copy my answers and paste it in chat.');}
  finally{busy[f]=false; if(again[f]){again[f]=false; save(f);}}}
function mark(f,v){const a=A[f]=A[f]||{}; a.verdict=a.verdict===v?'':v; paint(f); count(); save(f);
  const ta=$(f).querySelector('textarea'); if((a.verdict==='modify'||a.verdict==='noreply')&&!ta.value.trim()) ta.focus();}
function typed(f){const a=A[f]=A[f]||{}; a.comment=$(f).querySelector('textarea').value; clearTimeout(timers[f]); timers[f]=setTimeout(()=>save(f),800);}
function saveComment(f){clearTimeout(timers[f]); const a=A[f]=A[f]||{}; const v=$(f).querySelector('textarea').value; if(v!==(a.comment||'')||timers[f]!==undefined){a.comment=v; save(f);} delete timers[f];}
async function acceptAll(){for(const f in H){const a=A[f]=A[f]||{}; if(a.verdict==='accept'||a.verdict==='skip'||a.verdict==='noreply')continue; a.verdict='accept'; paint(f);} count(); for(const f in H) await save(f);}
function answersText(){const g=[],x=[],u=[],k=[],q=[];for(const f in H){const a=A[f]||{};
  if(a.verdict==='accept')g.push(f+(a.comment?' ('+a.comment.trim()+')':'')); else if(a.verdict==='noreply')q.push(f+' - '+((a.comment||'').trim()||'(no reason yet)')); else if(a.verdict==='skip')k.push(f+(a.comment?' ('+a.comment.trim()+')':'')); else if(a.verdict==='modify')x.push(f+' - '+((a.comment||'').trim()||'(no comment yet)')); else u.push(f+(a.comment?' ('+a.comment.trim()+')':''));}
  return ['Accept: '+(g.join(', ')||'none'),'Modify: '+(x.length?'\\n  '+x.join('\\n  '):'none'),"Don't send: "+(k.join(', ')||'none'),'No reply owed: '+(q.length?'\\n  '+q.join('\\n  '):'none'),'Not marked: '+(u.join(', ')||'none')].join('\\n');}
async function copyAnswers(b){const t=answersText();try{await navigator.clipboard.writeText(t);b.textContent='Copied';}
  catch(e){prompt('Copy your answers:',t);} setTimeout(()=>b.textContent='Copy my answers',2500);}
async function cpText(t,b){const o=b.textContent;try{await navigator.clipboard.writeText(t);b.textContent='Copied';}catch(e){const a=document.createElement('textarea');a.value=t;document.body.appendChild(a);a.select();document.execCommand('copy');a.remove();b.textContent='Copied';}setTimeout(()=>b.textContent=o,2000)}
async function cp(id,b){const el=document.getElementById(id);const done=t=>{b.textContent=t;setTimeout(()=>b.textContent='Copy',2500)};
  try{await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([el.innerHTML],{type:'text/html'}),'text/plain':new Blob([el.innerText],{type:'text/plain'})})]);return done('Copied')}catch(e){}
  try{const r=document.createRange();r.selectNodeContents(el);const s=getSelection();s.removeAllRanges();s.addRange(r);if(document.execCommand('copy'))return done('Copied');done('Selected: press Ctrl+C')}catch(e){done('Selected: press Ctrl+C')}}
count();
(async()=>{
  try{db=window.claude&&await window.claude.use('db');}catch(e){db=null;}
  if(!db){status('Answers are not saved on this page. Mark them here, then use Copy my answers and paste it in chat.');return;}
  col=db.collection('answers'); let loaded=false;
  const slow=setTimeout(()=>{if(!loaded)status('Your saved answers cannot be reached yet. You can keep marking; Copy my answers always works.');},10000);
  col.onSnapshot(snap=>{
    if(!snap.metadata.fromCache){loaded=true;clearTimeout(slow);}
    for(const d of snap.docs){const b=d.data()||{}, f=b.folder||d.id; if(!(f in H)||busy[f]||timers[f]!==undefined)continue;
      const c=$(f), s=c.querySelector('.stale');
      if(b.hash!==H[f]){A[f]={}; s.textContent=b.verdict?'Changed since you marked it: please look again':''; c.querySelector('textarea').value=''; paint(f); continue;}
      s.textContent=''; A[f]={verdict:b.verdict||'',comment:b.comment||''};
      const ta=c.querySelector('textarea'); if(document.activeElement!==ta) ta.value=A[f].comment; paint(f);}
    count();
  },e=>{clearTimeout(slow);status('Saving is off here ('+(e&&e.code||'error')+'). Mark them here, then use Copy my answers and paste it in chat.');});
})();
</script>""")
    # Each build saves to its own collection, so a rebuilt page starts with every box empty and nothing marked
    # (the reviewer's ruling, Dec 4, 2026). Read the answers from the collection printed below.
    import time
    coll = 'answers-' + time.strftime('%Y%m%d-%H%M%S', time.gmtime())
    page = ''.join(parts).replace("db.collection('answers')", "db.collection('" + coll + "')")
    with open(out, 'w') as f: f.write(page)
    print('wrote', out)
    if nowhy: print('no why line (add one, then rebuild):', ' '.join(nowhy))
    print('collection:', coll)
