# CULT FOUR — OP-002

React/TypeScript/Vite/Tailwind. Vitrine OP-001 preservada; administração lazy em `/admin`, com partes MIT de [Shadcn Admin](https://github.com/satnaing/shadcn-admin). Licença e fontes em `licenses/`.

## Executar

Node 22.12+. `npm ci` e `npm run dev` → http://127.0.0.1:5173. No PowerShell, use `npm.cmd` se necessário.

Sem as duas variáveis de `.env.example`, a vitrine usa **3 produtos demo** e o admin oferece apenas prévia de leitura. Configuração parcial gera erro; conexão real nunca recorre silenciosamente a mocks.

Para persistência **local**, com Docker iniciado:

```sh
npm run db:start
npm run db:env
```

`db:env` cria `.env.local` só com URL e chave publicável, sem sobrescrever arquivo existente. Reinicie o Vite. Defina `LOCAL_ADMIN_EMAIL` e `LOCAL_ADMIN_PASSWORD` (12+ caracteres) no terminal e execute `npm run local:admin`; o helper cria administrador **somente no localhost**. Entre em `/admin`. Não há signup público.

`npm run db:stop` para somente o stack `colt4`, preservando volumes. `npx supabase db reset` recria **o banco local**, aplicando migrations e seed; apaga seus dados locais. Não use o seed ilustrativo em produção.

## Modelo e operação

- `src/domain/`: contratos, validação, apresentação e pedido em centavos BRL. `supabase/migrations/`: 7 tabelas, constraints, índices, ciclos, atributos e RLS. Seed: 9 categorias e somente 3 camisetas.
- Admin: categorias/campos, produtos, variantes/estoque, imagens/ordem, publicação, conteúdo JSON e configurações. Campos dependem da categoria e do escopo. Arquive produtos antes de alterar suas definições.
- Imagens: múltiplas, JPG/PNG/WebP até 10 MB; conversão no navegador para WebP até 2048 px. Sempre entram no bucket privado. Publicar copia mídia autorizada para o bucket público; arquivar remove objetos públicos antes de ocultar o produto. Falhas de publicação têm compensação. URLs privadas assinadas duram 60 s; mídia já baixada não pode ser recolhida.
- Para experiência imersiva: categoria `camisetas`, cor `preto`, `imersivo=true`, modelagem regular/oversized/cropped e imagens ordenadas em frente (0), costas (1), look (2). Outros produtos aparecem apenas no catálogo/detalhes. A vitrine não inventa camisetas para preencher a arara.
- WhatsApp é configurável; sem número, há prévia sem envio. Variante, quantidade, preço e estoque são verificados; nenhum estoque é reservado e não existe checkout.
- A vitrine consulta como `anon`, mesmo com o proprietário logado. Admin verifica `getUser`; RLS usa `app_metadata.role=admin`, nunca `user_metadata`. Alterações nas claims requerem renovar a sessão; JWTs existentes permanecem válidos até expirar. Build recusa chaves secretas em `VITE_*`.

## Verificar

`npm run typecheck` · `npm run test:unit` · `npm run test:e2e` · `npm run build`.
Instale Chromium com `npx playwright install chromium` ou defina `CHROMIUM_PATH`.
Com stack local: `npm run db:status`, `npm run test:integration` e `npm run test:live` (usuários/dados temporários com limpeza). Testes SQL usam PostgreSQL/PGlite com papéis reais; integração e navegador usam Auth/REST/Storage Supabase reais. Capturas em `.local/`. CI em `.github/workflows/ci.yml`, ainda não disparada no GitHub.

Validação executada: 16 testes unitários/SQL, 3 integrações reais, 9 testes de regressão/demo (incluem os 7 originais) e 2 fluxos de navegador com backend real. Typecheck e build aprovados. Stack local parado após QA, com volumes preservados; reinicie com `npm run db:start`.

Entrega local na branch `feat/admin-database`, base `d1a7661`. Nenhum projeto remoto foi provisionado ou validado, sem push/deploy. Para futura conexão remota: projeto Supabase Free autorizado, migrations sem seed comercial, signup desabilitado no Auth, administrador atribuído pelo servidor e URL/chave publicável em `.env.local`. Não coloque chaves privadas no frontend.

Limitações visuais da OP-001 e prompts das imagens continuam em [public/assets/README.md](public/assets/README.md): wordmark substituível, fotografias ilustrativas e projeção/refração aproximadas.
