import { element } from './client.js';

export function enableViewer(container) {
  const images = [...container.querySelectorAll('img')];
  for (const [index, image] of images.entries()) {
    image.classList.add('zoomable');
    image.tabIndex = 0;
    image.setAttribute('role', 'button');
    image.setAttribute('aria-haspopup', 'dialog');
    image.setAttribute('aria-label', 'Ampliar ' + (image.alt || 'imagem ' + (index + 1)));
    image.onclick = () => showImages(images, index);
    image.onkeydown = event => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        image.click();
      }
    };
  }
}

function showImages(images, index) {
  const dialog = element('dialog', 'photo-viewer');
  dialog.setAttribute('aria-label', 'Imagem ampliada');
  const image = element('img');
  const controls = element('div', 'viewer-controls');
  const count = element('span');
  count.setAttribute('aria-live', 'polite');
  function move(step) {
    index = (index + step + images.length) % images.length;
    image.src = images[index].src;
    image.alt = images[index].alt;
    count.textContent = (index + 1) + ' / ' + images.length;
  }
  function button(text, label, action) {
    const control = element('button', '', text);
    control.type = 'button';
    control.setAttribute('aria-label', label);
    control.onclick = action;
    return control;
  }
  const close = button('×', 'Fechar imagem', () => dialog.close());
  controls.append(button('←', 'Imagem anterior', () => move(-1)), count,
    button('→', 'Próxima imagem', () => move(1)));
  controls.hidden = images.length < 2;
  dialog.append(close, image, controls);
  dialog.onkeydown = event => {
    if (event.key === 'ArrowLeft') move(-1);
    if (event.key === 'ArrowRight') move(1);
  };
  let start;
  dialog.ontouchstart = event => { start = event.touches.length === 1 ? event.touches[0] : null; };
  dialog.ontouchend = event => {
    if (!start) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    if (Math.abs(dx) > Math.max(55, Math.abs(end.clientY - start.clientY))) move(dx < 0 ? 1 : -1);
    start = null;
  };
  dialog.onclick = event => { if (event.target === dialog) dialog.close(); };
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  move(0);
  dialog.showModal();
}
