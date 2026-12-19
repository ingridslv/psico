import { categories, categoryName } from './categories.js';
import { api, element } from './client.js';
import { select, link, icon, publicationDate, cover, articleCard, categoryUrl, initLayout } from './blog-ui.js';

async function readArticle(page) {
  const previous = document.referrer && new URL(document.referrer);
  if (previous && previous.origin === location.origin && /^\/artigos\/?$/.test(previous.pathname)) {
    select('#back-to-articles').href = '/artigos' + previous.search;
  }
  try {
    const id = decodeURIComponent(location.pathname.split('/').filter(Boolean).at(-1));
    const { post } = await api('post', undefined, id);
    document.title = post.title + ' | Vida Intencional';
    const body = element('div', 'content');
    for (const paragraph of post.content.split(/\r?\n[ \t]*\r?\n/)) {
      body.append(element('p', '', paragraph));
    }
    page.replaceChildren(
      link(categoryName(post.category), categoryUrl(post.category), 'pill'),
      element('h1', '', post.title),
      element('p', 'meta', publicationDate(post)),
      element('p', '', post.excerpt),
      cover(post),
      body,
      link('Ver todos os artigos', '/artigos', 'button outline')
    );
  } catch (error) {
    page.replaceChildren(element('h1', '', error.status === 404 ? 'Artigo não encontrado' : 'Artigo indisponível'));
  }
}

function renderCategories() {
  for (const category of categories) {
    const href = categoryUrl(category.id);
    const card = link('', href, 'category-card');
    const icons = element('span', 'card-icons');
    icons.append(icon(category.icon), icon('arrow'));
    card.append(icons, element('strong', '', category.title), element('span', '', category.text),
      element('span', 'pill', 'Ver artigos'));
    select('#category-list').append(card);
  }
  const topics = [
    ['bem-estar', 'Equilíbrio & Bem-estar', 'Saúde, mente, hábitos e qualidade de vida.', 'equilibrio'],
    ['carreira', 'Carreira & Propósito', 'Desenvolvimento profissional, planejamento e realização.', 'mesa'],
    ['produtividade', 'Produtividade Consciente', 'Organização, foco e gestão do tempo com leveza.', 'diario'],
    ['estilo-de-vida', 'Vida em Movimento', 'Viagens, experiências e inspirações para uma vida mais rica.', 'trilha']
  ];
  for (const [category, title, description, photo] of topics) {
    const topic = link('', categoryUrl(category), 'topic');
    const image = element('img');
    image.alt = '';
    image.loading = 'lazy';
    image.src = '/img/' + photo + '.webp';
    const copy = element('span');
    copy.append(element('strong', '', title), document.createTextNode(description));
    topic.append(image, copy, icon('arrow'));
    select('#topics').append(topic);
  }
  select('#category-count').textContent = categories.length;
  select('#topic-count').textContent = topics.length;
}

async function initFeatured() {
  const list = select('#article-list');
  try {
    const { posts } = await api('posts');
    select('#post-count').textContent = posts.length;
    const featured = posts.filter(post => post.featured).slice(0, 3);
    list.replaceChildren(...featured.map(articleCard));
    if (!featured.length) list.append(element('p', 'empty-state', 'Ainda não há artigos em destaque.'));
  } catch {
    list.replaceChildren(element('p', 'empty-state', 'Não foi possível carregar os artigos. Tente recarregar a página.'));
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

const articlePage = select('#article-page');
if (articlePage) {
  await readArticle(articlePage);
} else {
  initLayout();
  renderCategories();
  window.addEventListener('hashchange', updateMenu);
  updateMenu();
  await initFeatured();
}
