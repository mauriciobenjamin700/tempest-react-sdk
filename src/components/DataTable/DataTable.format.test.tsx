import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { renderInEnglish } from "../../../test/render-in-english";
import { DataTable, type DataTableColumn } from "./DataTable";

type Metric = { id: number; name: string; ms: number | null; rate: number; hits: number };

const metrics: Metric[] = [
    { id: 1, name: "warmup", ms: 4321, rate: 0.125, hits: 1234 },
    { id: 2, name: "infer", ms: 143, rate: 0.5, hits: 98 },
    { id: 3, name: "decode", ms: 999, rate: 0.01, hits: 5600000 },
];

const columns: DataTableColumn<Metric>[] = [
    { key: "name", header: "Etapa" },
    { key: "ms", header: "Duração", format: "duration-ms", sortable: true },
    { key: "rate", header: "Taxa", format: "percent" },
    { key: "hits", header: "Chamadas", format: "compact" },
];

const columnText = (index: number): string[] =>
    screen
        .getAllByRole("row")
        .slice(1)
        .map((row) => within(row).getAllByRole("cell")[index]?.textContent ?? "");

/** #931: a declarative numeric format per column, sorted by the raw number. */
describe("DataTable — column format", () => {
    it("shows a duration-ms column as 143 ms or 4,32 s", () => {
        render(<DataTable data={metrics} columns={columns} rowKey={(row) => row.id} />);
        expect(columnText(1)).toEqual(["4,32 s", "143 ms", "999 ms"]);
    });

    it("sorts a duration-ms column by the number, not by the text it shows", async () => {
        render(<DataTable data={metrics} columns={columns} rowKey={(row) => row.id} />);
        await userEvent.click(screen.getByRole("button", { name: "Ordenar por Duração" }));
        expect(columnText(1)).toEqual(["143 ms", "999 ms", "4,32 s"]);
        await userEvent.click(screen.getByRole("button", { name: "Ordenar por Duração" }));
        expect(columnText(1)).toEqual(["4,32 s", "999 ms", "143 ms"]);
    });

    it("formats percent and compact columns in pt-BR with no provider", () => {
        render(<DataTable data={metrics} columns={columns} rowKey={(row) => row.id} />);
        expect(columnText(2)).toEqual(["12,5%", "50,0%", "1,0%"]);
        expect(columnText(3)).toEqual(["1,2\u00a0mil", "98", "5,6\u00a0mi"]);
    });

    it("follows an English provider's locale", () => {
        renderInEnglish(<DataTable data={metrics} columns={columns} rowKey={(row) => row.id} />);
        expect(columnText(1)).toEqual(["4.32 s", "143 ms", "999 ms"]);
        expect(columnText(2)).toEqual(["12.5%", "50.0%", "1.0%"]);
        expect(columnText(3)).toEqual(["1.2K", "98", "5.6M"]);
    });

    it("aligns a numeric format right unless the column says otherwise", () => {
        render(
            <DataTable
                data={metrics}
                columns={[
                    { key: "name", header: "Etapa" },
                    { key: "ms", header: "Duração", format: "duration-ms" },
                    { key: "hits", header: "Chamadas", format: "number", align: "center" },
                ]}
                rowKey={(row) => row.id}
            />,
        );
        const [name, duration, hits] = within(screen.getAllByRole("row")[1]!).getAllByRole("cell");
        expect(name!.className).not.toContain("alignRight");
        expect(duration!.className).toContain("alignRight");
        expect(hits!.className).toContain("alignCenter");
        expect(screen.getAllByRole("columnheader")[1]!.className).toContain("alignRight");
    });

    it("prints an absent or non-numeric value as an em dash", () => {
        render(
            <DataTable
                data={[
                    { id: 1, name: "a", ms: null, rate: Number.NaN, hits: 1 },
                    { id: 2, name: "b", ms: "4321" as unknown as number, rate: 0, hits: 1 },
                ]}
                columns={[
                    { key: "ms", header: "Duração", format: "duration-ms" },
                    { key: "rate", header: "Taxa", format: "number" },
                ]}
                rowKey={(row) => row.id}
            />,
        );
        expect(columnText(0)).toEqual(["—", "4,32 s"]);
        expect(columnText(1)).toEqual(["—", "0"]);
    });

    it("hands a function format the raw value and the row", () => {
        render(
            <DataTable
                data={metrics.slice(0, 1)}
                columns={[
                    {
                        key: "hits",
                        header: "Chamadas",
                        format: (value, row) => `${String(value)} em ${row.name}`,
                    },
                ]}
                rowKey={(row) => row.id}
            />,
        );
        expect(columnText(0)).toEqual(["1234 em warmup"]);
        expect(screen.getAllByRole("cell")[0]!.className).not.toContain("alignRight");
    });

    it("lets render win over format", () => {
        render(
            <DataTable
                data={metrics.slice(0, 1)}
                columns={[
                    {
                        key: "ms",
                        header: "Duração",
                        format: "duration-ms",
                        render: (row) => `custom ${row.ms}`,
                    },
                ]}
                rowKey={(row) => row.id}
            />,
        );
        expect(columnText(0)).toEqual(["custom 4321"]);
    });

    it("formats the optimistic value of an editable column", async () => {
        render(
            <DataTable
                data={metrics.slice(0, 1)}
                columns={[
                    {
                        key: "ms",
                        header: "Duração",
                        format: "duration-ms",
                        editable: true,
                        editorType: "number",
                    },
                ]}
                rowKey={(row) => row.id}
                onCellChange={() => new Promise<void>(() => {})}
            />,
        );
        expect(screen.getByRole("button", { name: /Editar Duração/ })).toHaveTextContent("4,32 s");
        await userEvent.click(screen.getByRole("button", { name: /Editar Duração/ }));
        const input = screen.getByRole("spinbutton");
        await userEvent.clear(input);
        await userEvent.type(input, "180000{Enter}");
        expect(screen.getByRole("button", { name: /Editar Duração/ })).toHaveTextContent(
            "180,00 s",
        );
    });
});
