# Note rules (single source: used by me and copied into every reviewer brief)

Notes cannot be edited or deleted, and files cannot be removed once uploaded. Get them right first.

There are two kinds of writing, with different shapes: **Internal notes** to the team (reviews, questions,
follow-ups) and **Comments** to the person the ticket is for, or anyone else off the team (Writing to people, below).
One note never does both: a question for the team ("who will take it") is always an Internal note, and an update to
the requester is its own Comment in its own folder (`<CODE>-requester`). Never the Email or Text tabs (broken). The
app's own automatic notes ("Assigned to X, moved to Backlog.") are not ours.

## Internal notes: shape
- **Everyone's part first, then the mention.** When part of an Internal note is only for the record (a status
  anyone reading the ticket should see, but the mentioned person does not need), it goes first, before the mention.
  The mention then starts the part that person needs. This keeps what they are sent to what concerns them:
  "Test profile photo has been removed. <mention> The test folder in Storage is still there ... Could you remove it,
  please?" When the whole note is for them, the mention simply comes first.
- **The opening line gives the outcome and the action**, written for this ticket: "Fixed on the live site.
  Resolving." / "Still happening for bugs filed from the Report dialog. Already with <DEV_SHORT>." Anything else
  the reader should know first (a side note, something left behind from testing) goes in this same paragraph, one
  sentence each. No fixed title, no closing "Result:" line. A follow-up, a hand-off
  or a "who will take it" note is one or two plain sentences, the mention placed as above.
- **It must match how it was checked.** "On the live site" only when seen live; otherwise "in the production
  code" or "from the code and permission rules". Never say a still-open ticket "fixes" something; it "covers" it.
- **When the note asks someone for something, open with the ask and one short line of why**, then stop: no recap of
  what the rest of the note already says ("Staging blocks emails and texts to anyone not on its allow list, so we need
  an approved test email and phone number to finish the checks. Can we get one, please?").
- **Say what you mean, in plain sentences.** After the opening, the details are short plain paragraphs, the way
  the reviewer would explain it to a colleague: what happened, what we found, and what we need. No labels ("Found -",
  "Cause -", "Also -", "Seen -", "Related -", "Question for <DEV_SHORT> -" and the like), no title lines, no list of
  findings. A related ticket is named in a sentence ("This builds on D4TBZP, which added followers."). A question
  comes last, asked directly ("Should the notice only go to someone on Tech and Tools?").
- **A numbered list only to answer someone's own numbered list** (a developer's numbered tests, a person's numbered
  asks): keep their numbers, each line a plain sentence with no label, in one block (`<p>1. ...<br>2. ...</p>`, a
  line break per item, never a paragraph per line, which shows as double spacing).
- **Say exactly what the page showed and what really happened.** Never a phrase that suggests something worked when
  it did not: "the text appears once on the lead as Pending, but it never left the server", not "it sent once".
- **Name the code by repo path** in a sentence (`apps/erp/...`) when a still-valid ticket comes down to particular
  files: the board watches those files and flags a re-check when a change to them reaches production. Example:
  "<mention> Fixed on the live site, so I am resolving it. Notes were being cut off at 100 characters in
  apps/erp/app/components/OPage/tickets/TicketCommentText.vue, and <DEV_SHORT>'s Nov 11 change fixed it. A 140
  character note now shows in full."
- **As short as it can be, and say each thing once.** Cut lead-in words and framing ("Left behind from testing",
  "Side note" as its own paragraph); one sentence per fact. Do not restate a fact in a later label or in the
  screenshot sentence. Point to a related ticket that already explains it ("same cause as XXXXXX", "filed as XXXXXX")
  instead of explaining it again. Summarise the report only when it adds something (e.g. the real report was in
  the record's Steps field).
- **Every assignment carries a note that says why** ("This one is yours since it is network work."). Never open a
  note with "Assigned to": the board reads that as the app's automatic line and ignores the note. A support ticket left
  unassigned gets an Internal note that mentions the owners and asks who will take it. A bug, feature request or
  story mentions nobody on the team: it waits in the Backlog for the developers, who get only its sprint check-ins
  (SKILL.md, Dev tickets: sprints and check-ins).
- **Say what could not be tested and why** only when it leaves real doubt about the verdict, in a few words (never
  in a Comment). Skip it when it would only say that an obvious, risky test was not run.
- **Test data left behind** (a test folder, a test file, a test record) is named in both the review note and the
  Resolve or Close line, saying it can be deleted. The note tells the person it mentions; the stage line is the
  record for anyone who opens the ticket later. Saying it in both is not a repeat.
- **Anything owed later carries its date**, right after a promise word, so the board finds it in a later session:
  "Checking back Tue 12/1." / "Charles is out until Monday 11/30." Never "soon" or "later", and never tomorrow:
  use the check-back date `board.js` prints (two working days out at the earliest). Our own check-backs go in an
  Internal note; Comments make no time promises, except the 24-hour close warning (SKILL.md, The 24-hour close).
  Acting on an owed date, the note says what was done, or gives
  a new dated check-back when it is still waiting: that is what clears the board's flag.
- **Something the reviewer told a person off the ticket** (Google Chat, a call, in person) is recorded on the ticket
  as an Internal note: what they were told, and what we are waiting on.
- **A reply that came in another way** (email, text, the Inbox) is recorded as what they said, in one plain sentence
  ("Brett gave us the title for the Foreman seat. It should be called Site Supervisor." / "Elijah replied with
  thanks."), not how the reply travelled.

## Writing to people (Comments)
A Comment goes to the person the ticket is for ("Who it is for", or the reporter when that is blank), written the
way the reviewer writes: a greeting by first name, what is happening in plain words, and the two standard lines when they are due.
- **Open with the mention and a greeting:** `<mention> Hi Luke, ...`.
- **A Comment that asks the person for something keeps the ticket open.** After the greeting, the ask comes first,
  kindly ("<mention> Hi Brett! Could you please let us know what the Foreman seat that Alex created should be
  called? Once you let us know here, we will pass it along."), then any other news. Close the ticket only after they
  answer, in a new Comment that thanks them. Thank them where it fits ("thanks for sending
  this in"). Do not add a closing "Thanks!" when the message already thanked them or where it does not read well.
- **Say what is happening.** "We are still working on it." Name a teammate only when the person needs to know who
  will reach them ("Charles McCormick will look at your tablet in the morning."), in plain text: a Comment cannot
  notify a teammate, so the @ goes in an Internal note. When something is not ours to support, say so kindly and say
  where it goes ("Signage is not something our support team handles, so ..."). Never point at a delay by date
  ("back in September").
- **Never assume they saw an Internal note**, whoever they are. Tell them in the Comment what the team said and ask
  them what we need ("Gary's view is ... Would you like us to go ahead with that, or keep it as it is?").
- **No time promises about our work.** No "within 48 hours", "within 24 hours", "weekly". The one time a Comment
  gives is the 24-hour close warning, which is about their answer, not our work, and ends the Comment whenever the
  ball is in their court (SKILL.md, The 24-hour close): "If we don't hear back from you within 24 hours, we will close this ticket, and you can reply here anytime to reopen it." The standing line is
  "We will continue to provide ticket updates here." (not "You can expect regular updates"). Team schedules, days
  off and absences are not mentioned, unless one explains the exact wait they asked about ("Charles is out of the
  office until Monday" when they need into Charles's office).
- **Link every support ticket you name** (one they can open): `<a href="https://advosy.app/tickets/support:<id>">CODE</a>`.
  A bug, feature request or story is named by its code and never linked: people off the team cannot open it, so the
  link shows them "Ticket not found" (SKILL.md, Dev tickets).
- **Everyone a Comment on a support ticket reaches can open it.** Someone it mentions who is not the reporter, a
  follower, the assignee or on the team goes in the job's `"followers"` (SKILL.md, Who can open a ticket).
- **Directions use the app's real words**, checked in the code (menu items, button labels), and start from where
  they are: "Click your profile picture or your initials in the far lower left of Advosy.app", then numbered
  steps. A direct link where there is one.
- **The two standard lines**, each its own paragraph (the contact line is never a line break
  under the status line):
  - Status: "To check on the status of your request anytime, click Support in your left menu or go to
    <a href="https://advosy.app/support">advosy.app/support</a>, and look under My open tickets. Click the ticket
    to see every update."
  - Contact: "If you have questions, reply here, or email/Google Chat <REVIEWER_EMAIL>."
  They go on the first Comment to someone on a ticket, on an update a day or more after the last Comment that
  carried them, and on the closing message. Any other Comment (a quick follow-up the same day, an answer to the
  question they just asked) leaves them off, since they already have them. `sentinel.js` leaves them off when a
  Comment in the last day carried them, and `lint.js` asks for the contact line only on a Resolve/Close. A closing
  message (we are closing it), a message to someone who cannot sign in and a dev ticket's messages carry only the
  contact line. A resolved message uses its own contact line (Wording, below).
- **By ticket type:**
  - Metric Sentinel replies (SKILL.md, Metric Sentinel): generic on purpose and sent before any review, so they
    say nothing about the ticket itself. `sentinel.js` writes them in this wording only (board.js recognises them by
    it); each greets by first name, thanks them, says one thing, and closes with the standing line and the two
    standard lines when they are due (above) (a dev ticket's and a no-login message's only the contact line):
    first reply "<mention> Hi Luke, thank you for sending this in. We have your request and are looking into it, and
    we will continue to provide ticket updates here."; reply "... thank you for your reply. We have your message and
    are looking into it, ..."; update "... a quick update on your request. We are still looking into your request,
    ..."; weekly update while waiting on a third party "... We are still waiting to hear back from the people helping
    with this, ..." (never naming who); on a converted ticket, a reply "... thank you for checking in. Your request is
    still with the developers as feature request XXXXXX, and your ticket stays In progress until it is done. We will
    update you here as soon as it is." and the 30-day check-in "... we have not forgotten your request. It is still
    with the developers as feature request XXXXXX, waiting in their queue, ... Thank you for your patience. ..."; dev
    first reply (a fallback) "... thank you for reporting this. We have it and are looking into it, and we will let
    you know here when it is resolved." The greeting rotates so no ticket gets the same one twice; that is the only
    variation, and the batch rule below does not apply to them.
  - Support: what we are doing, then the standing line.
  - Converted (their support ticket became a bug or a feature request; SKILL.md, Converted support tickets), gently:
    thank them for the report or the suggestion, say it is now with the developers as bug or feature request XXXXXX
    (named by its code, no link), that the team works on these as we are able, and that their ticket stays In progress
    until it is done and we will update them here then. Then the status line and the contact line. Never say the
    ticket is closed. No dates, no sprints, no promise it will be built.
  - Converted, the dev ticket closed: on the support ticket. Done: what was done and to check it, with the 24-hour
    close warning (In review). Closed without doing it: plainly why, and what they can do instead if anything, with
    the same warning (In review; then Close without doing it, with the reason).
  - Someone off the team never hears on a dev ticket: they hear on their support ticket. Only under the older rule
    (their support ticket was resolved at conversion, before Dec 3, 2026) is the resolved message a Comment on the dev
    ticket mentioning them, whose first sentence is the whole message (the notice carries only the start, and they
    cannot open the ticket), with only the contact line. A teammate who filed a dev ticket is told on it when it is
    resolved, in an Internal note that mentions them.
  - Duplicate: only when they did not file the keeper too (then the reply goes on the keeper, never on the
    duplicate). A support ticket keeper: link it, and add them as a follower of it. A dev ticket keeper (they cannot
    open it): link their support ticket to it and keep it open, In progress (SKILL.md, Converted support tickets);
    say it is the same as one already with the developers, named by its code, and that we will update them here
    when it is done.
- **How to file a feature request themselves** (Ctrl+Alt+T, Command+Option+T on a Mac, then Feature request) is
  given only to a holder of a Tech and Tools or Integrator seat (`people.js` says "internal_note_tells": true).
  Everyone else keeps filing support requests; making the feature request is our job.
- **Seats (seating, unseating, new users).** Each person's manager seats and unseats their own people; Tech and
  Tools does not, and a Comment never says or implies we will. We are glad to start those conversations with the
  managers. The one hold-up on our side is a person with no record to pick under New User. A manager's onboarding
  list is theirs to work: never offer to check it or mention checking it. Point people to the guides in Support,
  linked by name:
  [Assign a Person to a Seat](https://advosy.app/support/kb/article/assign-a-person-to-a-seat),
  [Remove a Person from a Seat](https://advosy.app/support/kb/article/remove-a-person-from-a-seat) and
  [Create a New Advosy.app User](https://advosy.app/support/kb/article/create-a-new-user).
  - Before anyone is created, look for an existing record (`query.js` on `person` by part of the name, or the
    personal email): people often sign up first under a personal email or a username. When one exists, tell them
    what to type and which record to pick ("type slguinn and pick Slguinn0306"), and which address goes in
    Work/Login Email.
  - For someone not in the app yet: typing one letter in the New User box shows the Create option. Never tell them to
    type a name (a name can match other people and hide Create).
  - A seating request that is not done yet goes to In review with a Comment asking them to try it with the guides
    and let us know here how it goes, ending with the 24-hour close warning.

## Wording (both kinds)
- **Always polite: please and thank you.** Every ask says please, and every note that asks a teammate for something
  ends with a thanks ("Thank you!", "Thanks!"). A note only for the record needs neither. Ask, never demand or hint: "When one of you gets the chance, could we look into this,
  please?" and "Please update this ticket when you can.", never "A quick note here on where it stands would help."
  A follow-up says what is still open and asks kindly; it never sounds impatient or keeps score of how long it has been.
- **Vary the wording.** Notes in one batch go to the same few people, so no two say the same thing the same way:
  change the opening, the sentence order and the closing thanks from note to note (the two standard closing lines
  of a Comment stay as they are). Reread the batch side by side before showing it.
- **Resolved messages** (a fix or a built request) close with "If you have questions or are still experiencing
  issues, reply here, or email/Google Chat <REVIEWER_EMAIL>." in place of the usual contact line.
- **Write like a person, and keep it short.** Plain sentences, the way the reviewer would say it to a colleague.
  No template phrases, no labels, nothing the reader does not need.
- No emojis. No em dashes or en dashes (use a period, a comma or a plain spaced hyphen " - "). No colon in the
  middle of a sentence ("We have a few changes waiting on it: a, b and c"). Talking to someone, that reads like AI
  and is a giveaway; say it the way the reviewer would out loud ("It also settles the question, since ..."). A
  semicolon is fine where it is grammatically right. No
  labels (Say what you mean, above). No bold anywhere, no horizontal lines, no headings.
- Plain language for a non-engineer; explain a code term when one is needed.
- Quote marks only around exact text. Never a paraphrase of a spec, commit or ticket in quotes.
- Slashes without spaces (Steps/Expected/Actual, Work/Login Email), even where the app's own label has them.
- **First person is the person running the skill, nobody else.** Notes post as them, so what they did is "I"
  ("I tested it signed in", "my profile picture"), and "we" is the team. Anyone else on the ticket is named:
  "Zach tried it on his iPad and it failed." Never the poster's own name in the third person (`post.js` refuses a
  note that names the person posting it; quotes from a page are fine).
- **People:** in Internal notes, name colleagues where it helps the reader (who reported it, who hit the bug, who
  decided). Never guess pronouns from a name: use the name again or "they". Summarise a colleague's message rather
  than quoting it word for word.

## Copying someone's words

When a merge or a split carries another ticket's description or notes over, copy them word for word inside a
`<blockquote>`, one per piece, each after a plain line saying where it came from and when ("VC5D6P's description",
"My note on VC5D6P, Nov 19"). Keep their formatting; the house style is for our own words, and lint skips what is
quoted. Mention links in copied notes become plain names, so nobody is notified twice. A short summary of the whole
ticket above the copy is welcome when it helps whoever does the work next; never repeat what the keeper already says.

## Titles (new tickets)
- A new ticket's title, or a support ticket's summary, is a few words that name the problem, at most 45 characters
  (`lint.js` refuses longer): "KB list keeps deleted article", "Notice replies miss the ticket". No full sentence,
  no "when", no cause or fix; those go in the description.

## Screenshots
- Only one the note relies on (the bug happening, or the fix working). Never a ticket page, never two showing
  the same thing, never "just in case", never one that only shows nothing happened, none on a duplicate.
- Never other people's personal details (personal email, phone) or company financials (revenue, margins,
  balances). Narrow the view (e.g. only the reviewer's own record) or describe it in words.
- The note says in a sentence what the attached screenshot shows ("The attached screenshot shows the error on the
  Leads page."). Never a bare file name.

## Verdicts
| Verdict | Assign to | Stage action |
|---|---|---|
| Fixed | the reviewer (`"me"`) | **Resolve**; for a support ticket the person is told first (Support done) |
| Duplicate | the reviewer (`"me"`) | **Close without doing it**, "Duplicate of XXXXXX"; the keeper gets the full review. When the same person filed both, they hear from us on the keeper only (no Comment on the duplicate: it only makes more notices). When someone else filed the keeper, the person is told on the duplicate which ticket to follow |
| Invalid / not an app bug | the reviewer (`"me"`) | **Close without doing it** |
| Works now / cannot reproduce (no fix found) | the reviewer (`"me"`) | **Close without doing it**; the note invites a reopen |
| Still valid / partly fixed | unchanged when someone has it (`null`). Unassigned support: `null`, and the Internal note mentions the owners, <IT> (hardware, general Gmail) or <DEV> (delegation, a design question), asking who will take it. A bug, feature request or story: `null`, mentioning nobody | in Triage: **Change stage** to Backlog (a support ticket we have written to: In progress); otherwise leave it |
| Story / feature request already built | the reviewer (`"me"`) | **Resolve** |
| Story / feature request still open | unchanged | in Triage: **Change stage** to Backlog; otherwise none (a note only when the review found something new) |
| Support done, not seen by us | unchanged | a Comment that says what was done and asks them to check it, ending with the 24-hour close warning; **Change stage** to In review; with no reply, the closing Comment (below), then **Resolve** |
| Support done, seen by us (we can see the result, or we settled it with them already) | the reviewer (`"me"`) | a Comment that says what was done and to reach out if they need anything; **Resolve** |
| Support that is dev work (a bug or a feature) | the reviewer (`"me"`) | Propose converting it. Once the reviewer approves, `convert.js`, then the Comment (By ticket type, Converted), or an Internal note when the person was told another way, linking the new ticket either way; **Change stage** to In progress, **never Resolve** (SKILL.md, Converted support tickets). The new bug or feature request gets an Internal note with the review, mentioning nobody, and goes to Backlog |
| Converted support, dev ticket resolved | unchanged | a Comment on the support ticket: what was done, check it, the 24-hour close warning; **Change stage** to In review; with no reply, the closing Comment (below), then **Resolve** |
| 24 hours and the working day after passed, no reply ("close it (asked to confirm)") | unchanged | **Never a bare Resolve or Close.** First a short, polite Comment to the person: we did not hear back, so we are closing the ticket, and they can reply here to reopen it or submit a new ticket. Then **Resolve** (or Close without doing it, with the reason). One job: the Comment and the stage together |
| Converted support, dev ticket closed without doing it | unchanged | a Comment on the support ticket: why, what they can do instead, the 24-hour close warning; **Change stage** to In review; **Close without doing it** with the reason once they are fine with it or the 24 hours pass with no reply; pushback goes to the reviewer |
| Support still being worked | unchanged | a Comment whenever something changes, and at each review day that has had none (SKILL.md, Review days); a team follow-up the same way. Assigned to someone other than the reviewer: also after 2 working days with nothing on it, any day (SKILL.md, Assigned to someone else: 2 working days). A converted support ticket: none while the dev ticket is open, only an answer when they write and the 30-day check-in. Waiting on a third party: a weekly update and a weekly ping instead (SKILL.md, Waiting on a third party) |
| Nudge due (support and requester follow-ups; a critical bug's follow-up every 2 working days) | unchanged | none; "Follow-up 1 - ", "Follow-up 2 - ", ... with a mention (Internal note to the team, Comment to anyone else). On a dev ticket: the assignee, or both developers when unassigned; one short question (any news on it, or what is in the way), nothing else (SKILL.md, Dev tickets: sprints and check-ins) |
| Sprint check-in due (a dev ticket in a sprint, at a set point of it) | unchanged | none; an Internal note with a mention (the assignee, or both developers when unassigned): one short, friendly question, whether they think it will be done by the end of the sprint (named, with its end date) or whether we should move it to another sprint, then thanks. Nothing else (SKILL.md, Dev tickets: sprints and check-ins) |
| Requester silent ("Follow-up N due") | unchanged | while the problem is still valid, the next follow-up: a Comment that opens "Follow-up N - ", mentions them and asks the one thing we need again, kindly and briefly. Once it is no longer valid: a last Comment that says plainly why we are closing it, with the fix details (no "Closing" opener), assigned to the reviewer (`"me"`); then **Close without doing it** |
| Still valid, nothing new since our last note | unchanged | **no note** (a support ticket still gets its review-day Comment) |
| Needs info | on a support ticket, whoever must answer: the reporter when someone else filed it, the developer (`"<DEV>"`) for a code or design question; `null` if it is already theirs. A bug, feature request or story: `null`, mentioning nobody; the note says what is open for whoever picks it up | none |

A ticket that stays open never stays in Triage after a review: assigning moves it to Backlog; otherwise the job
says `"stage": {"action": "change", "to": "Backlog"}` (a support ticket we have written to: `"to": "In progress"`). If it is unclear whom to mention, do not guess: say so.

A mention is a link, `<a href="/people/<key>">@Full Name</a>`, always the full name: get it with `node <TOOLS>/people.js "<Full Name>"`, which also says whether the app will tell them. A typed @Name notifies nobody and lint refuses it. An Internal note tells only mentioned team members (Tech and Tools, the Integrator seats); a Comment tells mentioned seat holders and the reporter, so mention anyone else in a Comment. A mention never lets
anyone open the ticket: on a support ticket, add them as a follower in the same job (SKILL.md, Who can open a ticket). The writer is never told (a note that mentions the reviewer, who posts as themselves, sends them nothing). A note never asks the reviewer a question; the question goes to the person who can answer it.
- A Comment cannot reach a team member who did not file the ticket (`post.js` refuses it): write to them in an
  Internal note, in the same Comment wording.
- A person with no active seat cannot be told by the app (`people.js` says so, and `post.js` refuses the mention):
  draft the message in Comment wording without the status line (they cannot sign in); it goes by Google Chat or
  email, and an Internal note records it (SKILL.md, Reaching someone the app cannot tell).

A bug asking to change something working as designed (e.g. removing a button that exists by design) is still valid: say in
the note that it is a design change, for the developers to decide when they pick it up from the Backlog (no mention:
SKILL.md, Dev tickets: sprints and check-ins).

Check a draft with `node <TOOLS>/lint.js note.html` (a job.json checks its note.html and its kind) before handing it over. `post.js` and `report.js` run the same check.
