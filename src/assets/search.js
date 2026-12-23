// Filters the topics as the visitor types. Every word typed must match.
const topics = JSON.parse(document.getElementById('topics').textContent);
const input = document.getElementById('q');
const heading = document.getElementById('results-heading');
const list = document.getElementById('results');
const noResults = document.getElementById('no-results');

function result({ title, text, link }) {
  const a = document.createElement('a');
  a.className = 'result';
  a.href = link;
  for (const words of [title, text]) {
    const span = document.createElement('span');
    span.textContent = words;
    a.append(span);
  }
  return a;
}

function update() {
  const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
  const found = words.length
    ? topics.filter((t) => words.every((w) => t.words.includes(w)))
    : topics.slice(0, 6);
  heading.textContent = !words.length ? 'People often look for'
    : found.length === 1 ? '1 result'
    : found.length ? `${found.length} results`
    : 'Nothing here for that yet';
  list.replaceChildren(...found.map(result));
  noResults.hidden = !words.length || found.length > 0;
}

input.addEventListener('input', update);
update();
