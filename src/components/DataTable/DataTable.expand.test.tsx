import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { DataTable, type DataTableRowKey, type DataTableSort } from "./DataTable";

type Row = { id: number; name: string; ms: number };
const rows: Row[] = Array.from({ length: 5 }, (_, i) => ({
    id: i + 1,
    name: `Pessoa ${i + 1}`,
    ms: (5 - i) * 1000,
}));

const columns = [
    { key: "name" as const, header: "Nome", sortable: true },
    { key: "ms" as const, header: "Tempo", format: "duration-ms" as const, sortable: true },
];

const detail = (row: Row) => <p>Detalhe de {row.name}</p>;

const toggle = (name: string): HTMLElement => screen.getByRole("button", { name });

/** #931: a row opens its detail right below it, from a real button. */
describe("DataTable — expandable rows", () => {
    it("shows the detail in a full-width row right below the row that opened it", async () => {
        render(
            <DataTable
                data={rows.slice(0, 3)}
                columns={columns}
                rowKey={(row) => row.id}
                renderExpanded={detail}
            />,
        );
        expect(screen.queryByText("Detalhe de Pessoa 2")).toBeNull();
        await userEvent.click(toggle("Mostrar detalhes da linha 2"));

        const bodyRows = screen.getAllByRole("row").slice(1);
        expect(bodyRows).toHaveLength(4);
        expect(bodyRows[1]).toHaveTextContent("Pessoa 2");
        expect(bodyRows[2]).toHaveTextContent("Detalhe de Pessoa 2");
        const cell = within(bodyRows[2]!).getByRole("cell");
        expect(cell).toHaveAttribute("colspan", "3");
    });

    it("reports the state with aria-expanded and names the region with aria-controls", async () => {
        render(
            <DataTable
                data={rows.slice(0, 2)}
                columns={columns}
                rowKey={(row) => row.id}
                renderExpanded={detail}
            />,
        );
        const button = toggle("Mostrar detalhes da linha 1");
        expect(button).toHaveAttribute("aria-expanded", "false");
        expect(button).not.toHaveAttribute("aria-controls");

        await userEvent.click(button);
        expect(button).toHaveAttribute("aria-expanded", "true");
        const region = document.getElementById(button.getAttribute("aria-controls")!);
        expect(region).toHaveTextContent("Detalhe de Pessoa 1");

        await userEvent.click(button);
        expect(button).toHaveAttribute("aria-expanded", "false");
        expect(screen.queryByText("Detalhe de Pessoa 1")).toBeNull();
    });

    it("points aria-controls at its own table's region when two tables share row keys", async () => {
        render(
            <>
                <DataTable
                    data={rows.slice(0, 1)}
                    columns={columns}
                    rowKey={(row) => row.id}
                    renderExpanded={(row) => <p>Tabela A: {row.name}</p>}
                />
                <DataTable
                    data={rows.slice(0, 1)}
                    columns={columns}
                    rowKey={(row) => row.id}
                    renderExpanded={(row) => <p>Tabela B: {row.name}</p>}
                />
            </>,
        );
        const [first, second] = screen.getAllByRole("button", {
            name: "Mostrar detalhes da linha 1",
        });
        await userEvent.click(first!);
        await userEvent.click(second!);
        const firstId = first!.getAttribute("aria-controls")!;
        const secondId = second!.getAttribute("aria-controls")!;
        expect(firstId).not.toBe(secondId);
        expect(document.getElementById(firstId)).toHaveTextContent("Tabela A: Pessoa 1");
        expect(document.getElementById(secondId)).toHaveTextContent("Tabela B: Pessoa 1");
    });

    it("keeps distinct ids for keys that differ only in punctuation or spaces", async () => {
        const named = [
            { id: "a/b", name: "Barra" },
            { id: "a:b", name: "Dois pontos" },
            { id: "a b", name: "Espaço" },
        ];
        render(
            <DataTable
                data={named}
                columns={[{ key: "name" as const, header: "Nome" }]}
                rowKey={(row) => row.id}
                renderExpanded={(row) => <p>Detalhe {row.name}</p>}
            />,
        );
        const buttons = screen.getAllByRole("button", { name: /Mostrar detalhes/ });
        for (const button of buttons) await userEvent.click(button);
        const ids = buttons.map((button) => button.getAttribute("aria-controls")!);
        expect(new Set(ids).size).toBe(3);
        ids.forEach((id) => expect(id).not.toMatch(/\s/));
        expect(document.getElementById(ids[0]!)).toHaveTextContent("Detalhe Barra");
        expect(document.getElementById(ids[1]!)).toHaveTextContent("Detalhe Dois pontos");
        expect(document.getElementById(ids[2]!)).toHaveTextContent("Detalhe Espaço");
    });

    it("opens and closes from the keyboard with Enter and Space", async () => {
        const user = userEvent.setup();
        render(
            <DataTable
                data={rows.slice(0, 2)}
                columns={columns}
                rowKey={(row) => row.id}
                renderExpanded={detail}
            />,
        );
        await user.tab();
        await user.tab();
        await user.tab();
        expect(toggle("Mostrar detalhes da linha 1")).toHaveFocus();

        await user.keyboard("{Enter}");
        expect(screen.getByText("Detalhe de Pessoa 1")).toBeInTheDocument();
        await user.keyboard(" ");
        expect(screen.queryByText("Detalhe de Pessoa 1")).toBeNull();
    });

    it("does not fire onRowClick when the toggle is clicked", async () => {
        const onRowClick = vi.fn();
        render(
            <DataTable
                data={rows.slice(0, 2)}
                columns={columns}
                rowKey={(row) => row.id}
                renderExpanded={detail}
                onRowClick={onRowClick}
            />,
        );
        await userEvent.click(toggle("Mostrar detalhes da linha 1"));
        expect(onRowClick).not.toHaveBeenCalled();
        await userEvent.click(screen.getByText("Detalhe de Pessoa 1"));
        expect(onRowClick).not.toHaveBeenCalled();
    });

    it("reports every open key, and follows expandedKeys when controlled", async () => {
        function Controlled() {
            const [keys, setKeys] = useState<DataTableRowKey[]>([3]);
            return (
                <>
                    <output data-testid="keys">{keys.join(",")}</output>
                    <DataTable
                        data={rows}
                        columns={columns}
                        rowKey={(row) => row.id}
                        renderExpanded={detail}
                        expandedKeys={keys}
                        onExpandedChange={setKeys}
                        expandLabel={(row) => `Detalhes de ${row.name}`}
                    />
                </>
            );
        }
        render(<Controlled />);
        expect(screen.getByText("Detalhe de Pessoa 3")).toBeInTheDocument();
        await userEvent.click(toggle("Detalhes de Pessoa 1"));
        expect(screen.getByTestId("keys")).toHaveTextContent("3,1");
        await userEvent.click(toggle("Detalhes de Pessoa 3"));
        expect(screen.getByTestId("keys")).toHaveTextContent("1");
        expect(screen.queryByText("Detalhe de Pessoa 3")).toBeNull();
    });

    it("reports from an uncontrolled table too", async () => {
        const onExpandedChange = vi.fn();
        render(
            <DataTable
                data={rows.slice(0, 2)}
                columns={columns}
                rowKey={(row) => row.id}
                renderExpanded={detail}
                onExpandedChange={onExpandedChange}
            />,
        );
        await userEvent.click(toggle("Mostrar detalhes da linha 2"));
        expect(onExpandedChange).toHaveBeenLastCalledWith([2]);
    });

    it("keeps an open row open in server mode across sort and paging", async () => {
        const onPageChange = vi.fn();
        const onSortChange = vi.fn<(sort: DataTableSort<Row> | null) => void>();
        const props = {
            columns,
            rowKey: (row: Row) => row.id,
            renderExpanded: detail,
            pageSize: 2,
            totalItems: 5,
            onPageChange,
            onSortChange,
        };
        const { rerender } = render(<DataTable {...props} data={rows.slice(0, 2)} page={1} />);
        await userEvent.click(toggle("Mostrar detalhes da linha 2"));

        await userEvent.click(screen.getByRole("button", { name: "Ordenar por Nome" }));
        expect(onSortChange).toHaveBeenCalledWith({ key: "name", direction: "asc" });
        expect(screen.getAllByRole("row")[3]).toHaveTextContent("Detalhe de Pessoa 2");

        await userEvent.click(screen.getByRole("button", { name: /próxima/i }));
        expect(onPageChange).toHaveBeenCalledWith(2);
        rerender(<DataTable {...props} data={rows.slice(2, 4)} page={2} />);
        expect(screen.queryByText(/Detalhe de/)).toBeNull();
        expect(toggle("Mostrar detalhes da linha 1")).toHaveAttribute("aria-expanded", "false");

        rerender(<DataTable {...props} data={[rows[1]!, rows[0]!]} page={1} />);
        const bodyRows = screen.getAllByRole("row").slice(1);
        expect(bodyRows[0]).toHaveTextContent("Pessoa 2");
        expect(bodyRows[1]).toHaveTextContent("Detalhe de Pessoa 2");
        expect(bodyRows[2]).toHaveTextContent("Pessoa 1");
    });

    it("keeps the detail attached to its card under stackOnMobile, with no label", async () => {
        const { container } = render(
            <DataTable
                data={rows.slice(0, 2)}
                columns={columns}
                rowKey={(row) => row.id}
                renderExpanded={detail}
                stackOnMobile
            />,
        );
        await userEvent.click(toggle("Mostrar detalhes da linha 1"));
        const detailRow = screen.getByText("Detalhe de Pessoa 1").closest("tr")!;
        expect(detailRow.previousElementSibling?.className).toContain("stackableRow");
        expect(detailRow.className).toContain("expandedRow");
        expect(within(detailRow).getByRole("cell")).not.toHaveAttribute("data-label");
        const toggleCell = toggle("Mostrar detalhes da linha 1").closest("td")!;
        expect(toggleCell).not.toHaveAttribute("data-label");
        expect(container.querySelector("table")?.parentElement?.className).toContain("stackable");
    });

    it("puts the toggle after the selection checkbox and before the data", () => {
        render(
            <DataTable
                data={rows.slice(0, 1)}
                columns={columns}
                rowKey={(row) => row.id}
                renderExpanded={detail}
                selectable
                selectedKeys={[]}
                onSelectionChange={vi.fn()}
            />,
        );
        const cells = within(screen.getAllByRole("row")[1]!).getAllByRole("cell");
        expect(within(cells[0]!).getByRole("checkbox")).toBeInTheDocument();
        expect(within(cells[1]!).getByRole("button")).toHaveAttribute("aria-expanded");
        expect(cells[2]).toHaveTextContent("Pessoa 1");
    });

    it("renders no toggle column and no extra row without renderExpanded", () => {
        render(<DataTable data={rows.slice(0, 2)} columns={columns} rowKey={(row) => row.id} />);
        expect(screen.getAllByRole("columnheader")).toHaveLength(2);
        expect(screen.queryByRole("button", { name: /detalhes/i })).toBeNull();
    });
});
