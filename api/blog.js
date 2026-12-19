import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { database, seedDatabase } from '../lib/db.js';
import { categories } from '../public/categories.js';

const cookie = 'vida_admin';
const maxAge = 8 * 60 * 60;
const methods = { posts: 'GET', post: 'GET', subscribe: 'POST', login: 'POST', logout: 'POST', admin: 'GET', save: 'POST', delete: 'POST' };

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

async function readBody(req) {
  if (!req.headers['content-type']?.startsWith('application/json')) {
    throw new RequestError(415, 'Envie os dados em JSON.');
  }
  try {
    if (req.body !== undefined) {
      const raw = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
      if (Buffer.byteLength(raw) > 250000) throw new Error();
      return JSON.parse(raw) || {};
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 250000) throw new Error();
      chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString()) || {};
  } catch {
    throw new RequestError(400, 'Dados do formulário inválidos.');
  }
}

function postFields(body) {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const excerpt = typeof body.excerpt === 'string' ? body.excerpt.trim() : '';
  const content = typeof body.content === 'string' ? body.content.trim() : '';
  const image = (typeof body.image === 'string' ? body.image.trim() : '') || '/img/mountains.jpg';
  if (!title || title.length > 150 || !excerpt || excerpt.length > 300 || !content || content.length > 50000 ||
      !categories.some(category => category.id === body.category) || !['draft','published'].includes(body.status)) {
    throw new RequestError(400, 'Confira o título, a categoria, o resumo, o conteúdo e o status.');
  }
  if (image.length > 500 || !(/^(\/img\/[\w.-]+|https:\/\/[^\s]+)$/i.test(image))) {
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
    if (['admin','save','delete'].includes(action)) {
      configured();
      if (!authenticated(req)) throw new RequestError(401, 'Entre para acessar o painel.');
    }

    const query = await database();
    if (action === 'login') return send(res, 200, await login(req, res, query));
    if (action === 'posts') {
      const search = (url.searchParams.get('q') || '').trim().slice(0, 120);
      const words = search.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').match(/[\p{L}\p{N}]+/gu);
      if (search && !words) return send(res, 200, { posts: [] });
      // A busca inclui o texto completo, mas a listagem só transfere os resumos.
      const filter = words ? `AND translate(lower(concat_ws(' ',title,excerpt,category,content)),
        'áàãâäéèêëíìîïóòõôöúùûüçñ','aaaaaeeeeiiiiooooouuuucn') LIKE ALL($1::text[])` : '';
      const posts = await query(`SELECT id,title,category,excerpt,image,featured,published_at,
        GREATEST(1, CEIL(array_length(regexp_split_to_array(content, '\\s+'), 1) / 200.0))::int AS minutes
        FROM posts WHERE status='published' ${filter} ORDER BY published_at DESC, id`,
        words ? [words.map(word => '%' + word + '%')] : []);
      return send(res, 200, { posts });
    }
    if (action === 'post') {
      const [post] = await query("SELECT * FROM posts WHERE id=$1 AND status='published'", [url.searchParams.get('id')]);
      if (!post) throw new RequestError(404, 'Artigo não encontrado.');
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
      const posts = await query('SELECT * FROM posts ORDER BY created_at DESC, id');
      const subscribers = await query('SELECT * FROM subscribers ORDER BY created_at DESC');
      return send(res, 200, { posts, subscribers });
    }

    const body = await readBody(req);
    if (action === 'delete') {
      const [deleted] = await query('DELETE FROM posts WHERE id=$1 RETURNING id', [body.id ?? null]);
      if (!deleted) throw new RequestError(404, 'Artigo não encontrado.');
      return send(res, 200, { ok: true });
    }

    const fields = postFields(body);
    const slug = fields[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 65).replace(/^-|-$/g, '');
    const [saved] = body.id
      ? await query(`UPDATE posts SET title=$1,category=$2,excerpt=$3,image=$4,content=$5,featured=$6,status=$7,
        published_at=CASE WHEN $7='published' THEN COALESCE(published_at,now()) ELSE NULL END
        WHERE id=$8 RETURNING id`, [...fields, body.id])
      : await query(`INSERT INTO posts (title,category,excerpt,image,content,featured,status,id,published_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,CASE WHEN $7='published' THEN now() END) RETURNING id`,
      [...fields, `${slug || 'artigo'}-${randomUUID()}`]);
    if (!saved) throw new RequestError(404, 'Artigo não encontrado.');
    return send(res, 200, { id: saved.id });
  } catch (error) {
    if (!error.status) console.error('Falha na API do blog', error.code || error.name);
    send(res, error.status || 503, { error: error.status ? error.message : 'O banco de dados está indisponível no momento.' });
  }
}

export { seedDatabase };
