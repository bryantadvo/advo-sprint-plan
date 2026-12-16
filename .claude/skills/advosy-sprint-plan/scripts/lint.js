// Usage: node lint.js <note.html | job.json | text> ...   Prints OK, or the problems and exits 1.
// One check for every note, stage line and new-ticket field. Used by post.js and report.js too, so a draft that
// passes here is not refused later.
//   note.html  the house-style rules below, and no typed @Name
//   job.json   the same for note.html beside it (or noteHtml in the job), the stage line and any new-ticket fields,
//              plus: the marker is in the note, a posting job has a marker, Resolve/Close has its line, the kind is
//              Internal note or Comment, no ticket attachment is listed for upload, and a Comment has no retired
//              wording, and a closing one (Resolve/Close) ends with the contact line
//   text       the house-style rules only
const fs = require('fs'), path = require('path');
const TITLE_MAX = 45;   // a new ticket's title or support summary (note-rules.md, Titles)
// House style (note-rules.md, Wording): each entry is [pattern that must not appear, what to tell the writer].
const RULES = [
  [/[—–]/, 'em or en dash'],
  [/\p{Extended_Pictographic}/u, 'emoji'],
  [/<hr|\n---/i, 'horizontal line'],
  [/<h[1-6][\s>]/i, 'heading'],
  [/<strong>\s*Result:/i, 'closing "Result:" line (the opening line already says the outcome)'],
  [/<(strong|b)[\s>]|\*\*\S/i, 'bold (notes are plain text)'],
  [/(^|<p>|<br\s*\/?>|\n)\s*(\d+\.\s*)?(Cause|Found|Fix|Checked[^:<\n-]{0,40}|Not tested|Question for [^:<\n-]{1,40}|Related|Also|Seen[^:<\n-]{0,20}|Tests|Other findings|Screenshot|Attached Screenshot)\s*(:|-\s|<br)/i, 'a label ("Found - ", "Question for ... - " and the like): say it in a plain sentence (note-rules.md, Say what you mean)'],
];
// Comments to people (note-rules.md, Writing to people): wording the reviewer retired, and the contact line every
// Comment closes with.
const COMMENT_RULES = [
  [/(?<!\b(?:hear|heard|reply|respond)\b[^.<]{0,40})within\s+(24|48)\s+hours|\b48 hours\b|at least once a week|every 7 days/i, 'a time promise (say "We will continue to provide ticket updates here.")'],
  [/You can expect regular updates/i, 'vague update line (say "We will continue to provide ticket updates here.")'],
  [/To check on it anytime/i, 'say "To check on the status of your request anytime"'],
  [/lifebuoy/i, 'icon description (say "click Support in your left menu")'],
  [/<strong>\s*Not tested|\bNot tested\s*(:|-\s)/i, '"Not tested" belongs in an Internal note, not a Comment'],
];
function lintComment(html, closing) {
  const out = COMMENT_RULES.filter(([re]) => re.test(html || '')).map(([, why]) => why);
  if (closing && !/If you have questions[^.]{0,60}?, reply here/i.test(noteTextOf(html))) out.push('missing the contact line ("If you have questions, reply here, or email/Google Chat ...")');
  return out;
}
const noteTextOf = h => (h || '').replace(/<[^>]+>/g, '');
// Notes post as the person running the skill, so what they did is written "I" and only other people are named
// (note-rules.md, Wording). namesPoster(html, "Full Name") is true when the note names the poster in the third person:
// their full name anywhere, or their first name with its capital letter, not as a sentence's first word (where it may
// just be a word, like "Will" or "Mark") and not followed by someone else's surname. Mention links, email addresses
// (the contact line) and quoted text (exact words from a page) are left out.
function namesPoster(html, fullName) {
  if (!html || !fullName) return false;
  const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = fullName.trim().split(/\s+/), first = parts[0], last = parts[parts.length - 1];
  const words = html.replace(/<a\s[^>]*>[\s\S]*?<\/a>/g, ' ').replace(/<\/(p|li|h\d)>/gi, '. ').replace(/<[^>]+>/g, ' ')
    .replace(/\S+@\S+/g, ' ').replace(/&quot;[^&]*?&quot;|"[^"]*"|\u201c[^\u201d]*\u201d/g, ' ');
  if (new RegExp('\\b' + esc(fullName.trim()) + '\\b').test(words)) return true;
  if (parts.length < 2) return false;
  const firstRe = new RegExp('\\b' + esc(first) + "(?:'s)?\\b(?!\\s+(?!" + esc(last) + '\\b)[A-Z])');
  return words.split(/(?<=[.!?])\s+/).some(s => firstRe.test(s.trim().replace(/^\S+/, '')));
}
// Words copied from another ticket or a person (a merge, a quote) go in a <blockquote>, exactly as written; the house
// style is for our own words, so the rules skip what is quoted (note-rules.md, Copying someone's words).
const unquoted = t => (t || '').replace(/<blockquote[\s>][\s\S]*?<\/blockquote>/gi, ' ');
function lint(text) { return RULES.filter(([re]) => re.test(unquoted(text))).map(([, why]) => why); }
// The note's plain text, as the marker is compared against it (tags removed, common entities decoded).
const noteText = html => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ');
function lintJob(job) {
  const out = [];
  // house style on every free-text field a job or a new ticket can carry
  for (const [k, v] of Object.entries({ noteHtml: job.noteHtml, stage: job.stage?.text, title: job.title, summary: job.summary, description: job.description, details: job.details, steps: job.steps, expected: job.expected, actual: job.actual }))
    for (const why of lint(v)) out.push(k + ': ' + why);
  // A new ticket's title (or support summary) is a few words that name the problem: the board, lists and notices cut
  // long ones off. Detail goes in the description.
  for (const k of ['title', 'summary']) if (job[k] && job[k].length > TITLE_MAX) out.push(`${k}: ${job[k].length} characters; keep it under ${TITLE_MAX + 1} (a few words, detail goes in the description)`);
  // A mention is a link to the person, <a href="/people/<key>">@Full Name</a> (people.js prints it): the app stores it
  // as [@Full Name](/people/<key>) and tells them. A typed @Name notifies nobody, and the stage line cannot hold a mention.
  const typed = (job.noteHtml || '').replace(/<a\s[^>]*href="\/people\/[A-Za-z0-9]+"[^>]*>\s*@[^<]+<\/a>/g, ' ').replace(/<[^>]+>/g, ' ');
  if (/(^|[\s(\[])@[A-Z][a-z]+/.test(typed)) out.push('mention: a typed @Name notifies nobody; write it as <a href="/people/<key>">@Full Name</a> (node people.js "<Full Name>")');
  if (/(^|\s)@[A-Z][a-z]+/.test(job.stage?.text || '')) out.push('stage: the Resolve/Close line cannot mention anyone; put the mention in the note');
  if (job.kind && !['Internal note', 'Comment'].includes(job.kind)) out.push('kind: only "Internal note" or "Comment" (the Email and Text tabs are broken)');
  if ((job.files || []).some(f => /[\\/]attachments[\\/]/.test(f))) out.push('files: lists a ticket attachment (already on the ticket; files cannot be removed)');
  // A posting job (it has an href) with a note needs a marker: post.js uses it to skip a note already posted and to
  // check the note landed exactly once. Without one it would post, then fail its check, and a rerun would post again.
  if (job.href && job.noteHtml && !job.marker) out.push('marker: missing (a sentence copied exactly from the note, unique to this ticket)');
  if (job.noteHtml && job.marker && !noteText(job.noteHtml).includes(job.marker)) out.push('marker: not found in the note text');
  // post.js checks the marker against the STORED note, where a link is saved as [text](url) and code as `text`: a
  // marker that runs through a link or code is found on the page but never in the stored note, so the post "fails"
  // its check after posting and a rerun would post it twice. Pick a sentence with no link or code in it.
  else if (job.noteHtml && job.marker && !noteText(job.noteHtml.replace(/<(a|code)\b[^>]*>[\s\S]*?<\/\1>/gi, '\u0000')).includes(job.marker))
    out.push('marker: runs through a link or code, which the app stores differently; pick a sentence with neither');
  if (['resolve', 'close'].includes(job.stage?.action) && !(job.stage.text || '').trim()) out.push('stage: Resolve/Close needs its one-line "text"');
  if (job.kind === 'Comment' && job.noteHtml) for (const why of lintComment(job.noteHtml, ['resolve', 'close'].includes(job.stage?.action))) out.push('comment: ' + why);
  return out;
}
module.exports = { lint, lintJob, namesPoster };
if (require.main === module) {
  let bad = [];
  for (const a of process.argv.slice(2)) {
    const text = fs.existsSync(a) ? fs.readFileSync(a, 'utf8') : a;
    if (a.endsWith('.json')) {
      const j = JSON.parse(text);
      // A job file is checked with the note it will post, exactly as post.js will see it (note.html in the same folder).
      const withNote = job => {
        const np = path.join(path.dirname(a), 'note.html');
        return job.noteHtml || !fs.existsSync(np) ? job : { ...job, noteHtml: fs.readFileSync(np, 'utf8').trim() };
      };
      bad.push(...(Array.isArray(j) ? j.flatMap(lintJob) : lintJob(withNote(j))).map(x => a + ' ' + x));
    }
    else bad.push(...(a.endsWith('.html') ? lintJob({ noteHtml: text }) : lint(text)).map(x => a + ': ' + x));
  }
  console.log(bad.length ? bad.join('\n') : 'OK'); process.exit(bad.length ? 1 : 0);
}
