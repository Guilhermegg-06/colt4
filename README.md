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
- Validação: `npm run test:unit`, `npm run test:e2e`, `npm run test:api-browser`, `npm run typecheck`, `npm run build`, `npm run build:functions` e `npm run test:edge`. O teste de interface da API usa PostgreSQL/PGlite e Auth/Storage controlados. O teste edge executa a API compilada em workerd e verifica autenticação, bloqueio de redirects e acesso anônimo. `npm run test:neon` cria uma branch Neon temporária no projeto CULT FOUR, testa banco/Auth/Storage reais isolados e remove a branch ao terminar. Exige o perfil limitado ao projeto e configuração privada em `.local/`; não roda na CI nem grava QA na produção.
- O runtime usa `fetch_redirect_error` para recusar redirecionamentos de autenticação. Mantenha essa opção ao alterar a data de compatibilidade do Cloudflare.

A vitrine e o admin públicos estão em https://colt4.pages.dev e https://colt4.pages.dev/admin. Catálogo conectado vazio permanece vazio. A arara aceita vestuário compatível; looks e editorial podem exibir acessórios. O adaptador Supabase local e seus testes foram preservados para os dados existentes.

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
- Exposição: `site_content.storefront_display` guarda slots ordenados com IDs de produto/mídia e posição focal. Arara até 10, looks/editorial até 8 cada. Seleções vazias são respeitadas; a vitrine não preenche lacunas com fotos demonstrativas. Catálogo normal mantém todos os produtos publicados. A API valida referências e impede apagar uma foto ainda selecionada.
- WhatsApp tem fonte única em Configurações da loja. O número oficial foi aplicado uma vez, sem alterar as demais configurações. `scripts/configure-whatsapp.mjs` não participa do build e recusa sobrescrever um número futuro diferente. Sem número ou em demo, há prévia sem contato real.
- O carrinho usa `cult_four_cart_v1`, sincroniza abas e persiste apenas itens. Dados do cliente ficam na memória. A finalização reconsulta preços/estoque e bloqueia mudanças até revisão. Abrir WhatsApp mantém os itens; nenhum estoque é reservado e não existe pagamento online.
- A vitrine consulta sem identidade administrativa, mesmo com o proprietário logado. No Neon, a API valida a sessão e RLS consulta a lista privada de administradores. O adaptador Supabase legado usa `getUser` e `app_metadata.role=admin`. Build recusa chaves secretas em `VITE_*`.

## Verificar

`npm run typecheck` · `npm run test:unit` · `npm run test:e2e` · `npm run build`.
Instale Chromium com `npx playwright install chromium` ou defina `CHROMIUM_PATH`.
Com stack local: `npm run db:status`, `npm run test:integration` e `npm run test:live` (usuários/dados temporários com limpeza). Testes SQL usam PostgreSQL/PGlite com papéis reais; integração e navegador usam Auth/REST/Storage Supabase reais. Capturas em `.local/`. CI em `.github/workflows/ci.yml`; `test:live` fecha o servidor Vite após sucesso ou falha para liberar o job.

## Uso da vitrine e do carrinho

1. Salve o produto, abra **Variantes e imagens**, cadastre estoque, envie as fotos e publique.
2. Em **Exibição na vitrine**, inclua o produto na seção desejada, selecione fotos pelas miniaturas e ajuste o enquadramento. A arara exige frente e costas diferentes. Use **Salvar/publicar vitrine**; novas fotos de produto publicado são publicadas antes da troca.
3. Em **Conteúdo → Vitrine**, reordene pelos botões, troque fotos ou retire posições. Retirar da seção não arquiva o produto; seleções vazias permanecem vazias. Para excluir uma foto selecionada, retire-a primeiro da vitrine.
4. O cliente escolhe variante e quantidade, adiciona à sacola e revisa os itens. **Finalizar compra → Validar pedido** consulta o catálogo novamente; alterações de preço exigem confirmação. Só **Comprar pelo WhatsApp** abre a mensagem preparada, sem enviá-la automaticamente. Frete e disponibilidade final são combinados com a loja.

A OP-005 é entregue na branch `feat/storefront-curation-cart`; publicação em produção depende de autorização específica. Cloudflare Pages e Neon permanecem nos planos gratuitos.

Validação OP-005: 36 testes unitários/SQL, 12 de regressão/demo, 4 fluxos de navegador da API, 3 integrações e 2 fluxos legados locais; mais 2 testes em serviços Neon reais isolados. Verificados 375/768/1440 px, troca de mídia, estados vazios, persistência entre abas, revisão de preço/estoque e link WhatsApp interceptado sem envio. A branch Neon temporária foi removida.

Limitações visuais da OP-001 e prompts das imagens continuam em [public/assets/README.md](public/assets/README.md): wordmark substituível, fotografias ilustrativas e projeção/refração aproximadas.
