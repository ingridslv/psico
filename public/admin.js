import { setCategories, categoryName } from './categories.js';
import { categoryManager } from './admin-categories.js';
import { api, element, dateLabel } from './client.js';
import { cover } from './blog-ui.js';
import { setupCover } from './admin-cover.js';
import { setupEditor } from './editor.js';
import { loadAbout } from './admin-about.js';

const login = document.querySelector('#login');
const dashboard = document.querySelector('#dashboard');
const editor = document.querySelector('#editor');
const picker = setupCover(editor);
const writing = setupEditor(editor);
const deleteButton = document.querySelector('#delete-post');
const status = document.querySelector('#admin-status');
let editing;
let dirty = false;
const sidebar = document.querySelector('#sidebar');
const toggle = document.querySelector('#side-toggle');
const views = sidebar.querySelectorAll('[data-view]');

function showView(id) {
  if (id === 'about-editor') loadAbout();
  for (const button of views) {
    const active = button.dataset.view === id;
    document.getElementById(button.dataset.view).hidden = !active;
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  toggle.setAttribute('aria-expanded', 'false');
  const target = id === 'editor' ? editor.elements.title : document.querySelector('#' + id + ' h2');
  if (id !== 'editor') target.tabIndex = -1;
  target.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

toggle.onclick = () => toggle.setAttribute('aria-expanded', toggle.getAttribute('aria-expanded') !== 'true');
for (const button of views) {
  button.onclick = () => {
    status.textContent = '';
    showView(button.dataset.view);
  };
}
editor.addEventListener('input', () => { dirty = true; });
function openEditor(post) {
  if (editing !== post?.id) {
    if (dirty && !confirm('Descartar as alterações ainda não salvas?')) return;
    edit(post);
  }
  status.textContent = '';
  showView('editor');
}

const renderCategories = categoryManager(refresh, editor);

function edit(post) {
  editor.reset();
  dirty = false;
  sidebar.querySelector('[data-view="editor"] span').textContent = post ? 'Editar post' : 'Publicar post';
  editing = post?.id;
  document.querySelector('#editor-title').textContent = post ? 'Editar post' : 'Novo post';
  deleteButton.hidden = !post;
  if (post) {
    for (const field of ['title','category','excerpt','status']) editor.elements[field].value = post[field];
    editor.elements.featured.checked = post.featured;
  }
  picker.reset(post?.image);
  writing.reset(post);
}

async function refresh() {
  try {
    const { posts, subscribers, categories } = await api('admin');
    setCategories(categories);
    renderCategories(posts);
    login.hidden = true;
    dashboard.hidden = sidebar.hidden = false;
    const published = posts.filter(post => post.status === 'published').length;
    document.querySelector('#metrics').textContent = `${published} publicados · ${posts.length - published} rascunhos · ${subscribers.length} inscritos`;
    const list = document.querySelector('#post-list');
    list.replaceChildren();
    if (!posts.length) list.append(element('p', '', 'Nenhum post cadastrado.'));
    for (const post of posts) {
      const row = element('div', 'post-row');
      const info = element('div');
      const publication = post.status === 'published' ? 'Publicado' : 'Rascunho';
      info.append(element('strong', '', post.title), element('small', '', categoryName(post.category) + ' · ' + publication));
      const button = element('button', 'button outline', 'Editar');
      button.addEventListener('click', () => openEditor(post));
      const thumbnail = cover(post);
      thumbnail.loading = 'lazy';
      row.append(thumbnail, info, button);
      list.append(row);
    }
    const emails = document.querySelector('#subscribers');
    emails.replaceChildren(...subscribers.map(item => element('li', '', item.email + ' · ' + dateLabel(item.created_at))));
    if (!subscribers.length) emails.append(element('li', '', 'Nenhum e-mail cadastrado.'));
  } catch (error) {
    dashboard.hidden = sidebar.hidden = true;
    login.hidden = error.status !== 401;
    if (error.status !== 401) status.textContent = error.message;
  }
}

login.addEventListener('submit', async event => {
  event.preventDefault();
  const button = login.querySelector('button');
  button.disabled = true;
  try {
    await api('login', { password: login.elements.password.value });
    login.reset();
    status.textContent = '';
    await refresh();
    if (!dashboard.hidden) showView('posts');
  } catch (error) {
    status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

document.querySelector('#logout').addEventListener('click', async () => {
  try {
    await api('logout', {});
    edit();
    status.textContent = '';
    await refresh();
  } catch (error) {
    status.textContent = error.message;
  }
});

document.querySelector('#new-post').addEventListener('click', () => openEditor());

editor.addEventListener('submit', async event => {
  event.preventDefault();
  const rich = writing.value();
  if (!rich) return;
  const button = editor.querySelector('[type=submit]');
  const data = Object.fromEntries(new FormData(editor));
  button.disabled = deleteButton.disabled = true;
  try {
    const post = { ...data, id: editing, featured: editor.elements.featured.checked };
    await api('save', { ...post, rich, ...picker.value() });
    status.textContent = data.status === 'published' ? 'Post publicado.' : 'Rascunho salvo.';
    edit();
    await refresh();
    if (!dashboard.hidden) showView('posts');
  } catch (error) {
    status.textContent = error.message;
    if (error.status === 401) await refresh();
  } finally {
    button.disabled = deleteButton.disabled = false;
  }
});

deleteButton.addEventListener('click', async () => {
  if (!editing || !confirm('Excluir este post permanentemente?')) return;
  deleteButton.disabled = true;
  try {
    await api('delete', { id: editing });
    status.textContent = 'Post excluído.';
    edit();
    await refresh();
    if (!dashboard.hidden) showView('posts');
  } catch (error) {
    status.textContent = error.message;
    if (error.status === 401) await refresh();
  } finally {
    deleteButton.disabled = false;
  }
});

await refresh();
