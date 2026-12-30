# CLAUDE.md — tempest-react-sdk

SDK público da Tempest: componentes React, hooks e integrações reutilizáveis,
consumidos por todos os apps frontend Tempest.

Este arquivo é o **índice operacional**: o que vale em toda tarefa. O detalhe
longo mora em `docs/internal/` — **leia a página antes da tarefa
correspondente**, não improvise de memória. Padrões globais (template de PR
PT-BR, conventional commits, workaround do `gh pr edit`) vêm de
`~/.claude/CLAUDE.md` e continuam valendo.

| Antes de                                                                | Leia                                                                         |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| criar arquivo, módulo, export ou subpath; mexer em barrel; medir bundle | [`docs/internal/architecture.md`](./docs/internal/architecture.md)           |
| escrever código, teste, docstring ou CSS; validar pixel                 | [`docs/internal/conventions.md`](./docs/internal/conventions.md)             |
| abrir PR, mexer em release ou docs, cortar release                      | [`docs/internal/workflow.md`](./docs/internal/workflow.md)                   |
| propor algo que contraria uma decisão já tomada                         | [`docs/internal/decisions.md`](./docs/internal/decisions.md)                 |
| confiar num número, num gate ou numa frase da doc                       | [`docs/internal/lessons.md`](./docs/internal/lessons.md)                     |
| pegar uma issue                                                         | [`docs/internal/working-on-issues.md`](./docs/internal/working-on-issues.md) |

## As regras que valem sempre

1. **Meça antes de implementar.** Cinco das últimas oito issues estavam erradas
   sobre a própria causa, e em todas o defeito real era maior. Reproduza o número
   da issue antes de aceitar a explicação dela.
2. **Todo número publicado vem com o comando que o produziu** escrito ao lado.
   Número sem método não reproduz e vira folclore.
3. **Mudança que afeta pixel é validada em browser real** antes de ser reportada
   como concluída. Type-check e lint verificam código, não pixel. MCP
   indisponível: diga isso, não afirme que funciona.
4. **Doc bilíngue + CHANGELOG no mesmo commit** da mudança de superfície
   pública, comportamento, install, configuração ou versão.
5. **Aviso na doc é falta de superfície.** Regra de segurança que a doc manda o
   consumidor implementar é código que falta na lib.
6. **Um `git worktree` por tarefa**, de uma base limpa. `git fetch` e conferir a
   `main` antes de começar.
7. **Teste que fixa uma regressão se reescreve, não se apaga.** Quando a decisão
   é revista de propósito, inverta a asserção e escreva o porquê.
8. **Aspas duplas, tipagem total, JSDoc em inglês nos exports públicos, zero
   comentário inline explicativo.** PT-BR no resto da documentação.

## Stack

React 18/19 (peer) + TypeScript 6 · Vite 8 library mode + `vite-plugin-dts` ·
Vitest 4 + Testing Library + jsdom + fake-indexeddb · ESLint 10 +
typescript-eslint 8 + Prettier 3 · Husky 9 + lint-staged.

Peers obrigatórios: `react`, `react-dom` (`^18 || ^19`), `react-router`
(`^7 || ^8`) — os três carregam contexto React. Deps diretas:
`@tanstack/react-query`, `zod`, `zustand`, `dexie`, `react-hook-form`,
`lucide-react`, `fflate`. Peers opcionais por módulo: `recharts` (`/charts`),
`@tiptap/*` (`/editor`), `onnxruntime-web` (`/vision`,
`/tabular`, `/speech`), `vite` + `@vitejs/plugin-react` (`/vite`).

## Mapa do repositório

```text
src/            43 módulos de domínio (access, auth, br, components, forms, http,
                icons, offline, query, styles, theme, vision, webrtc, ws, …)
bin/            CLIs: create-tempest-app (scaffold) e tempest (doctor/lint/fix/gen)
loader/         loader de .css para Node cru, publicado como /node-css-loader
template/       scaffold Vite+React+TS · template-pwa/ o mesmo com service worker
docs/           site MkDocs bilíngue (publicado) + docs/internal/ (estas regras)
examples/gallery  app Vite real que consome o SDK via file:../..
test/           guards de superfície, docs, âncoras, paridade e scaffold
e2e/            Playwright sobre a gallery + baseline do axe
scripts/        release, changelog, gen-llms, docs-gallery, link-component-css, vendor
```

Fluxo de um componente: `src/components/<Nome>/` com `index.ts`, `<Nome>.tsx`,
`<Nome>.module.css` e `<Nome>.test.tsx` → re-export em
`src/components/index.ts` → doc em `docs/components/<grupo>.md` **e** `.en.md` →
seção na gallery (ou isenção escrita em `scripts/docs-gallery.mjs`).

## Gates que precisam passar

**`make check`** (`scripts/check.sh`, ~6 min medido em 26/10/2026, e2e incluso):
`npm ci` · ícones × lucide · `format:check` · `lint` · `typecheck` ·
`test:coverage` (pisos) · `build` · `size-limit` · `docs:gallery -- --check` ·
smokes do tarball (bundler + Node cru, Vitest do consumidor, CLI, `npm audit` do scaffold) · e2e da gallery
(Playwright + axe).
`SKIP_E2E=1` só para iterar. `make test-matrix` repete a suíte no node 22.

**Não existe CI** (26/10/2026 a suíte saiu, #521; 13/11/2026 saiu o resto). Regra
global: GitHub Actions só em repositório da org `7rc` — nenhum workflow, nenhum
`gh run rerun`/`gh workflow run`. O `make check` local é o gate de merge e o último
passo do `make release` antes do push. Publicar é `make release-tag`: build e smokes,
`npm publish` com a credencial npm local (sem provenance), tag e GitHub Release. O site
é `make docs-deploy` (build `--strict` em venv descartável → `gh-pages`). Guards:
`test/ci-policy.test.ts` e `test/release-workflow.test.ts`.

Além deles, cinco guards que reprovam o que o compilador não vê:
`test/public-surface.test.ts` (todo export de runtime está documentado),
`test/docs-guard.test.ts` (mirror `.en.md`, entrada no `nav`, e **todo exemplo de
código compila**), `test/docs-anchors.test.ts` (âncora interna viva),
`test/docs-counts.test.ts` (**toda contagem escrita em prosa bate com o repo**) e
`scripts/check-dist-guards.mjs` (rodado no `postbuild`).

**Gate de tag, não de PR.** Antes de cortar release que toque `auth`, `oauth`,
`access`, `http`, `sw`, `offline`, `webrtc` ou `ws`, rode a skill `security-audit`
em perfil `quick` sobre os módulos tocados. Custa ondas de agente, então não entra
no caminho de todo PR. O relatório sai em inglês, no formato da skill; a conversa
continua PT-BR.

## PR com `make check` local verde é mergeado

**Não peça confirmação para mergear.** PR deste repo — aberto por você ou por
agente — cujo `make check` passou **localmente, sobre o branch atualizado com a
`main`**, e que está `mergeable` é mergeado na hora com `gh pr merge <n> --merge`
(merge commit, o padrão do histórico). Esta seção é a autorização durável; não a
trate como algo a renovar a cada PR.

- **Verde é o `make check` inteiro**, não "os testes da área". Teste vermelho não
  se mergeia por "não é deste PR": rode de novo e abra issue para o intermitente.
- **Vários PRs paralelos: um por vez.** Cada merge move a `main`; o próximo recebe
  a `main` nova por **merge** (force-push é barrado) e roda o `make check` de novo.
  `CHANGELOG.md` se resolve concatenando por seção; budget do `size-limit` tocado
  por dois PRs se **remede** sobre a soma, a partir da última tag.
- **Mergear não é publicar.** Tag continua pedindo o pedido explícito de release.

## Armadilhas que mais custam

Detalhe e medição em [`lessons.md`](./docs/internal/lessons.md); estas são as que
mais voltam:

- **Toque não dispara `contextmenu`** — medido em Chrome com emulação de Pixel 7
  e iPhone 13.
- **`getBoundingClientRect` devolve a caixa transformada**; para geometria de
  layout use `offsetWidth`/`offsetHeight`.
- **`Portal` monta num efeito**: um `useLayoutEffect` disparado pela abertura lê
  um ref vazio. Use callback ref em estado.
- **`axe` no jsdom desliga `color-contrast`** — contraste só se verifica em
  browser real, com `transition` desligada.
- **`size-limit` importa por caminho**, então não lê `sideEffects`: um número
  implausível se confere num app instalado, não mexendo no limite.
- **`vite preview` e `node_modules/.vite` servem CSS velho** — limpe, rebuilde e
  reinicie antes de concluir que a mudança de CSS não funcionou.
- **`[Unreleased]` conflita N-1 vezes** quando N PRs o tocam: é concatenação, o
  que está na `main` primeiro.
- **Worktree novo não tem os hooks do husky** até o primeiro `npm ci`: commit feito
  antes disso não passa pelo lint-staged. Parou a v0.80.0 (`RELEASES.md` sem
  formatar); o `release.sh` hoje roda `npm ci` e formata sozinho.
- **Formulários de auth fora dos presets**: sempre usar `PasswordInput` (nunca
  `type` dependente de `value`), `autoCapitalize="none"` / `autoCorrect="off"` /
  `spellCheck={false}`, `authEmail()` (`.trim().toLowerCase()` antes de `z.email`),
  `authPassword()` (sem `max(10)` artificial; `bcrypt` = 72 bytes UTF-8), guarda
  síncrona por `useRef` além de `isSubmitting`, `describeApiError` /
  `applyApiFieldErrors` (nunca `detail.toUpperCase()`), e nunca enviar e-mail ou
  senha no path da URL. Tabela completa e checklist em
  [`docs/recipes/auth-flow.md`](./docs/recipes/auth-flow.md#armadilhas-comuns-em-formularios-de-auth).

## Estado atual (snapshot da v0.102.0 — `[Unreleased]` abre o ciclo 0.103.0)

- **npm**: <https://www.npmjs.com/package/tempest-react-sdk> — 134 tags publicadas
  (0.1.0 → 0.111.0); até a 0.82.0 com provenance via OIDC, depois publicadas da
  máquina do mantenedor, sem provenance. Histórico em `RELEASES.md`
  (gerado por `make releases-md`) e `CHANGELOG.md` — **não duplicar aqui**.
- **Superfície**: 43 módulos em `src/` (`ls -d src/*/`), 152 componentes
  (`ls -d src/components/*/`), 56 hooks `useX` no barrel de `hooks/`, 22 subpaths
  — os quatro aferidos por `test/docs-counts.test.ts`. Exports de runtime na
  raiz: **744 em 06/12/2026** (72 em `/br`, 21 em `/icons`); o método de
  contagem, e por que o `--import` não é opcional, está em
  [`architecture.md`](./docs/internal/architecture.md).
- **Testes**: 10642 em 821 arquivos, medido em 06/12/2026 (`npm run test:run`, com
  `dist/` buildado: o guard de exemplos da doc importa dele).
  Cobertura em 23/09/2026: 99,14% linhas / 98,26% statements / 99,39% funções /
  95,32% branches (`npx vitest run --coverage`); pisos do `test:coverage` em 99/98/99/95 — o
  node 22 mede ~0,02 pp abaixo do 24 em branches.
- **Empacotamento**: `dist/` com `preserveModules`; CSS por componente carregado
  pelo próprio componente (0.63.0); loader `/node-css-loader` para Node cru.
  Budgets do `size-limit` são por **fatia importada**.
- **Docs**: 122 páginas base (244 com as traduções `.en.md`) + `llms.txt` /
  `llms-full.txt`. Site MkDocs bilíngue no GitHub Pages; `docs/internal/` fica
  fora dele.
- **Demo vivo**: `examples/gallery`, app Vite com 72 seções consumindo o SDK via
  `file:../..`.

Os números acima envelhecem — quando divergirem do repo, o repo está certo e esta
seção está velha.

## Backlog

**Nas issues do GitHub**, não aqui: `gh issue list`. O que já saiu está no
`CHANGELOG.md`. Como uma issue é trabalhada — e por que ela costuma estar errada
sobre a própria causa — está em
[`working-on-issues.md`](./docs/internal/working-on-issues.md).

## Comandos chave

```bash
npm run dev            # vite build --watch
npm run test:run       # suíte inteira (~50 s)
npm run typecheck      # tsc -b --noEmit, cobre os testes
npm run lint
npm run format         # prettier --write .
npm run build          # ESM + CJS + d.ts + styles + guards de dist

npm run docs:llms                 # regenera llms.txt + llms-full.txt
npm run docs:gallery -- --check   # guard das capturas por seção
npx size-limit                    # budgets por fatia importada

make check                        # todo gate (~6 min): libera merge e release
SKIP_E2E=1 make check             # iteração rápida, sem o e2e da gallery
make test-matrix                  # a suíte também no node 22
make validate                     # subconjunto rápido, sem budgets/smokes/e2e
make release TAG=0.64.0           # branch + bump + validate + push + PR (sem tag)
make release-tag TAG=0.64.0       # depois do merge: build + smokes + npm publish + tag + Release
make docs-deploy                  # site da main na gh-pages (DRY_RUN=1 só builda)
make releases-check               # audita tag ↔ npm ↔ GitHub Release
```

Gallery: `cd examples/gallery && npm install && npm run dev`.

## Como retomar

1. `git fetch`, ler o último commit da `main` e o `CHANGELOG.md`.
2. `npm install && npm run build && npm run test:run` — sanidade.
3. `gh issue list` — próxima frente.
