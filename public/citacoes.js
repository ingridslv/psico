import { api, element } from './client.js';
import { defaults } from './about-defaults.js';

const { content } = await api('about').catch(() => ({ content: null }));
const page = content ?? defaults;
document.querySelector('#intro').textContent = page.intro;
for (const paragraph of page.bio.split(/\n\s*\n/)) {
  document.querySelector('#biography').append(element('p', '', paragraph));
}
document.querySelector('#curriculo').hidden = !page.experience.length;
document.querySelector('a[href="#curriculo"]').hidden = !page.experience.length;
for (const { title, description } of page.experience) {
  const row = element('div');
  row.append(element('h3', '', title), element('p', '', description));
  document.querySelector('.experience').append(row);
}

const carousel = document.querySelector('#citacoes');
carousel.hidden = !page.quotes.length;
carousel.querySelector('.quote-controls').hidden = page.quotes.length < 2;
for (const { text, author } of page.quotes) {
  const figure = element('figure');
  figure.append(element('blockquote', '', '“' + text + '”'), element('figcaption', '', author));
  figure.setAttribute('aria-hidden', 'true');
  carousel.querySelector('.quote-list').append(figure);
}
const quotes = carousel.querySelectorAll('figure');
const [previous, next] = carousel.querySelectorAll('button');
let current = 0;

function move(direction) {
  if (!quotes.length) return;
  quotes[current].setAttribute('aria-hidden', 'true');
  current = (current + direction + quotes.length) % quotes.length;
  quotes[current].removeAttribute('aria-hidden');
  carousel.querySelector('span').textContent = (current + 1) + ' / ' + quotes.length;
}

move(0);
previous.onclick = () => move(-1);
next.onclick = () => move(1);
carousel.addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft') move(-1);
  if (event.key === 'ArrowRight') move(1);
});

let start;
carousel.addEventListener('touchstart', event => { start = event.touches[0]; });
carousel.addEventListener('touchend', event => {
  if (!start) return;
  const end = event.changedTouches[0];
  const dx = end.clientX - start.clientX;
  if (Math.abs(dx) > Math.max(50, Math.abs(end.clientY - start.clientY))) move(dx < 0 ? 1 : -1);
  start = null;
});
