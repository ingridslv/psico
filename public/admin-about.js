import { api, element } from './client.js';
import { defaults } from './about-defaults.js';

const form = document.querySelector('#about-editor');
const fields = form.querySelector('fieldset');
const submit = form.querySelector('[type=submit]');
const message = form.querySelector('[role=status]');
const sections = {
  experience: [['title', 'Título', 150], ['description', 'Descrição', 1500]],
  quotes: [['text', 'Citação sem aspas', 500], ['author', 'Autor', 120]]
};
let changed = false;
let loading = false;

function markChanged() {
  changed = true;
  message.textContent = 'Alterações ainda não salvas.';
}

function updateRows(key) {
  const list = form.querySelector('#' + key + '-list');
  const rows = [...list.children];
  form.querySelector('[data-add="' + key + '"]').disabled = rows.length >= 20;
  list.dataset.empty = rows.length ? 'false' : 'true';
  rows.forEach((row, i) => {
    const [up, down] = row.querySelectorAll('.item-actions button');
    up.disabled = i === 0;
    down.disabled = i === rows.length - 1;
  });
}

function addRow(key, item) {
  const list = form.querySelector('#' + key + '-list');
  const row = element('details', 'about-item');
  row.open = !item;
  const summary = element('summary');
  const preview = element('span', 'item-preview');
  const heading = element('strong');
  const snippet = element('small');
  preview.append(heading, snippet);
  const toggle = element('span', 'button outline', row.open ? 'Fechar' : 'Editar');
  summary.append(preview, toggle);
  row.ontoggle = () => { toggle.textContent = row.open ? 'Fechar' : 'Editar'; };
  row.append(summary);
  const tools = element('div', 'item-actions');
  for (const caption of ['Subir', 'Descer', 'Remover']) {
    const button = element('button', '', caption);
    button.type = 'button';
    button.onclick = () => {
      if (caption === 'Remover') {
        if (!confirm('Remover este item da página Sobre?')) return;
        row.remove();
      } else if (caption === 'Subir') {
        row.previousElementSibling.before(row);
      } else {
        row.nextElementSibling.after(row);
      }
      updateRows(key);
      markChanged();
    };
    tools.append(button);
  }
  const inputs = {};
  for (const [name, title, limit] of sections[key]) {
    const label = element('label', '', title);
    const field = element(limit > 250 ? 'textarea' : 'input');
    if (limit > 250) field.rows = 3;
    field.name = name;
    field.maxLength = limit;
    field.required = true;
    field.value = item?.[name] ?? '';
    field.oninvalid = () => { row.open = true; };
    inputs[name] = field;
    label.append(field);
    row.append(label);
  }
  row.append(tools);
  function updatePreview() {
    if (key === 'quotes') {
      heading.textContent = inputs.author.value.trim() || 'Nova citação';
      snippet.textContent = inputs.text.value.trim();
    } else {
      heading.textContent = inputs.title.value.trim() || 'Nova experiência';
      snippet.textContent = inputs.description.value.trim();
    }
  }
  row.oninput = updatePreview;
  updatePreview();
  list.append(row);
  return row;
}

for (const button of form.querySelectorAll('[data-add]')) {
  button.onclick = () => {
    const key = button.dataset.add;
    const row = addRow(key);
    updateRows(key);
    markChanged();
    row.querySelector('input,textarea').focus();
  };
}
form.oninput = markChanged;
window.addEventListener('beforeunload', event => {
  if (changed) event.preventDefault();
});

export async function loadAbout() {
  if (changed || loading) return;
  loading = true;
  fields.disabled = submit.disabled = true;
  message.textContent = 'Carregando…';
  try {
    const { content } = await api('about');
    const page = content ?? defaults;
    form.elements.intro.value = page.intro;
    form.elements.bio.value = page.bio;
    for (const key of Object.keys(sections)) {
      form.querySelector('#' + key + '-list').replaceChildren();
      for (const item of page[key]) addRow(key, item);
      updateRows(key);
    }
    message.textContent = 'Ao salvar, as mudanças aparecem no site.';
    fields.disabled = submit.disabled = false;
  } catch {
    message.textContent = 'Falha ao carregar. Clique em Editar página Sobre para tentar novamente.';
  } finally {
    loading = false;
  }
}

form.onsubmit = async event => {
  event.preventDefault();
  const page = { intro: form.elements.intro.value, bio: form.elements.bio.value };
  for (const key of Object.keys(sections)) {
    const list = form.querySelector('#' + key + '-list');
    page[key] = [...list.children].map(row => Object.fromEntries(
      [...row.querySelectorAll('input,textarea')].map(field => [field.name, field.value])
    ));
  }
  fields.disabled = submit.disabled = true;
  message.textContent = 'Salvando…';
  try {
    await api('saveAbout', page);
    for (const row of form.querySelectorAll('.about-item')) row.open = false;
    changed = false;
    message.textContent = 'Página Sobre atualizada.';
  } catch (error) {
    message.textContent = error.message;
  } finally {
    fields.disabled = submit.disabled = false;
  }
};
