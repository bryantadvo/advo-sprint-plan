#!/usr/bin/env python3
# Usage: python3 answers.py <reviews dir> <answers.json> <CODE> [<CODE> ...]
# Reads the reviewer's answers from the drafts page and says, per draft folder, what may be posted.
# <answers.json> is the list of the page's answers collection: a JSON file as returned, a file of one JSON object per
# line (the artifact server's list tool with as_file), or the folder an out_dir wrote (every .json file under it is read).
# A comment with no button pressed counts as Modify. Every object holding "folder" and "verdict" is one answer.
# Each <CODE> is a draft folder shown on the page, in page order.
# A draft counts as Accepted only when its answer says "accept" AND the answer's hash equals the hash of the draft's files now
# (build-review.draftHash). A draft changed after it was marked is "changed since marked": show it again, never post it.
# Prints six groups (Accept, Modify, Don't send, No reply owed, Changed since marked, Not marked) and, last, a JSON line
# {"accept": [...], "by_hand": [...], "no_reply": {folder: reason}}: "accept" lists the only folders post.js may post;
# "by_hand" lists accepted "manual" jobs (no active login, or the reviewer posts it), never given to post.js; "no_reply"
# is the cards marked No reply owed, with the reviewer's reason (sentinel.js --no-reply drafts each note; one
# with no reason yet: ask why). Don't send and No reply owed drop the draft.
# Exits 0 always; the groups are the answer.
import json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from importlib import import_module
draftHash = import_module('build-review').draftHash

d, dump, codes = sys.argv[1], sys.argv[2], sys.argv[3:]
found = {}
def walk(x):
    if isinstance(x, dict):
        if 'folder' in x and 'verdict' in x: found[x['folder']] = x
        for v in x.values(): walk(v)
    elif isinstance(x, list):
        for v in x: walk(v)
    elif isinstance(x, str) and x.strip()[:1] in '[{':
        try: walk(json.loads(x))
        except ValueError: pass
if os.path.isdir(dump):
    for root, _, names in os.walk(dump):
        for n in sorted(names):
            if n.endswith('.json'): walk(json.load(open(os.path.join(root, n))))
else:
    text = open(dump).read()
    try: walk(json.loads(text))
    except ValueError:  # one JSON object per line, as the artifact server's list tool saves it
        for line in text.splitlines():
            if line.strip():
                try: walk(json.loads(line))
                except ValueError: pass

accept, modify, skip, noreply, stale, unmarked = [], [], [], {}, [], []
for c in codes:
    a = found.get(c); note = (a or {}).get('comment', '').strip()
    if not a or (not a.get('verdict') and not note): unmarked.append(c); continue
    if not a.get('verdict'): a = {**a, 'verdict': 'modify'}  # a comment with no button pressed asks for a change
    if a.get('hash') != draftHash(d, c): stale.append(c); continue
    if a['verdict'] == 'accept': accept.append(c + (f' ({note})' if note else ''))
    elif a['verdict'] == 'noreply': noreply[c] = note
    elif a['verdict'] == 'skip': skip.append(c + (f' ({note})' if note else ''))
    elif a['verdict'] == 'modify': modify.append(c + ' - ' + (note or '(no comment yet: ask what to change)'))
    else: unmarked.append(c + (f' ({note})' if note else ''))
for name, items in (('Accept', accept), ('Modify', modify), ("Don't send", skip), ('No reply owed', [f"{c} - {r or '(no reason yet: ask why)'}" for c, r in noreply.items()]), ('Changed since marked', stale), ('Not marked', unmarked)):
    print(f"{name} ({len(items)}):" + ''.join('\n  ' + i for i in items))
def manual(c):
    try: return bool(json.load(open(os.path.join(d, c, 'job.json'))).get('manual'))
    except (OSError, ValueError): return False
ok = [g.split(' (')[0] for g in accept]
print(json.dumps({'accept': [c for c in ok if not manual(c)], 'by_hand': [c for c in ok if manual(c)], 'no_reply': noreply}))
