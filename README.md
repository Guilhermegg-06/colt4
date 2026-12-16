# CULT FOUR

React/TypeScript/Vite/Tailwind. Vitrine OP-001 preservada; administração lazy em `/admin`, com partes MIT de [Shadcn Admin](https://github.com/satnaing/shadcn-admin). Licença e fontes em `licenses/`.

## Neon + Cloudflare Pages

Backend comercial em `functions/api/` e `server/`: PostgreSQL Neon, Better Auth e Object Storage, com chamadas pela API `/api`. Projeto Neon exclusivo no Free, conectado à produção do Cloudflare Pages por segredos protegidos.

- Frontend: `VITE_API_BASE=/api`. Nenhuma credencial privada usa prefixo `VITE_`.
- Functions: configure as sete variáveis de `.dev.vars.example` como segredos do Pages. A conexão `DATABASE_URL` usa `cult_four_api`, sem propriedade das tabelas nem bypass de RLS. O banco autoriza administradores por `private.admin_users`.
- `neon/migrations/` reutiliza o modelo existente. `neon/seed.sql` cadastra somente categorias, atributos e conteúdo da marca, sem produtos fictícios. Os scripts `neon-project.mjs`, `neon-migrate.mjs` e `neon-configure.mjs` são restritos ao projeto CULT FOUR; usam a CLI com perfil limitado ao projeto.
- Cadastro público e provedor social padrão bloqueados. Sessão em cookie HttpOnly, Secure e SameSite=Strict; escrita exige origem autorizada, sessão validada no Neon e permissão no banco.
- Os dois buckets são privados. A API libera imagens de produtos publicados; arquivar retira o acesso público imediatamente. Imagens são WebP de até 10 MB, com limite de corpo também aplicado no servidor.
- A credencial inicial do administrador está criptografada pelo Windows em `.local/cult-four-admin.dpapi`. No mesmo usuário do Windows, `npm run admin:credentials` mostra os dados no seu terminal. Não publique nem envie essa saída ao chat. Nenhuma senha existente foi redefinida.
- Validação: `npm run test:unit`, `npm run test:e2e`, `npm run test:api-browser`, `npm run typecheck`, `npm run build`, `npm run build:functions` e `npm run test:edge`. O teste de interface da API usa PostgreSQL/PGlite e Auth/Storage controlados. O teste edge executa a API compilada em workerd e verifica autenticação, bloqueio de redirects e acesso anônimo. `npm run test:neon` usa serviços Neon reais com dados descartáveis e exige a configuração privada em `.local/`; não roda na CI.
- O runtime usa `fetch_redirect_error` para recusar redirecionamentos de autenticação. Mantenha essa opção ao alterar a data de compatibilidade do Cloudflare.

A vitrine e o admin públicos estão em https://colt4.pages.dev e https://colt4.pages.dev/admin. Catálogo conectado vazio permanece vazio; arara e looks só usam camisetas compatíveis cadastradas. O adaptador Supabase local e seus testes foram preservados para os dados existentes.

## Executar

Node 22.20.0 fixado em `.node-version` para o Pages (mínimo compatível: 22.12). `npm ci` e `npm run dev` → http://127.0.0.1:5173. No PowerShell, use `npm.cmd` se necessário.

Sem variáveis de backend em `.env.example`, a vitrine usa **3 produtos demo** e o admin oferece apenas prévia de leitura. Configuração parcial gera erro; conexão real nunca recorre silenciosamente a mocks.

Para persistência **local**, com Docker iniciado:

```sh
npm run db:start
npm run db:env
```

`db:env` cria `.env.local` só com URL e chave publicável, sem sobrescrever arquivo existente. Reinicie o Vite. Defina `LOCAL_ADMIN_EMAIL` e `LOCAL_ADMIN_PASSWORD` (12+ caracteres) no terminal e execute `npm run local:admin`; o helper cria administrador **somente no localhost**. Entre em `/admin`. Não há signup público.

`npm run db:stop` para somente o stack `colt4`, preservando volumes. `npx supabase db reset` recria **o banco local**, aplicando migrations e seed; apaga seus dados locais. Não use o seed ilustrativo em produção.

## Modelo e operação

- `src/domain/`: contratos, validação, apresentação e pedido em centavos BRL. São 7 tabelas com constraints, índices, ciclos, atributos e RLS. O seed Neon não contém produtos; o seed Supabase local contém 3 camisetas ilustrativas.
- Admin: categorias/campos, produtos, variantes/estoque, imagens/ordem, publicação, conteúdo JSON e configurações. Campos dependem da categoria e do escopo. Arquive produtos antes de alterar suas definições.
- Imagens: múltiplas, JPG/PNG/WebP até 10 MB; conversão no navegador para WebP até 2048 px. No Neon, publicar copia para o bucket privado `catalog-public`; a API controla leitura e prévia. Arquivar primeiro oculta os registros e depois remove cópias. Falhas de publicação têm compensação. O adaptador Supabase legado mantém URLs assinadas para rascunhos. Mídia já baixada não pode ser recolhida.
- Para experiência imersiva: categoria `camisetas`, cor `preto`, `imersivo=true`, modelagem regular/oversized/cropped e imagens ordenadas em frente (0), costas (1), look (2). Outros produtos aparecem apenas no catálogo/detalhes. A vitrine não inventa camisetas para preencher a arara.
- WhatsApp é configurável; sem número, há prévia sem envio. Variante, quantidade, preço e estoque são verificados; nenhum estoque é reservado e não existe checkout.
- A vitrine consulta sem identidade administrativa, mesmo com o proprietário logado. No Neon, a API valida a sessão e RLS consulta a lista privada de administradores. O adaptador Supabase legado usa `getUser` e `app_metadata.role=admin`. Build recusa chaves secretas em `VITE_*`.

## Verificar

`npm run typecheck` · `npm run test:unit` · `npm run test:e2e` · `npm run build`.
Instale Chromium com `npx playwright install chromium` ou defina `CHROMIUM_PATH`.
Com stack local: `npm run db:status`, `npm run test:integration` e `npm run test:live` (usuários/dados temporários com limpeza). Testes SQL usam PostgreSQL/PGlite com papéis reais; integração e navegador usam Auth/REST/Storage Supabase reais. Capturas em `.local/`. CI em `.github/workflows/ci.yml`; `test:live` fecha o servidor Vite após sucesso ou falha para liberar o job.

Validação da migração: 26 testes unitários/SQL, 12 de regressão/demo, 2 fluxos de navegador da nova API, 3 integrações e 2 fluxos legados com Supabase local, além de 2 testes com serviços Neon remotos reais. Typecheck e builds de frontend/Functions aprovados. Os testes remotos usam e removem dados temporários.

Homologação em `colt4.pages.dev`: login/logout administrativo, categorias/campos, produtos, variantes/estoque, upload, publicação, arquivamento, mídia privada e bloqueio de visitante/usuário comum/origem externa. Arara, frente/costas, autoplay e lente verificados em 375/768/1440 px. WhatsApp permanece demonstrativo. Dados temporários removidos; o catálogo aguarda produtos reais. Cloudflare Pages e Neon permanecem nos planos gratuitos.

Limitações visuais da OP-001 e prompts das imagens continuam em [public/assets/README.md](public/assets/README.md): wordmark substituível, fotografias ilustrativas e projeção/refração aproximadas.
