import { api, element } from './client.js';
import { prepare } from './admin-cover.js';
import { fillPhotos, imageUrl } from './rich-content.js';
import { enableViewer } from './viewer.js';

export function setupEditor(form) {
  const Quill = window.Quill;
  const Embed = Quill.import('blots/block/embed');
  class Photos extends Embed {
    static blotName = 'photos';
    static tagName = 'figure';
    static className = 'post-photos';
    static create(photos) {
      const node = super.create();
      node.contentEditable = 'false';
      node.dataset.photos = JSON.stringify(photos);
      node.title = 'Clique para editar as imagens';
      return fillPhotos(node, photos);
    }
    static value(node) { return JSON.parse(node.dataset.photos); }
  }
  const Size = Quill.import('attributors/style/size');
  const bar = form.querySelector('#format-bar');
  Size.whitelist = [...bar.querySelectorAll('.ql-size option')].slice(1).map(option => option.value);
  Quill.register(Size, true);
  Quill.register(Photos, true);
  const icons = Quill.import('ui/icons');
  for (const button of bar.querySelectorAll('button[title]')) {
    const icon = icons[button.className.slice(3)];
    button.innerHTML = button.value ? icon[button.value] : icon;
    button.setAttribute('aria-label', button.title);
  }
  const quill = new Quill('#post-content', {
    placeholder: 'Comece a escrever seu post…',
    formats: ['bold','italic','underline','size','header','list','blockquote','photos'],
    modules: {
      toolbar: bar,
      history: { userOnly: true },
      uploader: { handler: (range, files) => open(files.length > 1, range.index, [], files) }
    }
  });
  quill.root.setAttribute('aria-labelledby', 'content-label');
  quill.root.setAttribute('role', 'textbox');
  quill.root.setAttribute('aria-multiline', 'true');
  const notice = form.querySelector('#writing-status');
  quill.on('text-change', (_, previous, source) => {
    notice.textContent = '';
    if (source === 'user') form.dispatchEvent(new Event('input'));
  });

  const dialog = document.querySelector('#media-dialog');
  const input = dialog.querySelector('input');
  const list = dialog.querySelector('#media-items');
  const gallery = dialog.querySelector('#gallery-width');
  const scale = gallery.querySelector('input');
  function updateScale() {
    gallery.hidden = items.length < 2;
    scale.disabled = busy;
    scale.value = Math.max(20, ...items.map(item => item.width ?? 100));
    gallery.querySelector('span').textContent = 'Largura da galeria · ' + scale.value + '%';
  }
  scale.oninput = () => {
    const width = scale.value;
    for (const slider of list.querySelectorAll('input[type=range]')) {
      slider.value = width;
      slider.dispatchEvent(new Event('input'));
    }
  };
  const message = dialog.querySelector('[role=status]');
  const insert = dialog.querySelector('#insert-media');
  const cancel = dialog.querySelector('#cancel-media');
  let items, index, replacing, busy = false;
  function open(multiple, position, photos = [], files = []) {
    index = position;
    replacing = photos.length > 0;
    items = photos.map(photo => ({ ...photo }));
    input.multiple = multiple;
    input.value = '';
    dialog.querySelector('h2').textContent = multiple ? 'Galeria de imagens' : 'Imagem no post';
    insert.textContent = replacing ? 'Aplicar' : 'Inserir';
    message.textContent = multiple ? 'Selecione de 2 a 12 imagens.' : '';
    render();
    dialog.showModal();
    if (files.length) add(files);
  }
  function render() {
    list.replaceChildren();
    updateScale();
    items.forEach((item, i) => {
      item.width ??= 100;
      const row = element('div', 'media-row');
      const img = element('img');
      img.alt = '';
      img.src = item.id ? imageUrl(item.id) : item.url;
      const alt = element('input');
      alt.placeholder = 'Descrição da imagem';
      alt.setAttribute('aria-label', 'Descrição da imagem ' + (i + 1));
      alt.maxLength = 200;
      alt.value = item.alt;
      alt.oninput = () => { item.alt = alt.value; };
      const controls = element('div', 'media-fields');
      const label = element('label', 'photo-size');
      const value = element('span');
      const slider = element('input');
      slider.type = 'range';
      slider.min = '20';
      slider.max = '100';
      slider.value = item.width;
      slider.setAttribute('aria-label', 'Largura da imagem ' + (i + 1));
      const frame = element('div', 'photo-frame');
      frame.append(img);
      function resize() {
        item.width = Number(slider.value);
        img.style.width = item.width + '%';
        value.textContent = 'Largura ' + item.width + '%';
        slider.setAttribute('aria-valuetext', item.width + '%');
      }
      slider.oninput = () => { resize(); updateScale(); };
      resize();
      label.append(value, slider);
      controls.append(alt, label);
      row.append(frame, controls);
      for (const [label, delta] of [['↑',-1],['↓',1],['×',0]]) {
        if (delta && !input.multiple) continue;
        const button = element('button', '', label);
        button.title = delta ? delta < 0 ? 'Subir' : 'Descer' : 'Remover';
        button.setAttribute('aria-label', button.title + ' imagem ' + (i + 1));
        button.disabled = !items[i + delta];
        button.onclick = () => {
          items.splice(i, 1);
          if (delta) items.splice(i + delta, 0, item);
          render();
        };
        row.append(button);
      }
      list.append(row);
    });
    enableViewer(list);
    insert.disabled = !busy && !(replacing && !items.length) && items.length < (input.multiple ? 2 : 1);
    if (replacing) insert.textContent = items.length ? 'Aplicar' : 'Excluir do post';
  }
  async function run(fn) {
    if (busy) return;
    busy = true;
    message.textContent = '';
    dialog.querySelectorAll('input,button').forEach(control => { control.disabled = true; });
    try { await fn(); }
    catch (error) { message.textContent = error.message || 'Não foi possível carregar as imagens.'; }
    finally {
      busy = false;
      input.disabled = insert.disabled = cancel.disabled = false;
      render();
    }
  }
  function add(files) {
    run(async () => {
      if (input.multiple && items.length + files.length > 12) throw new Error('Escolha até 12 imagens por galeria.');
      const prepared = [];
      for (const file of files) {
        message.textContent = 'Preparando imagem ' + (prepared.length + 1) + ' de ' + files.length + '…';
        prepared.push({ url: await prepare(file), alt: '' });
      }
      items = input.multiple ? items.concat(prepared) : prepared;
      message.textContent = input.multiple && items.length < 2 ? 'Adicione mais uma imagem para formar a galeria.' : '';
    });
  }
  input.onchange = () => {
    const files = [...input.files];
    input.value = '';
    if (files.length) add(files);
  };
  cancel.onclick = () => dialog.close();
  dialog.oncancel = event => { if (busy) event.preventDefault(); };
  dialog.onclose = () => { items = []; list.replaceChildren(); };
  insert.onclick = () => run(async () => {
    for (const [i, item] of items.entries()) {
      if (item.id) continue;
      message.textContent = 'Enviando imagem ' + (i + 1) + ' de ' + items.length + '…';
      const result = await api('uploadImage', { data: item.url.split(',')[1] });
      item.id = result.id;
    }
    const photos = items.map(({id, alt, width}) => ({id, alt, width}));
    const Delta = Quill.import('delta');
    const change = new Delta().retain(index);
    if (replacing) change.delete(1);
    if (photos.length) change.insert({ photos });
    dialog.close();
    quill.history.cutoff();
    quill.updateContents(change, 'user');
    quill.history.cutoff();
    quill.setSelection(Math.min(index + (photos.length ? 1 : 0), quill.getLength() - 1));
  });
  for (const button of bar.querySelectorAll('[data-media]')) {
    button.onclick = () => open(button.dataset.media === 'many', quill.getSelection(true).index);
  }
  quill.root.addEventListener('click', event => {
    const figure = event.target.closest('figure.post-photos');
    if (!figure) return;
    const photos = Photos.value(figure);
    open(photos.length > 1, quill.getIndex(Quill.find(figure)), photos);
  });
  return {
    reset(post) {
      if (post?.rich) quill.setContents(post.rich, 'silent');
      else quill.setText((post?.content || '').replace(/\r?\n[ \t]*\r?\n/g, '\n'), 'silent');
      quill.history.clear();
      notice.textContent = '';
    },
    value() {
      const text = quill.getText().trim();
      if (!text || text.length > 50000) {
        notice.textContent = text ? 'Use até 50.000 caracteres.' : 'Escreva o conteúdo do post.';
        quill.focus();
        notice.scrollIntoView({ block: 'center' });
        return null;
      }
      return quill.getContents().ops;
    }
  };
}
