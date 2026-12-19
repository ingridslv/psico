import { neon } from '@neondatabase/serverless';
import { initialCategories } from '../public/categories.js';

const schema = [
  `CREATE TABLE IF NOT EXISTS about_page (id integer PRIMARY KEY CHECK (id=1), content jsonb NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS categories (
    id text PRIMARY KEY, title text NOT NULL, description text NOT NULL DEFAULT '',
    sort_order integer GENERATED ALWAYS AS IDENTITY
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS categories_title ON categories (lower(title))`,
  `INSERT INTO categories (id,title,description)
    SELECT id,title,text FROM jsonb_to_recordset($defaults$${JSON.stringify(initialCategories)}$defaults$::jsonb)
    AS defaults(id text,title text,text text) WHERE NOT EXISTS (SELECT FROM categories)`,
  `CREATE TABLE IF NOT EXISTS posts (
    id text PRIMARY KEY, title text NOT NULL, category text NOT NULL, excerpt text NOT NULL,
    image text NOT NULL, content text NOT NULL, featured boolean NOT NULL DEFAULT false,
    status text NOT NULL CHECK (status IN ('draft','published')),
    created_at timestamptz NOT NULL DEFAULT now(), published_at timestamptz
  )`,
  `ALTER TABLE posts ADD COLUMN IF NOT EXISTS cover_data text`,
  `ALTER TABLE posts ADD COLUMN IF NOT EXISTS rich jsonb`,
  `CREATE TABLE IF NOT EXISTS post_images (id text PRIMARY KEY, data text NOT NULL, created_at timestamptz DEFAULT now())`,
  `DO $$ BEGIN
    IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='posts'::regclass AND conname='posts_category_fk') THEN
      ALTER TABLE posts ADD CONSTRAINT posts_category_fk FOREIGN KEY (category) REFERENCES categories(id);
    END IF;
  END $$`,
  `CREATE TABLE IF NOT EXISTS subscribers (email text PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now())`,
  `CREATE TABLE IF NOT EXISTS login_limits (key text PRIMARY KEY, window_start timestamptz NOT NULL, attempts integer NOT NULL)`
];

const examples = [
  ['rotina-de-bem-estar', 'Como criar uma rotina de bem-estar realista', 'bem-estar', 'Pequenas práticas para cuidar da sua saúde física e mental no dia a dia.', '/img/pausa.webp', 'Observe as partes do seu dia em que você costuma ficar sem energia. Escolha um desses momentos e experimente uma pausa de cinco minutos, longe da tela.\n\nSe for difícil lembrar da pausa, associe-a a um hábito que já existe, como guardar a xícara do café. Depois de alguns dias, veja como você se sente e ajuste o horário se precisar.', '2025-03-12'],
  ['produtividade-com-proposito', 'Produtividade com propósito: faça mais do que importa', 'produtividade', 'Uma forma simples de definir prioridades e proteger seu tempo.', '/img/mesa.webp', 'Antes de abrir a caixa de entrada, escreva a tarefa que mais faria diferença hoje. Defina um primeiro passo pequeno o suficiente para começar em dez minutos.\n\nReserve um bloco curto no calendário e silencie as notificações durante esse período. No fim do bloco, anote onde parou para retomar com facilidade.', '2025-03-10'],
  ['pequenas-mudancas', 'Pequenas mudanças que transformam seu dia', 'estilo-de-vida', 'Hábitos simples que trazem mais leveza e presença para a sua rotina.', '/img/trilha.webp', 'Escolha um momento comum, como o trajeto até o trabalho ou o almoço. Observe o que acontece quando você deixa o celular de lado por alguns minutos.\n\nUma volta pelo bairro, um almoço com calma ou uma página de um livro podem criar espaço para perceber o que costuma passar despercebido.', '2025-03-07']
];

let connection;

async function initialize() {
  const url = process.env.DATABASE_URL;
  let query;
  if (url) {
    const sql = neon(url);
    await sql.transaction([
      sql.query('SELECT pg_advisory_xact_lock(71142318)'),
      ...schema.map(statement => sql.query(statement))
    ]);
    return (statement, params = []) => sql.query(statement, params);
  } else if (process.env.LOCAL_BLOG === '1' && !process.env.VERCEL) {
    const { PGlite } = await import('@electric-sql/pglite');
    const local = new PGlite(process.env.LOCAL_DB_PATH || '.data/blog');
    query = async (statement, params = []) => (await local.query(statement, params)).rows;
  } else {
    throw new Error('Configure DATABASE_URL.');
  }

  for (const statement of schema) await query(statement);
  return query;
}

export function database() {
  connection ??= initialize().catch(error => {
    connection = undefined;
    throw error;
  });
  return connection;
}

export async function seedDatabase() {
  const query = await database();
  for (const [id, title, category, excerpt, image, content, date] of examples) {
    await query(`INSERT INTO posts (id,title,category,excerpt,image,content,published_at,featured,status)
      VALUES ($1,$2,$3,$4,$5,$6,$7,true,'published') ON CONFLICT (id) DO NOTHING`,
    [id, title, category, excerpt, image, content, date + 'T12:00:00Z']);
  }
}
