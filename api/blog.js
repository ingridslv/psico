import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { database, seedDatabase } from '../lib/db.js';


const cookie = 'vida_admin';
const postColumns = 'id,title,category,excerpt,image,content,featured,status,created_at,published_at,rich';
const coverPath = '/api/blog?action=cover&id=';
const maxAge = 8 * 60 * 60;
const methods = { uploadImage: 'POST', image: 'GET', cover: 'GET', posts: 'GET', post: 'GET', subscribe: 'POST', login: 'POST', logout: 'POST', admin: 'GET', save: 'POST', delete: 'POST', about: 'GET', saveAbout: 'POST', categories: 'GET', saveCategory: 'POST', deleteCategory: 'POST' };

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function send(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(payload));
}

const hash = value => createHash('sha256').update(value).digest();

function signature(expires) {
  return createHmac('sha256', process.env.SESSION_SECRET).update(String(expires)).digest('hex');
}

function configured() {
  if (!process.env.ADMIN_PASSWORD || process.env.SESSION_SECRET?.length < 32 || !process.env.SESSION_SECRET) {
    throw new RequestError(503, 'Configure ADMIN_PASSWORD e SESSION_SECRET para habilitar o painel.');
  }
}

function authenticated(req) {
  const value = req.headers.cookie?.split(';').map(item => item.trim()).find(item => item.startsWith(cookie + '='))?.slice(cookie.length + 1);
  const [expires, token] = (value || '').split('.');
  return !!token && Number(expires) > Date.now() && timingSafeEqual(hash(token), hash(signature(expires)));
}

function setSession(res, value, age) {
  const secure = process.env.VERCEL ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${cookie}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure}`);
}

async function readBody(req, limit = 250000) {
  if (!req.headers['content-type']?.startsWith('application/json')) {
    throw new RequestError(415, 'Envie os dados em JSON.');
  }
  try {
    if (req.body !== undefined) {
      const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
      if (Buffer.byteLength(raw) > limit) throw new Error();
      return JSON.parse(raw) || {};
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > limit) throw new Error();
      chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString()) || {};
  } catch {
    throw new RequestError(400, 'Dados do formulário inválidos.');
  }
}

function aboutFields(body) {
  function text(value, limit) {
    if (typeof value !== 'string' || !value.trim() || value.length > limit || value.includes('\0')) {
      throw new RequestError(400, 'Preencha todos os campos da página Sobre dentro dos limites indicados.');
    }
    return value.trim();
  }
  function list(items, format) {
    if (!Array.isArray(items) || items.length > 20) throw new RequestError(400, 'Use até 20 itens por seção.');
    return items.map(item => format(item || {}));
  }
  return {
    intro: text(body.intro, 250),
    bio: text(body.bio, 5000),
    experience: list(body.experience, item => ({ title: text(item.title, 150), description: text(item.description, 1500) })),
    quotes: list(body.quotes, item => ({ text: text(item.text, 500), author: text(item.author, 120) }))
  };
}

function validateImage(data) {
  if (typeof data !== 'string' || data.length > 2800000 || !data.startsWith('/9j/') ||
      !/^[a-zA-Z0-9+/]+={0,2}$/.test(data) || Buffer.from(data, 'base64').subarray(-2).toString('hex') !== 'ffd9') {
    throw new RequestError(400, 'Imagem inválida. Escolha outra imagem.');
  }
}

async function formattedContent(ops, query) {
  if (ops == null) return null;
  const invalid = new RequestError(400, 'Confira a formatação e as imagens do post.');
  if (!Array.isArray(ops) || !ops.length || JSON.stringify(ops).length > 300000) throw invalid;
  const ids = new Set();
  const clean = ops.map(op => {
    if (typeof op?.insert === 'string') {
      const attrs = op.attributes || {};
      const attributes = {};
      for (const key of ['bold','italic','underline','blockquote']) if (attrs[key] === true) attributes[key] = true;
      if ([2,3].includes(attrs.header)) attributes.header = attrs.header;
      if (['ordered','bullet'].includes(attrs.list)) attributes.list = attrs.list;
      if (['14px','16px','18px','20px','24px','28px','32px'].includes(attrs.size)) attributes.size = attrs.size;
      return Object.keys(attributes).length ? { insert: op.insert, attributes } : { insert: op.insert };
    }
    const photos = op?.insert?.photos;
    if (!Array.isArray(photos) || !photos.length || photos.length > 12) throw invalid;
    return { insert: { photos: photos.map(photo => {
      if (typeof photo?.id !== 'string' || !/^[a-f0-9-]{36}$/.test(photo.id)) throw invalid;
      ids.add(photo.id);
      const width = photo.width ?? 100;
      if (!Number.isInteger(width) || width < 20 || width > 100) throw invalid;
      return { id: photo.id, alt: typeof photo.alt === 'string' ? photo.alt.slice(0,200) : '', width };
    }) } };
  });
  if (ids.size) {
    const found = await query('SELECT id FROM post_images WHERE id=ANY($1::text[])', [[...ids]]);
    if (found.length !== ids.size) throw invalid;
  }
  return clean;
}

function postFields(body) {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const excerpt = typeof body.excerpt === 'string' ? body.excerpt.trim() : '';
  const content = typeof body.content === 'string' ? body.content.trim() : '';
  let image = (typeof body.image === 'string' ? body.image.trim() : '') || '/img/mountains.jpg';
  if (!title || title.length > 150 || !excerpt || excerpt.length > 300 || !content || content.length > 50000 ||
      typeof body.category !== 'string' || !body.category || !['draft','published'].includes(body.status)) {
    throw new RequestError(400, 'Confira o título, a categoria, o resumo, o conteúdo e o status.');
  }
  if (body.upload != null) {
    validateImage(body.upload);
    image = coverPath + randomUUID();
  } else if (body.id && image.startsWith(coverPath)) {
    image = null; // Preserva a capa já vinculada a este post.
  } else if (image.length > 500 || !(/^(\/img\/[\w.-]+|https:\/\/[^\s]+)$/i.test(image))) {
    throw new RequestError(400, 'Informe um endereço HTTPS ou uma imagem da pasta /img/.');
  }
  return [title, body.category, excerpt, image, content, body.featured === true, body.status];
}

async function login(req, res, query) {
  configured();
  const { password } = await readBody(req);
  const ip = req.headers['x-vercel-forwarded-for'] || req.socket?.remoteAddress || 'local';
  const [limit] = await query(`INSERT INTO login_limits VALUES ($1,now(),1)
    ON CONFLICT (key) DO UPDATE SET
      attempts = CASE WHEN login_limits.window_start < now() - interval '15 minutes' THEN 1 ELSE LEAST(login_limits.attempts + 1, 9) END,
      window_start = CASE WHEN login_limits.window_start < now() - interval '15 minutes' THEN now() ELSE login_limits.window_start END
    RETURNING attempts`, [hash(String(ip)).toString('hex')]);
  if (limit.attempts > 8) throw new RequestError(429, 'Muitas tentativas. Tente novamente em alguns minutos.');
  if (typeof password !== 'string' || !timingSafeEqual(hash(password), hash(process.env.ADMIN_PASSWORD))) {
    throw new RequestError(401, 'Senha incorreta.');
  }
  const expires = Date.now() + maxAge * 1000;
  setSession(res, `${expires}.${signature(expires)}`, maxAge);
  return { ok: true };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const url = new URL(req.url, 'http://localhost');
  const action = url.searchParams.get('action') || 'posts';

  try {
    if (!Object.hasOwn(methods, action)) throw new RequestError(404, 'Recurso não encontrado.');
    if (req.method !== methods[action]) {
      res.setHeader('Allow', methods[action]);
      throw new RequestError(405, 'Método indisponível.');
    }
    if (req.method === 'POST' && req.headers['sec-fetch-site'] === 'cross-site') {
      throw new RequestError(403, 'Origem indisponível.');
    }
    if (action === 'logout') {
      setSession(res, '', 0);
      return send(res, 200, { ok: true });
    }

    if (action === 'login') configured();
    if (['admin','save','delete','saveAbout','saveCategory','deleteCategory','uploadImage'].includes(action)) {
      configured();
      if (!authenticated(req)) throw new RequestError(401, 'Entre para acessar o painel.');
    }

    const query = await database();
    if (action === 'uploadImage') {
      const { data } = await readBody(req, 2850000);
      validateImage(data);
      const id = randomUUID();
      await query(`DELETE FROM post_images i WHERE created_at < now() - interval '7 days'
        AND NOT EXISTS (SELECT FROM posts WHERE rich @> jsonb_build_array(jsonb_build_object('insert',
          jsonb_build_object('photos',jsonb_build_array(jsonb_build_object('id',i.id))))))`);
      await query('INSERT INTO post_images (id,data) VALUES ($1,$2)', [id, data]);
      return send(res, 200, { id });
    }
    if (action === 'image') {
      const id = url.searchParams.get('id');
      const admin = !!process.env.SESSION_SECRET && authenticated(req);
      const [row] = await query(`SELECT data FROM post_images WHERE id=$1 AND
        ($2 OR EXISTS (SELECT FROM posts WHERE status='published' AND rich @> $3::jsonb))`,
        [id, admin, JSON.stringify([{ insert: { photos: [{ id }] } }])]);
      if (!row) throw new RequestError(404, 'Imagem não encontrada.');
      res.setHeader('Content-Type', 'image/jpeg');
      return res.end(Buffer.from(row.data, 'base64'));
    }
    if (action === 'cover') {
      const [row] = await query('SELECT cover_data, status FROM posts WHERE image=$1 AND cover_data IS NOT NULL',
        [coverPath + url.searchParams.get('id')]);
      if (!row || (row.status !== 'published' && (!process.env.SESSION_SECRET || !authenticated(req)))) {
        throw new RequestError(404, 'Capa não encontrada.');
      }
      res.setHeader('Content-Type', 'image/jpeg');
      return res.end(Buffer.from(row.cover_data, 'base64'));
    }
    const listCategories = () => query('SELECT id,title,description FROM categories ORDER BY sort_order');
    if (action === 'categories') return send(res, 200, { categories: await listCategories() });
    if (action === 'about') {
      const [row] = await query('SELECT content FROM about_page WHERE id=1');
      return send(res, 200, { content: row?.content ?? null });
    }
    if (action === 'saveAbout') {
      const content = aboutFields(await readBody(req));
      await query(`INSERT INTO about_page (id, content) VALUES (1,$1)
        ON CONFLICT (id) DO UPDATE SET content=EXCLUDED.content`, [JSON.stringify(content)]);
      return send(res, 200, { ok: true });
    }
    if (action === 'login') return send(res, 200, await login(req, res, query));
    if (action === 'posts') {
      const search = (url.searchParams.get('q') || '').trim().slice(0, 120);
      const words = search.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').match(/[\p{L}\p{N}]+/gu);
      if (search && !words) return send(res, 200, { posts: [] });
      // A busca inclui o texto completo, mas a listagem só transfere os resumos.
      const filter = words ? `AND translate(lower(concat_ws(' ',title,excerpt,(SELECT c.title FROM categories c WHERE c.id=posts.category),content)),
        'áàãâäéèêëíìîïóòõôöúùûüçñ','aaaaaeeeeiiiiooooouuuucn') LIKE ALL($1::text[])` : '';
      const posts = await query(`SELECT id,title,category,excerpt,image,featured,published_at,
        GREATEST(1, CEIL(array_length(regexp_split_to_array(content, '\\s+'), 1) / 200.0))::int AS minutes
        FROM posts WHERE status='published' ${filter} ORDER BY published_at DESC, id`,
        words ? [words.map(word => '%' + word + '%')] : []);
      return send(res, 200, { posts });
    }
    if (action === 'post') {
      const [post] = await query(`SELECT ${postColumns} FROM posts WHERE id=$1 AND status='published'`, [url.searchParams.get('id')]);
      if (!post) throw new RequestError(404, 'Post não encontrado.');
      return send(res, 200, { post });
    }
    if (action === 'subscribe') {
      const body = await readBody(req);
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new RequestError(400, 'Informe um e-mail válido.');
      await query('INSERT INTO subscribers (email) VALUES ($1) ON CONFLICT (email) DO NOTHING', [email]);
      return send(res, 200, { ok: true });
    }
    if (action === 'admin') {
      const posts = await query(`SELECT ${postColumns} FROM posts ORDER BY created_at DESC, id`);
      const subscribers = await query('SELECT * FROM subscribers ORDER BY created_at DESC');
      return send(res, 200, { posts, subscribers, categories: await listCategories() });
    }

    const body = await readBody(req, action === 'save' ? 4100000 : 250000);
    if (action === 'saveCategory') {
      const title = typeof body.title === 'string' ? body.title.trim().replace(/\s+/g, ' ') : '';
      const description = typeof body.description === 'string' ? body.description.trim() : '';
      if (!title || title.length > 60 || description.length > 250 || title.toLowerCase() === 'todas') {
        throw new RequestError(400, 'Escolha um nome de até 60 caracteres diferente de “Todas” e uma descrição de até 250 caracteres.');
      }
      const slug = title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      const [saved] = body.id
        ? await query('UPDATE categories SET title=$1,description=$2 WHERE id=$3 RETURNING id', [title, description, body.id])
        : await query('INSERT INTO categories (title,description,id) VALUES ($1,$2,$3) RETURNING id',
          [title, description, (slug || 'categoria') + '-' + randomUUID().slice(0, 8)]);
      if (!saved) throw new RequestError(404, 'Categoria não encontrada.');
      return send(res, 200, saved);
    }
    if (action === 'deleteCategory') {
      const { id, destination } = body;
      if (!id || id === destination) throw new RequestError(400, 'Escolha outra categoria de destino.');
      const [removed] = await query(`WITH moved AS (
        UPDATE posts SET category=$2 WHERE category=$1 AND $2::text IS NOT NULL
          AND EXISTS (SELECT FROM categories WHERE id=$2)
      )
      DELETE FROM categories WHERE id=$1 AND EXISTS (SELECT FROM categories WHERE id<>$1)
        AND ($2::text IS NULL OR EXISTS (SELECT FROM categories WHERE id=$2))
        AND ($2::text IS NOT NULL OR NOT EXISTS (SELECT FROM posts WHERE category=$1))
      RETURNING id`, [id, destination || null]);
      if (!removed) throw new RequestError(409, 'Mantenha pelo menos uma categoria e escolha um destino para os posts vinculados.');
      return send(res, 200, { ok: true });
    }
    if (action === 'delete') {
      const [deleted] = await query('DELETE FROM posts WHERE id=$1 RETURNING id', [body.id ?? null]);
      if (!deleted) throw new RequestError(404, 'Post não encontrado.');
      return send(res, 200, { ok: true });
    }

    const rich = await formattedContent(body.rich, query);
    if (rich) body.content = rich.map(op => typeof op.insert === 'string' ? op.insert : '\n').join('');
    const fields = postFields(body);
    const formatted = rich ? JSON.stringify(rich) : null;
    const slug = fields[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 65).replace(/^-|-$/g, '');
    const [saved] = body.id
      ? await query(`UPDATE posts SET title=$1,category=$2,excerpt=$3,image=COALESCE($4::text,image),content=$5,featured=$6,status=$7,
        cover_data=CASE WHEN $4::text IS NULL THEN cover_data ELSE $9 END,rich=$10::jsonb,
        published_at=CASE WHEN $7='published' THEN COALESCE(published_at,now()) ELSE NULL END
        WHERE id=$8 RETURNING id`, [...fields, body.id, body.upload ?? null, formatted])
      : await query(`INSERT INTO posts (title,category,excerpt,image,content,featured,status,id,published_at,cover_data,rich)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,CASE WHEN $7='published' THEN now() END,$9,$10::jsonb) RETURNING id`,
      [...fields, `${slug || 'post'}-${randomUUID()}`, body.upload ?? null, formatted]);
    if (!saved) throw new RequestError(404, 'Post não encontrado.');
    return send(res, 200, { id: saved.id });
  } catch (error) {
    if (error.code === '23505' && action === 'saveCategory') return send(res, 409, { error: 'Já existe uma categoria com esse nome.' });
    if (error.code === '23503') return send(res, 409, { error: 'As categorias mudaram. Atualize a página e confira a categoria selecionada.' });
    if (!error.status) console.error('Falha na API do blog', error.code || error.name);
    send(res, error.status || 503, { error: error.status ? error.message : 'O banco de dados está indisponível no momento.' });
  }
}

export { seedDatabase };
