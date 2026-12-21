import { useEffect, useState } from "react";
import {
    Button,
    DataTable,
    Money,
    Sparkline,
    useAnnounce,
    type DataTableColumn,
    type DataTableRowKey,
    type DataTableSort,
} from "tempest-react-sdk";
import { Example } from "../Example";

type Row = { id: number; name: string; role: string; salary: number };

const rows: Row[] = [
    { id: 1, name: "Ana Lima", role: "Designer", salary: 850000 },
    { id: 2, name: "João Pedro", role: "Backend", salary: 920000 },
    { id: 3, name: "Marina Costa", role: "Produto", salary: 1010000 },
    { id: 4, name: "Carlos Souza", role: "Frontend", salary: 880000 },
    { id: 5, name: "Beatriz Rocha", role: "Data", salary: 940000 },
    { id: 6, name: "Diego Alves", role: "DevOps", salary: 990000 },
    { id: 7, name: "Fernanda Dias", role: "QA", salary: 760000 },
    { id: 8, name: "Rafael Melo", role: "Backend", salary: 970000 },
];

const columns = [
    { key: "name" as const, header: "Nome", sortable: true },
    { key: "role" as const, header: "Cargo", sortable: true },
    {
        key: "salary" as const,
        header: "Salário",
        align: "right" as const,
        sortable: true,
        render: (row: Row) => <Money cents={row.salary} />,
    },
];

/** Columns whose Nome and Salário cells can be edited in place. */
const editableColumns: DataTableColumn<Row>[] = [
    {
        key: "name",
        header: "Nome",
        editable: true,
        validate: (value) => (String(value).trim().length < 3 ? "Mínimo de 3 letras." : null),
    },
    { key: "role", header: "Cargo" },
    {
        key: "salary",
        header: "Salário",
        align: "right",
        editable: true,
        editorType: "number",
        render: (row) => <Money cents={row.salary} />,
        validate: (value) => (Number(value) <= 0 ? "Precisa ser positivo." : null),
    },
];

type Stage = {
    id: string;
    name: string;
    durationMs: number;
    accuracy: number;
    calls: number;
    history: number[];
};

const stages: Stage[] = [
    {
        id: "download",
        name: "Download do modelo",
        durationMs: 4321,
        accuracy: 1,
        calls: 12,
        history: [5200, 4800, 4400, 4321],
    },
    {
        id: "warmup",
        name: "Warm-up",
        durationMs: 812.4,
        accuracy: 0.998,
        calls: 1280,
        history: [900, 860, 840, 812],
    },
    {
        id: "inference",
        name: "Inferência",
        durationMs: 142.6,
        accuracy: 0.9874,
        calls: 1_240_000,
        history: [180, 160, 151, 143],
    },
    {
        id: "batch",
        name: "Lote noturno",
        durationMs: 3_725_000,
        accuracy: 0.912,
        calls: 31,
        history: [4_100_000, 3_900_000, 3_800_000, 3_725_000],
    },
];

/** Metric columns: no `render`, only a declarative `format` per numeric column. */
const stageColumns: DataTableColumn<Stage>[] = [
    { key: "name", header: "Etapa", sortable: true },
    { key: "durationMs", header: "Duração", format: "duration-ms", sortable: true },
    { key: "accuracy", header: "Acerto", format: "percent", sortable: true },
    { key: "calls", header: "Chamadas", format: "compact", sortable: true },
];

/** Rows the fake backend owns, so a page can be sliced out of them. */
const serverRows: Row[] = Array.from({ length: 23 }, (_, index) => ({
    id: index + 1,
    name: `Pessoa ${String(index + 1).padStart(2, "0")}`,
    role: ["Backend", "Frontend", "Data", "Produto"][index % 4] ?? "Backend",
    salary: 700000 + index * 13000,
}));

/**
 * A paginated endpoint, faked with a delay.
 *
 * Sorting and searching happen here, over the whole collection — which is the
 * entire point of the server mode: the browser only ever sees one page, so it
 * cannot answer either question itself.
 */
async function fetchPage(params: {
    page: number;
    pageSize: number;
    sort: DataTableSort<Row> | null;
    term: string;
}): Promise<{ items: Row[]; total: number }> {
    await new Promise((resolve) => setTimeout(resolve, 450));

    const term = params.term.trim().toLowerCase();
    let rowsForQuery = term
        ? serverRows.filter((row) => `${row.name} ${row.role}`.toLowerCase().includes(term))
        : serverRows;

    if (params.sort) {
        const { key, direction } = params.sort;
        const factor = direction === "asc" ? 1 : -1;
        rowsForQuery = [...rowsForQuery].sort((a, b) =>
            a[key] > b[key] ? factor : a[key] < b[key] ? -factor : 0,
        );
    }

    const start = (params.page - 1) * params.pageSize;
    return {
        items: rowsForQuery.slice(start, start + params.pageSize),
        total: rowsForQuery.length,
    };
}

export function DataTableSection() {
    const [editable, setEditable] = useState<Row[]>(rows.slice(0, 4));
    const announce = useAnnounce();

    const [page, setPage] = useState(1);
    const [size, setSize] = useState(5);
    const [sort, setSort] = useState<DataTableSort<Row> | null>(null);
    const [term, setTerm] = useState("");
    const [pageData, setPageData] = useState<{ items: Row[]; total: number }>({
        items: [],
        total: 0,
    });
    const [loading, setLoading] = useState(true);
    const [selected, setSelected] = useState<DataTableRowKey[]>([2]);
    const [adminSearch, setAdminSearch] = useState("");
    const [adminSort, setAdminSort] = useState<DataTableSort<Row> | null>({
        key: "salary",
        direction: "desc",
    });
    const [opened, setOpened] = useState<string | null>(null);

    /**
     * Refetch whenever the query changes, ignoring a response that lost the race.
     *
     * `usePaginatedQuery` does this for a real app; the gallery consumes no
     * backend, so the state is wired by hand to keep the example self-contained.
     */
    useEffect(() => {
        let current = true;
        setLoading(true);
        fetchPage({ page, pageSize: size, sort, term }).then((result) => {
            if (!current) return;
            setPageData(result);
            setLoading(false);
        });
        return () => {
            current = false;
        };
    }, [page, size, sort, term]);

    /**
     * Fake backend: slow, and it refuses the literal name "erro".
     *
     * Rejecting on a value you can type on purpose is the only way to actually see the
     * rollback plus the error state in a browser.
     */
    async function save({ row, key, value }: { row: Row; key: keyof Row; value: unknown }) {
        await new Promise((resolve) => setTimeout(resolve, 600));
        if (key === "name" && String(value).toLowerCase() === "erro") {
            throw new Error("O servidor recusou: nome reservado.");
        }
        setEditable((current) =>
            current.map((item) => (item.id === row.id ? { ...item, [key]: value } : item)),
        );
    }

    return (
        <section className="gallery-section" id="data-table">
            <h3>DataTable</h3>
            <p className="description">
                Tabela genérica e tipada com busca, ordenação por coluna, paginação e renderização
                customizada de células.
            </p>

            <Example
                title="DataTable com busca e paginação"
                note="Colunas ordenáveis, busca por nome/cargo e 5 linhas por página. A coluna de salário usa render com <Money />."
                code={`type Row = { id: number; name: string; role: string; salary: number };

<DataTable
  data={rows}
  columns={[
    { key: "name", header: "Nome", sortable: true },
    { key: "role", header: "Cargo", sortable: true },
    {
      key: "salary",
      header: "Salário",
      align: "right",
      sortable: true,
      render: (row) => <Money cents={row.salary} />,
    },
  ]}
  searchable
  searchKeys={["name", "role"]}
  pageSize={5}
/>`}
            >
                <DataTable<Row>
                    data={rows}
                    columns={columns}
                    searchable
                    searchKeys={["name", "role"]}
                    pageSize={5}
                />
            </Example>

            <Example
                id="data-table-selection"
                title="Seleção, ações por linha e cartões no celular"
                note='A coluna de checkbox e a de ações são da tabela, não de um campo da linha. O cabeçalho marca a página na tela (indeterminado quando é só parte). Busca e ordenação são controladas, e a busca ignora acento: digite "joao" para achar "João Pedro". Abaixo de 768 px cada linha vira um cartão. Clicar na linha abre; clicar no checkbox ou em "Abrir" não dispara o clique da linha duas vezes.'
                code={`const [selected, setSelected] = useState<DataTableRowKey[]>([]);

<DataTable
  data={rows}
  columns={columns}
  rowKey={(row) => row.id}
  selectable
  selectedKeys={selected}
  onSelectionChange={setSelected}
  selectionLabel={(row) => \`Selecionar \${row.name}\`}
  rowActions={(row) => <Button size="sm" variant="ghost">Abrir</Button>}
  searchable
  search={term}
  onSearchChange={setTerm}
  searchLabel="Buscar pessoas"
  searchPlaceholder="Nome ou cargo"
  sort={sort}
  onSortChange={setSort}
  stackOnMobile
  onRowClick={(row) => open(row)}
  pageSize={4}
/>`}
                props={[
                    {
                        name: "selectable / selectedKeys / onSelectionChange",
                        type: "true / (string | number)[] / (keys) => void",
                        description:
                            "Coluna de checkbox controlada; o cabeçalho age só na página visível.",
                    },
                    {
                        name: "rowActions",
                        type: "(row: T) => ReactNode",
                        description:
                            "Coluna final de ações, sem key emprestada. Não dispara onRowClick.",
                    },
                    {
                        name: "search / sort",
                        type: "string / DataTableSort<T> | null",
                        description: "Controlados — acompanham a URL e o botão voltar.",
                    },
                    {
                        name: "stackOnMobile / onRowClick",
                        type: "boolean / (row: T) => void",
                        description: "Repassados ao Table.",
                    },
                ]}
            >
                <div className="gallery-stack" style={{ maxWidth: "none" }}>
                    <p data-testid="data-table-selection-status">
                        {selected.length} selecionado(s){opened ? ` · aberto: ${opened}` : ""}
                    </p>
                    <DataTable<Row>
                        data={rows}
                        columns={columns}
                        rowKey={(row) => row.id}
                        selectable
                        selectedKeys={selected}
                        onSelectionChange={setSelected}
                        selectionLabel={(row) => `Selecionar ${row.name}`}
                        rowActions={(row) => (
                            <Button size="sm" variant="ghost" onClick={() => setOpened(row.name)}>
                                Abrir
                            </Button>
                        )}
                        searchable
                        search={adminSearch}
                        onSearchChange={setAdminSearch}
                        searchLabel="Buscar pessoas"
                        searchPlaceholder="Nome ou cargo"
                        sort={adminSort}
                        onSortChange={setAdminSort}
                        stackOnMobile
                        onRowClick={(row) => setOpened(row.name)}
                        pageSize={4}
                    />
                </div>
            </Example>

            <Example
                id="data-table-server"
                title="Paginação no servidor — página, tamanho, ordenação e busca controladas"
                note="A tabela recebe só a página atual. totalItems manda no número de páginas, e clicar num cabeçalho ou digitar na busca reporta pra fora em vez de mexer nas linhas que já estão na tela — ordenar a página seria ordenar cinco linhas alegando ter ordenado 23. O seletor de itens por página reporta o tamanho e volta para a página 1; com 25 por página cabe tudo numa página e o rodapé continua, para dar pra voltar. Entre páginas as linhas antigas ficam esmaecidas; no primeiro carregamento aparecem placeholders."
                code={`const { data, isFetching } = usePaginatedQuery({
  queryKey: ["pessoas", page, sort, term],
  queryFn: () => api.get(\`/pessoas?\${filtersToQueryParams(filtros)}\`),
});

<DataTable
  data={data?.items ?? []}
  columns={columns}
  rowKey={(row) => row.id}
  totalItems={data?.total ?? 0}
  page={page}
  onPageChange={setPage}
  pageSize={size}
  pageSizeOptions={[5, 10, 25]}
  onPageSizeChange={setSize}
  onSortChange={setSort}
  searchable
  onSearchChange={setTerm}
  loading={isFetching}
/>`}
                props={[
                    {
                        name: "totalItems",
                        type: "number",
                        description:
                            "Liga o modo servidor. Conta as páginas por esse número, não por data.length.",
                    },
                    {
                        name: "page / onPageChange",
                        type: "number / (page: number) => void",
                        description: "Página controlada. Obrigatória no modo servidor.",
                    },
                    {
                        name: "pageSize / onPageSizeChange",
                        type: "number / (size: number) => void",
                        description:
                            "Liga o seletor de itens por página. A tabela volta para a página 1 sozinha.",
                    },
                    {
                        name: "onSortChange",
                        type: "(sort: DataTableSort<T> | null) => void",
                        description:
                            "Cabeçalho reporta asc → desc → null. As linhas não são reordenadas.",
                    },
                    {
                        name: "onSearchChange",
                        type: "(term: string) => void",
                        description: "Busca delegada. Debounce, se quiser, é seu.",
                    },
                    {
                        name: "loading",
                        type: "boolean",
                        default: "false",
                        description:
                            "Com linhas na tela, esmaece e marca aria-busy; sem linhas, desenha placeholders.",
                    },
                ]}
            >
                <DataTable<Row>
                    data={pageData.items}
                    columns={columns}
                    rowKey={(row) => row.id}
                    totalItems={pageData.total}
                    page={page}
                    onPageChange={setPage}
                    pageSize={size}
                    pageSizeOptions={[5, 10, 25]}
                    onPageSizeChange={setSize}
                    onSortChange={(next) => {
                        setSort(next);
                        setPage(1);
                    }}
                    searchable
                    onSearchChange={(next) => {
                        setTerm(next);
                        setPage(1);
                    }}
                    loading={loading}
                    emptyMessage="Nada encontrado para essa busca."
                />
            </Example>

            <Example
                id="data-table-inline-edit"
                title="Edição inline — otimista, com rollback visível"
                note='Clique numa célula de Nome ou Salário. Enter confirma, Escape descarta, Tab anda pra próxima editável. Salvar "erro" no nome faz o backend de mentira recusar: a célula volta ao valor antigo E mostra o motivo — reverter em silêncio é pior do que não ser otimista.'
                code={`const columns: DataTableColumn<Row>[] = [
  {
    key: "name",
    header: "Nome",
    editable: true,
    validate: (value) => (String(value).trim().length < 3 ? "Mínimo de 3 letras." : null),
  },
  {
    key: "salary",
    header: "Salário",
    align: "right",
    editable: true,
    editorType: "number",
    render: (row) => <Money cents={row.salary} />,
  },
];

<DataTable
  data={rows}
  columns={columns}
  rowKey={(row) => row.id}
  onCellChange={({ row, key, value }) => api.patch(\`/pessoas/\${row.id}\`, { body: { [key]: value } })}
/>`}
                props={[
                    {
                        name: "editable",
                        type: "boolean",
                        description: "Na coluna. Sem onCellChange na tabela, segue read-only.",
                    },
                    {
                        name: "onCellChange",
                        type: "(change) => void | Promise<void>",
                        description:
                            "Rejeitar faz rollback + erro na célula (role=alert amarrado por aria-describedby).",
                    },
                    {
                        name: "validate",
                        type: "(value, row) => string | null",
                        description: "Bloqueia o commit e mantém o editor aberto com aria-invalid.",
                    },
                    {
                        name: "editorType",
                        type: '"text" | "number" | "date" | "email" | "tel" | "url"',
                        default: '"text"',
                        description: "type do input; number já converte com Number().",
                    },
                ]}
            >
                <div className="gallery-stack" style={{ maxWidth: "none" }}>
                    <DataTable<Row>
                        data={editable}
                        columns={editableColumns}
                        rowKey={(row) => row.id}
                        onCellChange={save}
                        pageSize={4}
                    />
                    <button type="button" onClick={() => announce("Anúncio de teste")}>
                        Disparar useAnnounce()
                    </button>
                    <p>
                        Ligue o leitor de tela: o save bem-sucedido é anunciado por{" "}
                        <code>useAnnounce</code>, porque é o único evento aqui sem representação na
                        tela.
                    </p>
                </div>
            </Example>

            <Example
                id="data-table-format-expand"
                title="Formato de coluna e linha expansível"
                note="Duração, acerto e chamadas sem nenhum render: cada coluna declara format e alinha à direita sozinha. Ordenar por Duração segue o número (143 ms antes de 4,32 s), não o texto. O botão à esquerda abre o detalhe logo abaixo da linha — Enter e Espaço funcionam, aria-expanded diz o estado. Abaixo de 768 px o detalhe continua o cartão da linha."
                code={`const columns: DataTableColumn<Stage>[] = [
  { key: "name", header: "Etapa", sortable: true },
  { key: "durationMs", header: "Duração", format: "duration-ms", sortable: true },
  { key: "accuracy", header: "Acerto", format: "percent", sortable: true },
  { key: "calls", header: "Chamadas", format: "compact", sortable: true },
];

<DataTable
  data={stages}
  columns={columns}
  rowKey={(row) => row.id}
  stackOnMobile
  renderExpanded={(row) => (
    <Sparkline data={row.history} label={\`Duração recente de \${row.name}\`} />
  )}
/>`}
                props={[
                    {
                        name: "format",
                        type: '"duration-ms" | "percent" | "compact" | "number" | (value, row) => ReactNode',
                        description:
                            "Na coluna. Formata no locale do I18nProvider (pt-BR sem provider) e ordena pelo valor cru.",
                    },
                    {
                        name: "renderExpanded",
                        type: "(row: T) => ReactNode",
                        description:
                            "Liga a coluna do botão e desenha o detalhe numa linha de largura total abaixo.",
                    },
                    {
                        name: "expandedKeys / onExpandedChange",
                        type: "(string | number)[] / (keys) => void",
                        description: "Opcionais: sem expandedKeys a tabela guarda o estado.",
                    },
                ]}
            >
                <DataTable<Stage>
                    data={stages}
                    columns={stageColumns}
                    rowKey={(row) => row.id}
                    stackOnMobile
                    renderExpanded={(row) => (
                        <div className="gallery-stack" style={{ maxWidth: "none" }}>
                            <Sparkline
                                data={row.history}
                                variant="area"
                                width={240}
                                height={48}
                                label={`Duração recente de ${row.name}`}
                            />
                            <p>
                                Últimas {row.history.length} medições de {row.name}.
                            </p>
                        </div>
                    )}
                />
            </Example>

            <Example
                title="Estado vazio"
                note="Sem dados, a tabela mostra a mensagem de empty."
                code={`<DataTable
  data={[]}
  columns={columns}
  emptyMessage="Nenhum colaborador cadastrado."
/>`}
            >
                <DataTable<Row>
                    data={[]}
                    columns={columns}
                    emptyMessage="Nenhum colaborador cadastrado."
                />
            </Example>
        </section>
    );
}
