import { element } from './client.js';

export const imageUrl = id => '/api/blog?action=image&id=' + encodeURIComponent(id);

export function fillPhotos(node, photos) {
  node.classList.add('post-photos');
  node.dataset.columns = photos.length === 1 ? 1 : photos.length % 3 === 0 ? 3 : 2;
  // Scale the grid once, then size individual photos relative to its widest photo.
  const widest = photos.length > 1 ? Math.max(...photos.map(photo => photo.width ?? 100)) : 100;
  node.style.setProperty('--gallery-scale', widest / 100);
  for (const { id, alt, width = 100 } of photos) {
    const img = element('img');
    img.src = imageUrl(id);
    img.alt = alt;
    img.style.width = (100 * width / widest) + '%';
    img.loading = 'lazy';
    node.append(img);
  }
  return node;
}

// Render only known formats. Post text never becomes HTML.
export function renderContent(body, post) {
  if (!post.rich) {
    for (const paragraph of post.content.split(/\r?\n[ \t]*\r?\n/)) {
      body.append(element('p', '', paragraph));
    }
    return;
  }
  const line = document.createDocumentFragment();
  function finish(attrs = {}) {
    const tag = attrs.header ? 'h' + attrs.header : attrs.blockquote ? 'blockquote' : attrs.list ? 'li' : 'p';
    const block = element(tag);
    block.append(line);
    if (tag === 'li') {
      const list = attrs.list === 'ordered' ? 'ol' : 'ul';
      if (body.lastElementChild?.localName !== list) body.append(element(list));
      body.lastElementChild.append(block);
    } else {
      if (!block.hasChildNodes()) block.append(element('br'));
      body.append(block);
    }
  }
  for (const { insert, attributes = {} } of post.rich) {
    if (typeof insert !== 'string') {
      if (line.hasChildNodes()) finish();
      body.append(fillPhotos(element('figure'), insert.photos));
      continue;
    }
    insert.split('\n').forEach((text, i) => {
      if (i) finish(attributes);
      if (!text) return;
      const span = element('span', '', text);
      if (attributes.bold) span.style.fontWeight = '700';
      if (attributes.italic) span.style.fontStyle = 'italic';
      if (attributes.underline) span.style.textDecoration = 'underline';
      if (attributes.size) span.style.fontSize = attributes.size;
      line.append(span);
    });
  }
  if (line.hasChildNodes()) finish();
}
