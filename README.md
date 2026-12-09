# CULT FOUR

Vitrine local em React, TypeScript, Vite, Tailwind e Motion. Sem backend.

```sh
npm.cmd install
npm.cmd run dev
```

Abra http://127.0.0.1:5173. Requer Node 22.12+.

`npm run typecheck` · `npm run build` · `npm test`
Para os testes, instale Chromium com `npx playwright install chromium`, ou defina `CHROMIUM_PATH` para um executável existente.

- `src/data.ts`: exatamente três produtos mockados; dez cabides e oito looks reutilizam esses IDs.
- `src/config.ts`: logo oficial substituível e número de WhatsApp. Vazio mantém demonstração, sem enviar mensagens. Preços e disponibilidade são fictícios.
- Arara: hover, arraste horizontal, balanço e reação dos vizinhos. Clique/toque ou arraste para baixo para destacar; gire no detalhe para ver as costas. No celular, deslize a área vazia da arara para alcançar os demais cabides.
- Provador: setas, teclado, sequência, reprodução com pausa e gesto horizontal. Lente: mouse ou toque para revelar outro caimento.

Referências inspecionadas: [Clothing Rail Hero](https://profitize.com.br/build/componentes/clothing-rail-hero) e [Prega](https://profitize.com.br/build/landing-pages/prega). R1 ofereceu preview interativo; R2, vídeo público de 42s. Bundles não foram disponibilizados nesta sessão e não foram utilizados.

Diferenças: implementação própria com fotografias demonstrativas e projeção CSS 3D, sem simulação volumétrica do tecido; transições e refração aproximadas a partir dos previews. Prega foi adaptado para três camisetas, sem venda de calças/calçados, carrinho ou newsletter. Logo e fonte oficiais não fornecidos: wordmark textual provisório, Anton e DM Sans locais (licenças OFL incluídas nos pacotes).

QA: typecheck e build aprovados; sete testes Playwright aprovados, com capturas em `.local/mvp-*` e validação em 375/768/1440px. Cobertura: teclado, toque, movimento reduzido, frente/costas, arraste, lente e WhatsApp demo. Lighthouse local, build de produção, mobile simulado: desempenho 81, acessibilidade 100, LCP 2,2 s, CLS 0,011, TBT 670 ms. São medidas de laboratório, não de usuários reais. Imagens e prompts resumidos: [public/assets/README.md](public/assets/README.md).
