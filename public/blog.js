import { categories, categoryName, initialCategories } from './categories.js';
import { api, element } from './client.js';
import { renderContent } from './rich-content.js';
import { enableViewer } from './viewer.js';
import { select, link, icon, publicationDate, cover, articleCard, categoryUrl, initLayout } from './blog-ui.js';

async function otherPosts(id) {
  const list = select('#other-list');
  try {
    const { posts } = await api('posts');
    for (const post of posts.filter(item => item.id !== id).slice(0, 4)) {
      const item = link('', '/artigos/' + encodeURIComponent(post.id));
      const text = element('span');
      text.append(element('small', '', categoryName(post.category)), post.title);
      item.append(cover(post), text);
      list.append(item);
    }
    if (!list.childElementCount) select('.other-posts').hidden = true;
  } catch {
    list.textContent = 'Não foi possível carregar as sugestões.';
  }
}

async function readArticle(page) {
  const filters = select('.post-filters');
  const narrow = matchMedia('(max-width: 1050px)');
  filters.open = !narrow.matches;
  narrow.addEventListener('change', () => { filters.open = !narrow.matches; });
  const form = filters.querySelector('form');
  for (const { title, id } of categories) form.elements.categoria.add(new Option(title, id));
  const previous = document.referrer && new URL(document.referrer);
  if (previous && previous.origin === location.origin && /^\/artigos\/?$/.test(previous.pathname)) {
    select('#back-to-articles').href = '/artigos' + previous.search;
    for (const field of form.querySelectorAll('[name]')) {
      field.value = previous.searchParams.get(field.name) || '';
      if (field.selectedIndex === -1) field.selectedIndex = 0;
    }
  }
  try {
    const id = decodeURIComponent(location.pathname.split('/').filter(Boolean).at(-1));
    otherPosts(id);
    const { post } = await api('post', undefined, id);
    document.title = post.title + ' | Vida Intencional';
    const body = element('div', 'content');
    renderContent(body, post);
    page.replaceChildren(
      link(categoryName(post.category), categoryUrl(post.category), 'pill'),
      element('h1', '', post.title),
      element('p', 'meta', publicationDate(post)),
      element('p', '', post.excerpt),
      cover(post),
      body,
      link('Ver todos os posts', '/artigos', 'button outline')
    );
    enableViewer(page);
  } catch (error) {
    page.replaceChildren(element('h1', '', error.status === 404 ? 'Post não encontrado' : 'Post indisponível'));
  }
}

function renderTopics() {
  for (const item of select('.hero-topics').querySelectorAll('a')) {
    const id = new URL(item.href).searchParams.get('categoria');
    const category = categories.find(c => c.id === id);
    if (!category) item.remove();
    else item.lastChild.textContent = category.title;
  }
  const topics = [
    ['bem-estar', 'Equilíbrio & Bem-estar', 'Saúde, mente, hábitos e qualidade de vida.', 'equilibrio'],
    ['carreira', 'Carreira & Propósito', 'Desenvolvimento profissional, planejamento e realização.', 'mesa'],
    ['produtividade', 'Produtividade Consciente', 'Organização, foco e gestão do tempo com leveza.', 'diario'],
    ['estilo-de-vida', 'Vida em Movimento', 'Viagens, experiências e inspirações para uma vida mais rica.', 'trilha']
  ];
  const featured = categories.filter(item => topics.some(([id]) => id === item.id));
  const selected = featured.length ? featured : categories.slice(0, 4);
  for (const category of selected) {
    const original = initialCategories.find(item => item.id === category.id);
    const [, title, description, photo] = topics.find(([id]) => id === category.id) ?? [];
    const topic = link('', categoryUrl(category.id), 'topic');
    const image = element('img');
    image.alt = '';
    image.src = '/img/' + (photo || 'diario') + '.webp';
    const copy = element('span');
    const label = title && category.title === original?.title ? title : category.title;
    const summary = description && category.description === original?.text ? description : category.description;
    copy.append(element('strong', '', label), document.createTextNode(summary || 'Ver posts'));
    topic.append(image, copy, icon('arrow'));
    select('#topics').append(topic);
  }
}

async function initFeatured() {
  const list = select('#article-list');
  try {
    const { posts } = await api('posts');
    const featured = posts.filter(post => post.featured).slice(0, 3);
    list.replaceChildren(...featured.map(articleCard));
    if (!featured.length) list.append(element('p', 'empty-state', 'Ainda não há posts em destaque.'));
  } catch {
    list.replaceChildren(element('p', 'empty-state', 'Não foi possível carregar os posts. Tente recarregar a página.'));
  }
}

function updateMenu() {
  const hash = location.hash || '#inicio';
  if (hash.startsWith('#artigos/')) {
    const id = hash.slice('#artigos/'.length);
    location.replace(categories.some(c => c.id === id) ? categoryUrl(id) : '/artigos');
    return;
  }
  for (const item of document.querySelectorAll('#nav a')) {
    if (item.hash === hash) item.setAttribute('aria-current', 'location');
    else item.removeAttribute('aria-current');
  }
}

await initLayout();
const articlePage = select('#article-page');
if (articlePage) {
  await readArticle(articlePage);
} else {
  renderTopics();
  window.addEventListener('hashchange', updateMenu);
  updateMenu();
  await initFeatured();
}
