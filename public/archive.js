import { categories } from './categories.js';
import { api, element } from './client.js';
import { select, initLayout, articleCard } from './blog-ui.js';

await initLayout();

const search = select('#search');
const order = select('#order');
const duration = select('#duration');
const list = select('#article-list');
const count = select('#results');
const clear = select('#clear');
const empty = select('#no-results');
const filterBar = select('#categories');
const params = new URLSearchParams(location.search);
search.value = (params.get('q') || '').slice(0, search.maxLength);
order.value = params.get('ordem') || '';
duration.value = params.get('tempo') || '';
if (order.selectedIndex < 0) order.selectedIndex = 0;
if (duration.selectedIndex < 0) duration.selectedIndex = 0;
let category = categories.find(item => item.id === params.get('categoria'))?.id || '';

for (const { id, title } of [{ id:'', title:'Todas' }, ...categories]) {
  const button = element('button', '', title);
  button.type = 'button';
  button.dataset.id = id;
  button.addEventListener('click', () => {
    category = id;
    update();
  });
  filterBar.append(button);
}

const durations = {
  curta: minutes => minutes <= 5,
  media: minutes => minutes > 5 && minutes <= 10,
  longa: minutes => minutes > 10
};
const sorts = {
  antigos: (a, b) => Date.parse(a.published_at) - Date.parse(b.published_at),
  az: (a, b) => a.title.localeCompare(b.title, 'pt-BR'),
  curtos: (a, b) => a.minutes - b.minutes
};

let posts = [];
let previousSearch;
let controller;
let timer;

function reset() {
  category = search.value = duration.value = order.value = '';
  update();
  search.focus({ preventScroll:true });
}

function message(title, description, action, callback) {
  empty.querySelector('h3').textContent = title;
  empty.querySelector('p').textContent = description;
  const button = empty.querySelector('button');
  button.hidden = !action;
  button.textContent = action || '';
  button.onclick = callback || null;
  empty.hidden = false;
}

function showResults() {
  const visible = posts.filter(post =>
    (!category || category === post.category) &&
    (!duration.value || durations[duration.value](post.minutes))
  );
  if (order.value) visible.sort(sorts[order.value]);
  count.textContent = visible.length === 1 ? '1 post' : visible.length + ' posts';
  list.replaceChildren(...visible.map(articleCard));
  empty.hidden = true;
  if (!visible.length) {
    if (!posts.length && !previousSearch) {
      message('Ainda não há posts publicados', 'Volte em breve para conferir as primeiras leituras.');
    } else {
      message('Nenhum post encontrado', 'Experimente outra palavra ou remova os filtros selecionados.', 'Ver todos os posts', reset);
    }
  }
}

async function update(delay = 0) {
  clearTimeout(timer);
  controller?.abort();
  list.removeAttribute('aria-busy');
  const term = search.value.trim();
  const next = new URLSearchParams();
  if (term) next.set('q', term);
  if (category) next.set('categoria', category);
  if (duration.value) next.set('tempo', duration.value);
  if (order.value) next.set('ordem', order.value);
  clear.hidden = !next.size;
  const description = select('#category-description');
  description.textContent = categories.find(item => item.id === category)?.description || '';
  description.hidden = !description.textContent;
  history.replaceState(null, '', location.pathname + (next.size ? '?' + next : '') + location.hash);
  for (const button of filterBar.children) {
    button.setAttribute('aria-pressed', String(button.dataset.id === category));
  }

  if (term === previousSearch) {
    showResults();
    return;
  }
  if (delay) {
    timer = setTimeout(() => update(), delay);
    return;
  }
  controller = new AbortController();
  const { signal } = controller;
  count.textContent = 'Buscando posts…';
  empty.hidden = true;
  list.setAttribute('aria-busy', 'true');
  try {
    const response = await api('posts', undefined, undefined, { search:term, signal });
    if (signal.aborted) return;
    posts = response.posts;
    previousSearch = term;
    showResults();
  } catch {
    if (signal.aborted) return;
    list.replaceChildren();
    count.textContent = 'Posts indisponíveis';
    message('Não foi possível carregar os posts', 'Confira sua conexão e tente novamente.', 'Tentar novamente', () => update());
  } finally {
    if (!signal.aborted) list.removeAttribute('aria-busy');
  }
}

select('#search-form').addEventListener('submit', event => {
  event.preventDefault();
  update();
});
search.addEventListener('input', () => update(220));
duration.addEventListener('change', () => update());
order.addEventListener('change', () => update());
clear.addEventListener('click', reset);
update();
