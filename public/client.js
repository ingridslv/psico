export async function api(action, data, id, { search, signal } = {}) {
  const query = new URLSearchParams({ action });
  if (id) query.set('id', id);
  if (search) query.set('q', search);
  const response = await fetch('/api/blog?' + query, data === undefined ? { signal } : {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error), { status: response.status });
  return result;
}

export function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export const dateLabel = date => new Intl.DateTimeFormat('pt-BR', { dateStyle:'medium', timeZone:'America/Sao_Paulo' }).format(new Date(date));
