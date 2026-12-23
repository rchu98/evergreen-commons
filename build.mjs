//   node build.mjs          builds ./preview: unanswered blanks show as [BRACKETS],
//                           and codes 1 to 5 open the private home pages on this computer
//   node build.mjs --test   builds ./docs, the public test site on GitHub Pages. Refuses if any
//                           real detail has been typed into private-homes
//   node build.mjs --live   builds ./site, the only folder to publish. Refuses until every
//                           blank and link is filled in, and never includes private-homes
import { readFileSync, writeFileSync, readdirSync, existsSync, mkdirSync, rmSync, cpSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const src = join(root, 'src');
const live = process.argv.includes('--live');
const test = !live && process.argv.includes('--test');
const folder = live ? 'site' : test ? 'docs' : 'preview';
const out = join(root, folder);
const base = test ? '/evergreen-commons' : ''; // GitHub Pages serves the site under the repository's name
const NO_INDEX = '<meta name="robots" content="noindex">';
// The test site keeps every file in one folder, so it can be uploaded by hand in one go: /apply/ becomes apply.html
const fileFor = (path) => (test ? `${path.split('/').filter(Boolean).pop() ?? 'index'}.html` : join(path, 'index.html'));
const place = (html) => (test ? html.replace(/((?:href|src|data-site)="|"link":")\/([^"]*)/g,
  (_, start, path) => `${start}${base}/${path.replace(/^(assets|forms|private-preview)\//, '').replace(/\/$/, '')}`) : html);
function save(path, html) {
  const file = join(out, fileFor(path));
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, html);
}
const read = (...p) => readFileSync(join(src, ...p), 'utf8');
const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const missing = new Set();

const settings = JSON.parse(read('settings.json'));
const ALLOWED = {
  acceptReusableScreeningReports: ['yes', 'no'],
  californiaApplications: ['order', 'refund'],
};
function setting(name) {
  const key = Object.keys(settings).find((k) => k.split(' ')[0] === name);
  if (!key) throw new Error(`settings.json has no "${name}"`);
  const value = String(settings[key]).trim();
  if (!value) missing.add(`${name} (src/settings.json)`);
  else if (ALLOWED[name] && !ALLOWED[name].includes(value.toLowerCase())) {
    throw new Error(`settings.json: "${key}" must be ${ALLOWED[name].join(' or ')}, not "${value}"`);
  }
  return value;
}
// Text for the page, or the design's own placeholder while there is no answer yet
const text = (name, placeholder) => () => escape(setting(name) || placeholder);
const link = (name) => () => {
  const value = setting(name);
  if (value && !/^(https:\/\/|\/)/.test(value)) throw new Error(`settings.json: "${name}" must start with https:// or /`);
  return escape(value || '#');
};
const pdf = (file) => () => {
  if (existsSync(join(src, 'forms', file))) return `/forms/${file}`;
  missing.add(`src/forms/${file}`);
  return '#';
};
const withoutStop = (fn) => () => fn().replace(/\.$/, '');

const fill = {
  phone: text('phone', '[YOUR PHONE]'),
  phoneLink: () => {
    const digits = setting('phone').replace(/\D/g, '');
    return digits ? `tel:${digits.length === 10 ? '1' : ''}${digits}` : '#';
  },
  email: text('email', '[YOUR EMAIL]'),
  mailingAddress: text('mailingAddress', '[MAILING ADDRESS]'),
  washingtonBackupPhone: text('washingtonBackupPhone', '[WA BACKUP PHONE]'),
  californiaBackupPhone: text('californiaBackupPhone', '[CA BACKUP PHONE]'),
  incomeStandard: text('incomeStandard', '[YOUR INCOME STANDARD]'),
  rentalHistoryStandard: text('rentalHistoryStandard', '[YOUR STANDARD]'),
  creditStandard: text('creditStandard', '[YOUR STANDARD]'),
  backgroundCheck: text('backgroundCheck', '[WHAT YOU CHECK, IF ANYTHING]'),
  peoplePerHome: text('peoplePerHome', '[LIMIT FOR EACH HOME]'),
  applicationFeePerAdult: () => {
    const fee = setting('applicationFee');
    return /^none$/i.test(fee) ? 'None' : `${escape(fee || '[AMOUNT OR NONE]')}, per adult`;
  },
  securityDeposit: text('securityDeposit', '[AMOUNT]'),
  petCost: text('petCost', '[AMOUNT OR NONE]'),
  petPolicy: withoutStop(text('petPolicy', '[YOUR PET POLICY]')),
  leaseLength: withoutStop(text('leaseLength', '[LEASE LENGTH]')),
  daysToReply: text('daysToReply', '[NUMBER]'),
  daysToReturnMoveInChecklist: text('daysToReturnMoveInChecklist', '[NUMBER]'),
  doOrDoNot: () => ({ yes: 'do', no: 'do not' })[setting('acceptReusableScreeningReports').toLowerCase()] ?? '[DO / DO NOT]',
  californiaChoice: () => ({
    order: 'We consider completed applications in the order we receive them.',
    refund: "We refund the fee to everyone we don't choose.",
  })[setting('californiaApplications').toLowerCase()]
    ?? "[CHOOSE ONE: We consider completed applications in the order we receive them / We refund the fee to everyone we don't choose.]",
  pageLastChecked: text('pageLastChecked', '[DATE]'),
  repairFormLink: link('repairFormLink'),
  moveInChecklistLink: link('moveInChecklistLink'),
  moveOutChecklistLink: link('moveOutChecklistLink'),
  payRent: () => {
    const url = link('payRentLink')();
    return url === '#' ? '[INNAGO LINK]' : `<a href="${url}">${url.replace(/^https:\/\/(www\.)?|\/$/g, '')}</a>`;
  },
  // Test wording for the preview. The live build uses the design's own wording.
  testNotice: () => live ? '' : '<p class="test-notice"><strong>This is a test site.</strong> Enter a number from 1 to 5 to access a private home page.</p>',
  codePlaceholder: () => live ? 'From your move-in email' : 'Enter a number from 1 to 5',
  // Live, a code opens that home's own Restricted Google Site. In the preview it opens a page on this computer.
  homePageStart: () => {
    const prefix = text('googleSitesPrefix', '[PREFIX]')();
    return live ? `https://sites.google.com/view/${prefix}-` : '/private-preview/home-';
  },
  washingtonForm: pdf('washington-application.pdf'),
  californiaForm: pdf('california-application.pdf'),
  firstTopics: () => topics.slice(0, 6)
    .map((t) => `<a class="result" href="${t.link}"><span>${escape(t.title)}</span><span>${escape(t.text)}</span></a>`).join(''),
  topicsJson: () => JSON.stringify(topics).replace(/</g, '\\u003c'),
};
const render = (html, more = {}) => html.replace(/\{\{([\w:-]+)\}\}/g, (_, name) => {
  const value = more[name] ?? fill[name];
  if (value === undefined) throw new Error(`Unknown blank {{${name}}}`);
  return typeof value === 'function' ? value() : value;
});

const topics = JSON.parse(read('topics.json')).map(({ title, text: words, link: href, extraWords }) => {
  const answer = words.replace('{{phone}}', () => setting('phone') || '[YOUR PHONE]');
  return { title, text: answer, link: href, words: `${title} ${answer} ${extraWords}`.toLowerCase() };
});

const pages = readdirSync(join(src, 'pages')).map((file) => {
  const page = file.replace('.html', '');
  const [, head, content] = read('pages', file).match(/^<!--\n([\s\S]*?)\n-->\n([\s\S]*)$/);
  const info = Object.fromEntries(head.split('\n').map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]));
  const current = Object.fromEntries(['home', 'apply', 'tenants', 'search', 'my-home']
    .map((p) => [`current:${p}`, p === page ? ' aria-current="page"' : p === info.section ? ' aria-current="true"' : '']));
  const html = render(read('partials', 'layout.html'), {
    page,
    title: escape(info.title),
    description: escape(info.description),
    emergencyBar: info.emergencyBar ? read('partials', 'emergency-bar.html') : '',
    header: render(read('partials', 'header.html'), current).trim(),
    content: render(content).trim(),
    footer: render(read('partials', 'footer.html')).trim(),
    scripts: info.scripts ? `<script src="/assets/${info.scripts}"></script>` : '',
  });
  return { path: info.path, html };
});

if (live) {
  for (const { path, html } of pages) {
    if (/href="#"/.test(html)) missing.add(`a link that goes nowhere on ${path}`);
    if (/\[[A-Z][^\]"]*\]/.test(html.replace(/<script[\s\S]*?<\/script>/g, ''))) missing.add(`[BRACKETS] on ${path}`);
  }
  if (missing.size) {
    console.error(`Not ready to go live. Still needed:\n- ${[...missing].join('\n- ')}`);
    process.exit(1);
  }
}

if (test) stopIfHomesHaveDetails();
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
cpSync(join(src, 'assets'), test ? out : join(out, 'assets'), { recursive: true });
for (const file of readdirSync(join(src, 'forms')).filter((f) => f.endsWith('.pdf'))) {
  cpSync(join(src, 'forms', file), test ? join(out, file) : join(out, 'forms', file), { recursive: true });
}
for (const { path, html } of pages) {
  save(path, place(live ? html : html.replace('<meta name="theme-color"', `${NO_INDEX}\n$&`)));
}
if (!live) buildPrivateHomes();
console.log(`Built ${pages.length} pages into ${folder}/`);
if (missing.size) console.log(`Preview only. Still needed before going live:\n- ${[...missing].join('\n- ')}`);

// The test site is public, so its home pages must stay blank
function stopIfHomesHaveDetails() {
  const file = join(root, 'private-homes', 'homes.json');
  if (!existsSync(file)) return;
  const filled = Object.entries(JSON.parse(readFileSync(file, 'utf8')))
    .filter(([name]) => !name.startsWith('_'))
    .flatMap(([name, home]) => Object.keys(home).filter((key) => home[key].trim()).map((key) => `${name}: ${key}`));
  if (filled.length) {
    console.error(`Stopped: the test site is public, and private-homes/homes.json has real details:\n- ${filled.join('\n- ')}`);
    process.exit(1);
  }
}

// The five home pages, for the preview and the blank test site. The live site must never have them: it has no login
function buildPrivateHomes() {
  const from = join(root, 'private-homes');
  if (!existsSync(from)) return;
  const to = test ? out : join(out, 'private-preview');
  const template = readFileSync(join(from, 'home.html'), 'utf8');
  const homes = JSON.parse(readFileSync(join(from, 'homes.json'), 'utf8'));
  for (const [name, home] of Object.entries(homes)) {
    if (name.startsWith('_')) continue;
    const n = name.replace('home ', '');
    const html = template.replace(/\{\{(\w+)\|([^}]+)\}\}/g, (_, key, blank) => {
      if (!(key in home)) throw new Error(`private-homes/homes.json: "${name}" has no "${key}"`);
      return escape(home[key].trim() || (blank === '#' ? '#' : `[${blank}]`));
    });
    save(`/private-preview/home-${n}/`, place(render(html, { n })));
  }
  cpSync(join(from, 'home.css'), join(to, 'home.css'));
}
