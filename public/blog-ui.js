import { categories, categoryName, setCategories } from './categories.js';
import { api, element, dateLabel } from './client.js';

const select = selector => document.querySelector(selector);

function icon(name) {
  const graphic = element('span');
  graphic.innerHTML = '<svg class="icon" aria-hidden="true"><use href="/img/icons.svg#' + name + '"/></svg>';
  return graphic.firstElementChild;
}

function link(label, href, style) {
  const anchor = element('a', style, label);
  anchor.href = href;
  return anchor;
}

// As instalações anteriores guardam os caminhos das capas de exemplo no banco.
const originalCovers = new Map([
  ['rotina-de-bem-estar:/img/walk.jpg', '/img/pausa.webp'],
  ['produtividade-com-proposito:/img/desk.jpg', '/img/mesa.webp'],
  ['pequenas-mudancas:/img/mountains.jpg', '/img/trilha.webp']
]);

// As datas de exemplo antigas foram gravadas à meia-noite UTC, sem hora editorial.
function publicationDate(post) {
  const legacy = originalCovers.has(post.id + ':' + post.image);
  const date = legacy ? post.published_at.replace('T00:00:00.000Z', 'T12:00:00.000Z') : post.published_at;
  return dateLabel(date);
}

function cover(post) {
  const image = element('img');
  image.src = originalCovers.get(post.id + ':' + post.image) ?? post.image;
  image.alt = '';
  image.addEventListener('error', () => { image.src = '/img/vale.webp'; }, { once:true });
  return image;
}

function articleCard(post) {
  const card = element('article', 'article');
  const image = cover(post);
  image.loading = 'lazy';
  const body = element('div', 'article-body');
  const read = link('Ler post', '/artigos/' + encodeURIComponent(post.id), 'read');
  read.setAttribute('aria-label', 'Ler post: ' + post.title);
  read.append(icon('arrow'));
  const meta = element('p', 'meta');
  const published = element('time', '', publicationDate(post));
  published.dateTime = post.published_at;
  published.prepend(icon('calendar'));
  const duration = element('span', '', 'Leitura: ' + post.minutes + ' min');
  duration.prepend(icon('clock'));
  meta.append(published, duration);
  body.append(element('span', 'pill', categoryName(post.category)), element('h3', '', post.title),
    element('p', '', post.excerpt), meta, read);
  card.append(image, body);
  return card;
}

function initMenu() {
  const toggle = select('#menu-toggle');
  const isOpen = () => toggle.getAttribute('aria-expanded') === 'true';
  function close() { toggle.setAttribute('aria-expanded', 'false'); }
  toggle.addEventListener('click', () => toggle.setAttribute('aria-expanded', String(!isOpen())));
  document.addEventListener('click', event => { if (!toggle.contains(event.target)) close(); });
  document.addEventListener('focusin', event => { if (!event.target.closest('.header-inner')) close(); });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && isOpen()) {
      close();
      toggle.focus();
    }
  });
}

function initNewsletter() {
  const modal = select('#signup');
  const form = select('#subscribe');
  const status = select('#subscribe-status');
  const button = form.querySelector('button');
  for (const trigger of document.querySelectorAll('[data-subscribe]')) {
    trigger.addEventListener('click', () => {
      if (!button.disabled) status.textContent = '';
      modal.showModal();
      form.elements.email.focus();
    });
  }
  modal.addEventListener('click', event => {
    if (event.target !== modal) return;
    const rect = modal.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) modal.close();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    button.disabled = true;
    status.textContent = 'Cadastrando…';
    try {
      await api('subscribe', { email:form.elements.email.value });
      status.textContent = 'E-mail cadastrado. Obrigada por acompanhar o blog!';
      form.reset();
    } catch (error) {
      status.textContent = error.status ? error.message : 'Não foi possível cadastrar seu e-mail. Tente novamente.';
    } finally {
      button.disabled = false;
    }
  });
}

async function initLayout() {
  select('#year').textContent = new Date().getFullYear();
  initMenu();
  initNewsletter();
  const result = await api('categories').catch(() => null);
  if (result) setCategories(result.categories);
  for (const category of categories) {
    select('#footer-categories').append(link(category.title, categoryUrl(category.id)));
  }
}

function categoryUrl(id) {
  return '/artigos?categoria=' + encodeURIComponent(id);
}

export { select, icon, link, publicationDate, cover, articleCard, categoryUrl, initLayout };
