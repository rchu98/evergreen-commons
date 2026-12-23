// A code only builds the address of a home's own page. It is not a login:
// Google asks the visitor to sign in, and only invited people get through.
const CODES = ['1', '2', '3', '4', '5']; // one per home: add to this list for a new home
const form = document.getElementById('code-form');
const input = document.getElementById('code');
const openButton = document.getElementById('code-open');
const hint = document.getElementById('code-hint');

function update() {
  const code = input.value.trim();
  const ready = CODES.includes(code);
  if (ready) openButton.href = form.dataset.site + code;
  openButton.hidden = !ready;
  hint.hidden = ready;
  return ready;
}

input.addEventListener('input', update);
form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (update()) openButton.click();
});
update(); // the browser may have kept a code from an earlier visit
