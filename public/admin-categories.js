import { api, element } from './client.js';
import { categories } from './categories.js';

export function categoryManager(refresh, editor) {
  const panel = document.querySelector('#category-panel');
  const form = panel.querySelector('form');
  const message = panel.querySelector('[role=status]');
  const list = panel.querySelector('#category-list');
  const submit = form.querySelector('[type=submit]');
  const { title, description, destination } = form.elements;
  let current;
  let deleting;
  let busy = false;

  function open(item, remove = false, count = 0) {
    if (busy) return;
    current = item;
    deleting = remove;
    message.textContent = '';
    form.hidden = false;
    form.querySelector('h3').textContent = remove ? 'Excluir “' + item.title + '”?' : item ? 'Editar categoria' : 'Nova categoria';
    title.value = item?.title ?? '';
    description.value = item?.description ?? '';
    for (const field of [title, description]) {
      field.disabled = field.parentElement.hidden = remove;
    }
    destination.required = remove && count > 0;
    destination.disabled = destination.parentElement.hidden = !destination.required;
    destination.replaceChildren(new Option('Escolha uma categoria', ''));
    for (const other of categories) {
      if (other.id !== item?.id) destination.add(new Option(other.title, other.id));
    }
    submit.textContent = remove ? 'Confirmar exclusão' : 'Salvar categoria';
    form.querySelector('.category-note').textContent = remove
      ? count ? 'Todos os posts serão transferidos antes da exclusão.' : 'Esta categoria não tem posts. A exclusão é permanente.'
      : 'O nome aparece no editor, nos filtros e no rodapé do blog.';
    form.scrollIntoView({ block: 'nearest' });
    (remove ? destination.required ? destination : form.querySelector('[type=button]') : title).focus();
  }

  panel.querySelector('#add-category').onclick = () => open();
  form.querySelector('[type=button]').onclick = () => {
    if (busy) return;
    form.hidden = true;
    message.textContent = '';
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (busy) return;
    busy = submit.disabled = true;
    message.textContent = '';
    const data = deleting ? { id: current.id, destination: destination.value }
      : { id: current?.id, title: title.value, description: description.value };
    try {
      await api(deleting ? 'deleteCategory' : 'saveCategory', data);
      if (deleting && editor.elements.category.value === current.id) {
        editor.elements.category.value = data.destination;
      }
      form.hidden = true;
      await refresh();
      message.textContent = deleting ? 'Categoria excluída.' : 'Categoria salva.';
    } catch (error) {
      message.textContent = error.message;
      if (error.status === 401) await refresh();
    } finally {
      busy = submit.disabled = false;
    }
  };

  return posts => {
    const selected = editor.elements.category.value;
    editor.elements.category.replaceChildren(...categories.map(c => new Option(c.title, c.id)));
    if (categories.some(c => c.id === selected)) editor.elements.category.value = selected;
    list.replaceChildren();
    for (const item of categories) {
      const count = posts.filter(post => post.category === item.id).length;
      const row = element('div', 'category-row');
      const info = element('div');
      info.append(element('strong', '', item.title), element('small', '', count === 1 ? '1 post' : count + ' posts'));
      if (item.description) info.append(element('p', '', item.description));
      const edit = element('button', 'button outline', 'Editar');
      const remove = element('button', 'button outline', 'Excluir');
      edit.onclick = () => open(item);
      remove.onclick = () => open(item, true, count);
      remove.disabled = categories.length === 1;
      if (remove.disabled) remove.title = 'Mantenha pelo menos uma categoria.';
      row.append(info, edit, remove);
      list.append(row);
    }
  };
}
