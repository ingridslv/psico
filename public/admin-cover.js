export async function prepare(file) {
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 10 * 1024 ** 2) {
    throw new Error('Escolha um JPG, PNG ou WebP de até 10 MB.');
  }
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  try {
    const scale = Math.min(1, 1920 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [.88, .75, .6, .45]) {
      const url = canvas.toDataURL('image/jpeg', quality);
      if (url.startsWith('data:image/jpeg;base64,') && url.length < 2800000) return url;
    }
    throw new Error('Escolha uma imagem menor.');
  } finally {
    bitmap.close();
  }
}

export function setupCover(editor) {
  const fileInput = editor.querySelector('#cover-file');
  const link = editor.elements.image;
  const preview = editor.querySelector('#cover-preview');
  const info = editor.querySelector('#cover-info');
  const hint = info.textContent;
  const remove = editor.querySelector('#clear-cover');
  const save = editor.querySelector('[type=submit]');
  let saved = '';
  let upload;
  let revision = 0;

  function show(src, message) {
    info.textContent = message;
    remove.hidden = !src;
    preview.hidden = !src;
    if (src) preview.src = src;
    else preview.removeAttribute('src');
  }

  function reset(src = '') {
    revision++;
    upload = undefined;
    fileInput.value = '';
    saved = src.startsWith('/api/blog?action=cover&') ? src : '';
    link.value = saved ? '' : src;
    save.disabled = false;
    show(src, saved ? 'Capa anexada ao post.' : hint);
  }

  editor.querySelector('#pick-cover').onclick = () => fileInput.click();
  remove.onclick = () => {
    reset();
    link.dispatchEvent(new Event('input', { bubbles: true }));
  };
  link.oninput = () => {
    revision++;
    saved = '';
    upload = undefined;
    save.disabled = false;
    show('', hint);
    remove.hidden = !link.value;
  };
  link.onblur = () => {
    const url = link.value.trim();
    if (/^(https:\/\/|\/img\/)/i.test(url)) show(url, hint);
  };
  preview.onerror = () => {
    preview.hidden = true;
    info.textContent = 'Não foi possível visualizar a capa. Confira o link.';
  };
  fileInput.onchange = async () => {
    const file = fileInput.files[0];
    if (!file) return;
    const request = ++revision;
    fileInput.value = '';
    save.disabled = true;
    info.textContent = 'Preparando imagem…';
    try {
      const url = await prepare(file);
      if (request !== revision) return;
      saved = link.value = '';
      upload = url.split(',')[1];
      show(url, file.name);
    } catch (error) {
      if (request === revision) info.textContent = 'Imagem não anexada. ' + (error instanceof DOMException ? 'Confira o arquivo.' : error.message);
    } finally {
      if (request === revision) save.disabled = false;
    }
  };
  return { reset, value: () => ({ image: saved || link.value, upload }) };
}
