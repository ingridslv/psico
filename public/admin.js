import { categories, categoryName } from './categories.js';
import { api, element, dateLabel } from './client.js';

const login = document.querySelector('#login');
const dashboard = document.querySelector('#dashboard');
const editor = document.querySelector('#editor');
const deleteButton = document.querySelector('#delete-post');
const status = document.querySelector('#admin-status');
let editing;

for (const {id, title} of categories) editor.elements.category.add(new Option(title, id));

function edit(post) {
  editor.reset();
  editing = post?.id;
  document.querySelector('#editor-title').textContent = post ? 'Editar artigo' : 'Novo artigo';
  deleteButton.hidden = !post;
  if (post) {
    for (const field of ['title','category','excerpt','image','content','status']) editor.elements[field].value = post[field];
    editor.elements.featured.checked = post.featured;
  }
}

async function refresh() {
  try {
    const { posts, subscribers } = await api('admin');
    login.hidden = true;
    dashboard.hidden = false;
    const published = posts.filter(post => post.status === 'published').length;
    document.querySelector('#metrics').textContent = `${published} publicados · ${posts.length - published} rascunhos · ${subscribers.length} inscritos`;
    const list = document.querySelector('#post-list');
    list.replaceChildren();
    if (!posts.length) list.append(element('p', '', 'Nenhum artigo cadastrado.'));
    for (const post of posts) {
      const row = element('div', 'post-row');
      const info = element('div');
      const publication = post.status === 'published' ? 'Publicado' : 'Rascunho';
      info.append(element('strong', '', post.title), element('small', '', categoryName(post.category) + ' · ' + publication));
      const button = element('button', 'button outline', 'Editar');
      button.addEventListener('click', () => {
        edit(post);
        editor.elements.title.focus();
      });
      row.append(info, button);
      list.append(row);
    }
    const emails = document.querySelector('#subscribers');
    emails.replaceChildren(...subscribers.map(item => element('li', '', item.email + ' · ' + dateLabel(item.created_at))));
    if (!subscribers.length) emails.append(element('li', '', 'Nenhum e-mail cadastrado.'));
  } catch (error) {
    dashboard.hidden = true;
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

document.querySelector('#new-post').addEventListener('click', () => {
  edit();
  editor.elements.title.focus();
});

editor.addEventListener('submit', async event => {
  event.preventDefault();
  const button = editor.querySelector('[type=submit]');
  const data = Object.fromEntries(new FormData(editor));
  button.disabled = deleteButton.disabled = true;
  try {
    await api('save', { ...data, id: editing, featured: editor.elements.featured.checked });
    status.textContent = 'Artigo salvo.';
    edit();
    await refresh();
  } catch (error) {
    status.textContent = error.message;
    if (error.status === 401) await refresh();
  } finally {
    button.disabled = deleteButton.disabled = false;
  }
});

deleteButton.addEventListener('click', async () => {
  if (!editing || !confirm('Excluir este artigo permanentemente?')) return;
  deleteButton.disabled = true;
  try {
    await api('delete', { id: editing });
    status.textContent = 'Artigo excluído.';
    edit();
    await refresh();
  } catch (error) {
    status.textContent = error.message;
    if (error.status === 401) await refresh();
  } finally {
    deleteButton.disabled = false;
  }
});

await refresh();
