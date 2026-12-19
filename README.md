# Vida Intencional Blog

Blog em HTML, CSS e JavaScript, com API Node.js para Vercel Functions, painel editorial em /admin e armazenamento PostgreSQL. As fotos são ilustrativas, e o endereço de contato no rodapé é um exemplo a substituir antes da publicação.

## Rodar localmente

1. Instale Node.js 24 e execute `npm install`.
2. Execute `npm run dev` e abra http://127.0.0.1:3000.
3. Acesse http://127.0.0.1:3000/admin com a senha local `demo-local`.

Sem DATABASE_URL, o servidor local usa PostgreSQL embarcado via PGlite, persiste em .data/ e insere três artigos de exemplo na primeira execução. Para usar um banco Neon durante o desenvolvimento, copie .env.example para .env.local e preencha as três variáveis.

## Publicar na Vercel

1. Importe o repositório na Vercel. Use o preset **Other**, sem comando de build. O arquivo vercel.json define public como diretório estático e mantém as funções em api/.
2. Adicione [Neon](https://vercel.com/marketplace/neon) pelo Marketplace e conecte o banco ao projeto. Verifique se DATABASE_URL está disponível no ambiente do deploy.
3. Adicione ADMIN_PASSWORD com uma senha exclusiva e SESSION_SECRET com um valor aleatório de pelo menos 32 caracteres. Gere o segredo com `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Guarde as variáveis na Vercel.
4. Faça o deploy e acesse /admin. A API cria as tabelas no primeiro acesso.
5. Para carregar os três artigos de exemplo no Neon, configure temporariamente DATABASE_URL em .env.local com a conexão do ambiente desejado e execute `node --env-file=.env.local seed.mjs`. Alternativamente, publique os seus artigos pelo painel.

O painel permite criar, editar, publicar e excluir artigos, destacar publicações e consultar os e-mails cadastrados. A newsletter registra os inscritos no banco. O envio de mensagens requer um serviço de e-mail.

## Verificação

Execute `npm run check` para conferir a sintaxe do JavaScript principal.

## Página inicial

Para comparar o visual original em `/` com a versão em marrom e branco, abra `/proposta`. A alternativa usa `public/proposta.html` e `public/proposta.css`. As duas versões compartilham os scripts, o acervo e a lista da newsletter.

A página é composta de HTML, CSS e módulos JavaScript. Os estilos seguem a largura de conteúdo de 1.140 px e os pontos de adaptação de 1.024 e 767 px da referência Sanare. As fontes são locais, em public/fonts. O mockup original da raiz serve apenas para consulta.

Os destaques ficam em /#artigos. A página /artigos lista todos os textos publicados, inclusive os que não são destaques. A busca consulta título, resumo, categoria e conteúdo. Os parâmetros q, categoria, tempo e ordem permitem compartilhar uma seleção, por exemplo /artigos?categoria=bem-estar&tempo=curta. Os endereços antigos do acervo redirecionam para a nova página.

A página lê as publicações e o tempo estimado de leitura da API.

Os retratos ilustrativos estão em public/img/retrato.webp (fundo transparente) e public/img/autora.webp. O arquivo IMAGENS.md descreve a produção das fotos. Antes de divulgar o site, revise as imagens, os dados de contato e as publicações de exemplo.
