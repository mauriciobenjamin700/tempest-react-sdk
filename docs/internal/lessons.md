# Lições medidas

Cada item é um defeito real que já custou tempo aqui, com o número e o método ao
lado. Leia antes de confiar numa medição, num gate ou numa afirmação da doc.

## Medição

- **Medir o ganho de um empacotamento não é medir o contrato dele.** O #320 mediu
  bytes em quatro bundlers e computed styles de 37 seletores — e não mediu se o
  pacote **ainda importava**. Cada `*.module.js` passou a importar uma folha, e
  `.css` não é formato que o Node carregue: o smoke do release morria em
  `ERR_UNKNOWN_FILE_EXTENSION` (126 módulos ESM e 126 CJS). Ao mudar o que o build
  **emite**, a pergunta do gate não é "ficou menor?", é "quem ainda consegue
  carregar isto?".
- **"Nada muda" em ferramenta X é afirmação testável, e o teste roda no pacote
  instalado.** A doc da 0.63.0 dizia que no Vitest nada mudava porque "o Vite
  processa o CSS" — verdade para `src/`, que é o que a suíte do SDK testa, e falso
  para `node_modules`, que o Vitest entrega ao Node (#397: 19 de 37 arquivos de
  teste quebrados num consumidor). O guard é `scripts/smoke-vitest.sh` sobre o
  tarball; cada caminho de consumo (bundler, Node cru, Vitest) tem o seu.
- **`sideEffects` só existe se a resolução passar por `node_modules`.** Os checks
  de `size-limit` importam `./dist/...` por caminho, então o esbuild nunca lê
  aquele campo: `{ cn }` mediu 25,19 kB ali e **436 B** num app instalado.
  Quando um número salta de forma implausível, reproduza num app instalado antes
  de mexer no limite.
- **Número escrito em prosa não tem guard — até alguém escrever um.** Auditadas
  depois da 0.64.0, as páginas afirmavam **três** contagens diferentes de
  componentes (104 em `theme`, ~150 em `styles`, 131 no snapshot) para um repo com
  **129**, e o README publicava doze números de bundle de uma release antiga, com
  o teto do barrel errado em mais de 20 kB. Nada podia contradizê-los: os guards
  de doc aferem estrutura (mirror, nav, âncora, exemplo que compila), e nenhum lê
  uma frase. `test/docs-counts.test.ts` fecha isso — cada contagem é medida no
  repo e comparada com as frases que a afirmam.

- **Scraping por regex é uma medição que só parece uma medição.** A primeira
  versão daquele guard contava as chaves do `aliases.ts` com
  `/"[a-z0-9-]+":/` e devolvia **229**; o registry tem **258**, que é o que
  `npm run gen:icons` imprime e o que o cabeçalho do próprio arquivo gerado diz.
  Eu quase publiquei 229 no README como "correção" de um 257 que estava errado
  por um. O guard passou a **importar** `iconNames` e `iconAliases` em vez de
  raspar o texto: quando existe a fonte, contar o arquivo é adivinhar com mais
  passos.

- **Brotli não serve de teto para entrada grande (#778).** Sobre os ~630 kB do
  barrel, uma letra trocada numa string move o brotli 11 de 0 a +376 B, e renomear
  uma propriedade de −18 a +361 B, com 0 B minificado e no máximo 17 B gzip
  (`node scripts/size-noise.mjs dist/tempest-react-sdk.js`, 05/12/2026). O teto do
  barrel subia em quase todo PR por isso. Os tetos do barrel passaram a medir bytes
  minificados; a tabela está em [`architecture.md`](./architecture.md#budgets-de-tamanho).
- **Contagem publicada precisa do método junto.** "543 exports" não reproduz:
  contar `export` no `.d.ts` dá ~1250. Só `Object.keys(await import(dist))` bate.
- **Taxa medida por amostragem vai com o N declarado**, e num N onde ela é
  estável. Contagem exata só para o que é determinístico.
- **Medição de contraste tem de desligar `transition`.** Trocar o tema e ler
  `getComputedStyle` logo depois amostra a animação: o mesmo ícone do
  `VideoPlayer` deu 7,32 e depois 2,33 — e 2,33 parece exatamente um defeito real.
- **Vite guarda o CSS do SDK em `node_modules/.vite`, e `vite preview` guarda o
  `index.html`.** Ao validar CSS na gallery, limpe
  `examples/gallery/{node_modules/.vite,dist}`, rebuilde, **reinicie o preview** e
  confira o nome do `assets/index-*.css` que a página carregou.

## Browser: o que a API promete ≠ o que ela emite

- **`requestVideoFrameCallback` não dispara em seek pausado** — só durante
  reprodução (Chromium, 04/09/2026). Antes de esperar um sinal do browser, meça
  se aquele estado o emite.
- **`canvas.captureStream(fps)` não sintetiza frames**; emite quando o canvas
  muda. Um asset que pintava uma cor por segundo produziu vídeo de ~1 fps, e a
  falha parecia bug do código sob teste.
- **`MediaRecorder` nem sempre omite a duração**: o Chromium escreve duração para
  gravação finalizada num único `stop()` (3.000197 s para 3 s de canvas).
  Afirmação sobre bug de browser envelhece — escreva o navegador, a data e o
  valor medido ao lado dela.
- **Toque não dispara `contextmenu`.** Medido em Chrome com emulação (Pixel 7 e
  iPhone 13): um hold de 900 ms produz `pointerdown`, `touchstart`, `pointerup`,
  `touchend`, `click` — e nenhum `contextmenu`.
- **`getBoundingClientRect` reporta a caixa transformada.** Um menu que entra com
  `scale(0.96)` mede 4% menor, e um clamp baseado nele deixa o menu crescido
  transbordar. Para geometria de layout, use `offsetWidth`/`offsetHeight`.
- **`Portal` monta num efeito**, renderizando `null` no primeiro passe: um
  `useLayoutEffect` disparado pela abertura lê um ref vazio. O nó entra por
  **callback ref em estado**.
- **Foco programático casa com `:focus-visible`** no Chrome mesmo vindo de toque.
- **Painel em portal perde o que herdava do componente.** Em `body`, a lista do
  `Combobox` herdou a fonte do documento e as opções saíram em `"Times New Roman"`
  (medido em Chrome, 22/09/2026). O jsdom não calcula CSS, então só o browser ou
  `test/portal-inheritance.test.ts` (que lê as folhas) veem isso. Ao pôr um painel
  em portal, compare o estilo computado fluxo × portal nos dois temas.
- **Portal tira o painel da ordem de `Tab`.** Ele vai para o fim do `body`, e o
  `Tab` a partir do gatilho aberto pula o conteúdo. Painel com focável usa
  `usePortalTabOrder`; menu com foco gerenciado (`DropdownMenu`) resolve sozinho.
- **Dois listeners no `window` não se enxergam.** `defaultPrevented` só resolve
  quem trata a tecla no elemento, porque o delegado do React roda antes do
  `window`. Entre camadas que escutam no `window`, a ordem é a de registro, e
  por isso `Escape` passa pela pilha de `escape-layer.ts`.

## Quando a doc é o bug

- **Uma frase da doc pode ser o bug — e a correção dela também.** A doc do `http/`
  afirmava que o Vite substitui `process.env.NODE_ENV`; a #301 trocou por "não
  substitui"; medido em 07/09/2026 num app de sondagem (tarball e link `file:`,
  lendo o módulo que o dev server serviu), **o Vite substitui** — 5.4.21, 6.4.3,
  7.3.6 e 8.2.2. A crença errada sobreviveu porque a expressão não é substituída
  no **console do browser**, que é onde é natural ir conferir. Quando a doc
  explica *por que* um mecanismo funciona, essa explicação é afirmação testável.
- **Aviso na doc é falta de superfície.** Regra que a doc manda o consumidor
  implementar é regra que a lib deveria implementar: cada app a implementa um
  pouco diferente e ninguém descobre até o incidente. Foi assim que nasceu o
  `/node-css-loader`.
- **Merge de duas branches que editam a mesma seção engole delimitador.** Juntar
  duas seções em `docs/styles.md` comeu a fence de uma admonition e todo heading
  virou código; o `mkdocs --strict` passou verde. Ao resolver conflito em
  markdown, confira delimitador (``` , `!!!`, tabela) na junção, não só o texto.

## Dados e geometria

- **Dataset unido por nome sempre drifta; una por id estável.** Os arquivos de
  `br/` vinham de duas safras do IBGE comparadas por nome: 44 renomeações depois,
  o seletor oferecia município que o geocoder não achava — sem erro, só resposta
  vazia. O nome é rótulo, não chave.
- **Malha simplificada demais mente sobre conter um ponto.** `qualidade=minima`
  desenha o Rio com 35 vértices e o Centro cai **fora**. Tolerância fixa apaga
  município pequeno inteiro — limite-a a uma fração da diagonal do próprio anel.
- **Lacuna de dado se declara, não se absorve.** O gerador falha quando aparece
  caso não declarado, e o pacote expõe a lista (`pendingGeometryIds()`).

## Código gerado e dependência externa

- **Edit à mão em árvore vendorizada tem data de validade.** O `_topK` do
  `src/vision/` ganhou memoização (65× medido) dentro do arquivo que diz "do not
  hand-edit"; o primeiro `npm run vendor:vision` apagou tudo, e o único aviso foi
  um teste do repo falhando. Melhoria em código vendorizado sobe para o upstream
  e volta pelo vendor.
- **Bump de `lucide-react` renomeia ícone, e o canônico de ontem vira alias.** Na
  1.41, `trash-2` virou alias de `trash`. Ao escolher slug para exemplo de teste,
  prefira um que o mapa de aliases não menciona. Regenerar o registry é parte do
  bump, não follow-up.
- **Script de pós-build que lê saída do bundler falha alto, não pula.** O
  `overrides.rolldown` passou sete semanas segurando o `vite` porque "o rolldown
  quebrava o CSS". Não quebrava: o 1.2.15 só trocou o comentário `//#region <id>`
  por `// <id>`, e três scripts que recuperavam a fonte do `*.module.js` por esse
  comentário faziam `continue` quando não achavam — o CSS de todo componente caiu
  no `core.css` e só o `size-limit` notou. Comentário, nome de arquivo e formato do
  chunk são saída, não contrato: quem depende deles lança erro nomeando o que
  esperava (`scripts/css-module-source.mjs`), e bisseção de versão vem com o diff do
  `dist/` entre a última boa e a primeira ruim antes de virar override.

## A matriz de Node vê o que a máquina local não vê

- **`instanceof Blob` reprova no Node 22 e passa no 24.** `Response.blob()`
  devolve o `Blob` do `node:buffer` (undici), e o ambiente jsdom instala o seu
  próprio global — duas classes distintas, então `toBeInstanceOf(Blob)` falha num
  objeto que é Blob por qualquer outra medida. Medido em 18/09/2026: os mesmos
  testes do #338 passaram em `v24.15.0` e falharam em `v22.23.2`
  (`expected Blob { size: 10, type: 'image/jpeg' } to be an instance of Blob`),
  e um helper que decidia por `instanceof` devolveu `Uint8Array []` na sequência.
  Ao asserir sobre valor que atravessa a fronteira `fetch`/DOM, **cheque a
  superfície** (`typeof value.arrayBuffer === "function"`), não a classe.
- **Reproduzir é uma linha:** `PATH="$HOME/.nvm/versions/node/v22.23.2/bin:$PATH"
  npx vitest run <arquivo>`. A CI roda `verify` em 22 **e** 24; rodar só a versão
  local transforma metade da matriz em surpresa depois do push.

## Git e ferramentas

- **O prettier do lint-staged reescreve marcador de conflito.** Um merge commitado
  com conflito não resolvido no `CHANGELOG.md` saiu com `\=======` e
  `> > > > > > > origin/…` (citação): um grep por `^<<<<<<<` não acha o resto.
  Resolva o conflito **antes** do commit e, na dúvida, procure também pelas formas
  reescritas: `git grep -nE "^(<<<<<<<|=======$|>>>>>>>)|\\\\=======|> > > > > > >"`.
- **PRs que sobem o mesmo teto do `size-limit` somam.** Três PRs de overlay passavam
  sozinhos e, juntos, estouravam o teto CJS depois do segundo merge. Quando vários
  PRs tocam a mesma linha do `.size-limit.checks.json`, meça a soma e use o mesmo
  valor em todos: a mudança idêntica entra sem conflito.

- **O heap do `vite build` já estava no limite antes de reprovar.** O teto era
  `--max-old-space-size=6144` desde os ícones por slug. Na 0.67.0 o build passava 3
  de 3 vezes, com pico de RSS de ~7,8 GB. Somados os sete PRs da 0.68.0, abortava
  com `JavaScript heap out of memory`, e um PR sozinho já passava só 2 de 6 vezes.
  Nenhum PR regrediu nada (+0,6% de pico): a folga tinha acabado. Com 8192, o build
  somado passa com pico de RSS de 7 822 556 kB em 25 s, medido com
  `/usr/bin/time -v node --max-old-space-size=8192 ./node_modules/vite/bin/vite.js build`.
  Build que falha "às vezes" por memória está no limite, não flaky: meça o pico
  antes de rodar de novo.
- **O heap do build escalava com o número de núcleos, não com o código (#387).** O
  culpado era o rollup de tipos: o `unplugin-dts` roda um `Extractor.invoke` por
  entrada com `os.availableParallelism()` vagas, e os 12 programas TypeScript ficavam
  vivos ao mesmo tempo. Forçar a concorrência a 1 derrubou o pico de 7,8 GB para
  3,1 GB sem mudar uma linha de saída; o conserto definitivo foi um `CompilerState`
  compartilhado no `vite.config.ts` (3,5 GB, 16 s, passa com 2048 MB). Para isolar
  memória de build, desligue uma etapa por vez (`dts` fora: 1,3 GB; `bundleTypes: false`:
  2,7 GB; sem sourcemap ou sem a entrada `icons`: ~7 GB) antes de subir o teto.
- **O `release.sh` validava só o último passo (achado na 0.69.0).** Os passos iam
  num subshell com `set -e` dentro de `if ! ( ... )`, e o bash ignora `set -e` em
  contexto testado por `if`: typecheck, lint, testes e build rodavam, mas só o exit
  do `npm pack --dry-run` decidia. A 0.69.0 saiu do dry-run "validada" com
  `docs-counts` vermelho. Repro:
  `bash -c 'if ! ( set -e; false; echo ran ); then echo gated; else echo NOT; fi'`
  imprime `ran` e `NOT`. Gate em shell encadeia com `&&`; `set -e` não serve dentro
  de `if`, `while`, `&&` ou `||`.

## CSS modules: o teste aceita qualquer chave

- **No Vitest, toda chave de CSS module existe.** Sem `test.css.include`, o Vitest
  não processa o CSS e devolve a própria chave para qualquer acesso:
  `styles.connector`, sem regra nenhuma, vira a classe `"connector"`. O build publica
  só as chaves em camelCase (`localsConvention: "camelCaseOnly"`), e a grafia crua
  some — `.marker-primary` vira `markerPrimary`, `.size2xl` vira `size2Xl`. Resultado
  (#405): o marcador do `Timeline` saiu transparente e o `Modal size="2xl"` sem teto de largura
  por várias releases, com teste verde asserindo `toContain("size2xl")`. Ligar
  o processamento de CSS na suíte não é a saída barata: com
  `include: [/\.module\.css$/]` o jsdom passa a aplicar `pointer-events: none` dos
  inputs visualmente escondidos e 14 testes de clique quebram (os outros 2 dos 16 vermelhos eram o próprio defeito do `Modal`). O guard mora no
  `dist/` (`scripts/check-dist-guards.mjs`, seção de chaves de CSS module), que é
  onde a chave real existe. Ao nomear regra cuja chave sai por conversão, escreva a
  regra já na grafia publicada (`.size2Xl`), para fonte e chave lerem igual.

## Guards que já salvaram

- `test/docs-anchors.test.ts` pegou heading virando código depois de um merge.
- O guard de exemplos de doc reprovou um exemplo com `deleted: true` e revelou
  que `ChatMessage.body` não podia ser obrigatório.
- A varredura de `noUncheckedIndexedAccess` achou paleta vazia em
  `quantizeScale`/`thresholdScale`.
- O smoke do release barrou a 0.63.0 quando o pacote deixou de importar em Node.

## Precedência e wrappers

**Precedência de opção morre no wrapper.** A correção da #302 quase nasceu
inerte: a regra respeitava `validation` como override, e o `useDescribeApiError`
**sempre** passa `validation` — o ramo nunca rodaria em componente nenhum. Ao
adicionar condição sobre uma opção, confira o que os wrappers do próprio SDK
passam por default, não só o que a função pura aceita.

## Guard que depende do `dist/` mente nos dois sentidos

**O guard de exemplos só checa o subpath que está no `ENTRIES`.** O `/speech` e o
`/neural` não estavam. Com `dist/` buildado, o import caía no `.d.ts` do próprio
pacote e o exemplo era checado. Sem `dist/`, o import virava "cannot find module",
o filtro de fragmento descartava, e tudo dali virava `any`. Resultado: na máquina
de quem escreve (com `dist/`) o exemplo passava; no `release-pack`, que roda a
suíte **antes** do build, ele reprovou com um TS2322 que só o `any` produzia, e
parou a v0.97.0 antes do `npm publish`. Os exemplos do `/speech` nunca tinham sido
checados contra o código-fonte. Hoje `docs example entries` reprova subpath com
`types` no `exports` que falte no `ENTRIES`. Ao rodar um guard de doc localmente,
rode também com `dist/` fora do caminho.

**Nome que vem de outra seção era `any` (#769).** O guard compila cada bloco
sozinho, e um bloco que usava o `store` criado na seção anterior via `store` como
nome não declarado (TS2304) — ou, importado de `./store`, como módulo inexistente
(TS2307) —, ambos no filtro de fragmento. `store.save(...)`, método que o
`OfflineStore` nunca teve, passava. Logando o filtro em vez de descartá-lo (05/12/2026):
dos 935 blocos compilados, 169 tinham nome não declarado e 194 import local sem
resolução. Hoje o guard liga cada bloco ao bloco anterior mais próximo da mesma página
que declara o nome (`linkPageBlocks`): 214 blocos ganharam ligação, os diagnósticos
filtrados caíram de 753 para 501, e apareceu um defeito real — `usePaginatedQuery` e
`useCursorQuery` documentados com `api.get(path, { params })` não compilavam, porque
`OffsetParams`/`CursorParams` eram interfaces sem index signature. O que sobra no filtro
é nome que nenhuma seção declara (o `App` do leitor, o `toast` do kit de UI dele).

**Exemplo de JSDoc não tem `import`, então o filtro do site não serve (#874).** Os
`@example` de `src/` são escritos no escopo do símbolo documentado: com o critério do
site ("bloco com `import` é programa"), quase nenhum seria compilado. O
`test/jsdoc-examples.test.ts` decide pelo parser (bloco que não parseia como módulo é
fragmento, numa lista explícita que só encolhe) e acrescenta a cada bloco o `import` de
todo nome que ele usa e o SDK ou o `react` exportam. Duas armadilhas apareceram ao fazer
isso: **nome do leitor que colide com export ou global** (`LoginForm`, `pixPayload`,
`data`, `open`, `status`, `screen`, `origin`) vira o símbolo errado em vez de fragmento —
a correção é declarar o nome no exemplo, que fica mais completo; e **prosa depois do
exemplo** sem tag nova no meio é parte do `@example` para o editor, que a mostra como
código no hover. Medido em 06/12/2026: 472 exemplos, 17 erros de tipo em 15 deles, um
defeito real de API (`deepMerge` tipava `source` como `Partial<T>` e recusava o merge
aninhado), 6 parágrafos dentro de `@example`, 2 fragmentos restantes.
