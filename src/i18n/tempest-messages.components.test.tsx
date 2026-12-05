import { act, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { BottomSheet } from "@/components/BottomSheet";
import { ChipInput } from "@/components/ChipInput";
import { Combobox } from "@/components/Combobox";
import { Command } from "@/components/Command";
import { CopyButton } from "@/components/CopyButton";
import { DataTable } from "@/components/DataTable";
import { FileUpload } from "@/components/FileUpload";
import { FilterPanel } from "@/components/FilterPanel";
import { MultiSelect } from "@/components/MultiSelect";
import { NotificationCenter } from "@/components/NotificationCenter";
import { PasswordInput } from "@/components/PasswordInput";
import { Scheduler } from "@/components/Scheduler";
import { StepperInput } from "@/components/StepperInput";
import { SyncStatusBadge } from "@/components/SyncStatusBadge";
import { Table } from "@/components/Table";
import { ToastProvider, useToast } from "@/components/Toast";
import { UpdatePrompt } from "@/components/UpdatePrompt";
import { VirtualTable } from "@/components/VirtualTable";
import { I18nProvider } from "./I18nProvider";
import type { Catalog } from "./create-i18n";

/**
 * Render under an `I18nProvider` with nothing persisted.
 *
 * @param locale - Active locale.
 * @param ui - What to render.
 * @param messages - The app's catalog.
 * @returns The render result.
 */
function inLocale(locale: string, ui: ReactNode, messages: Catalog = { [locale]: {} }) {
    return render(
        <I18nProvider locale={locale} messages={messages} storageKey={null}>
            {ui}
        </I18nProvider>,
    );
}

interface Person {
    id: number;
    name: string;
}

const PEOPLE: Person[] = [{ id: 1, name: "Ada" }];

/** Opens one toast as soon as it mounts. */
function OneToast() {
    const toast = useToast();
    return (
        <button type="button" onClick={() => toast.info("Saved")}>
            open
        </button>
    );
}

describe("tables speak the active language (#746)", () => {
    it("keeps the pt-BR empty message with no provider", () => {
        render(<Table columns={[{ key: "name", header: "Name" }]} data={[]} rowKey={() => 1} />);
        expect(screen.getByText("Nenhum registro encontrado.")).toBeInTheDocument();
    });

    it("renders Table and VirtualTable empty states in English under an en provider", () => {
        inLocale(
            "en",
            <>
                <Table columns={[{ key: "name", header: "Name" }]} data={[]} rowKey={() => 1} />
                <VirtualTable<Person>
                    data={[]}
                    columns={[{ key: "name", header: "Name" }]}
                    rowHeight={40}
                    height={200}
                />
            </>,
        );
        expect(screen.getAllByText("No records found.")).toHaveLength(2);
    });

    it("lets the app catalog override the empty message under the same key", () => {
        inLocale(
            "es",
            <Table columns={[{ key: "name", header: "Name" }]} data={[]} rowKey={() => 1} />,
            { es: { "tempest.table.empty": "Sin registros." } },
        );
        expect(screen.getByText("Sin registros.")).toBeInTheDocument();
    });

    it("names DataTable's search, sort, selection and actions in English", () => {
        inLocale(
            "en",
            <DataTable<Person>
                data={PEOPLE}
                columns={[{ key: "name", header: "Name", sortable: true }]}
                rowKey={(row) => row.id}
                searchable
                selectable
                selectedKeys={[]}
                onSelectionChange={() => undefined}
                rowActions={() => <button type="button">Open</button>}
            />,
        );
        expect(screen.getByRole("searchbox", { name: "Search the table" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Sort by Name" })).toBeInTheDocument();
        expect(
            screen.getByRole("checkbox", { name: "Select every row on this page" }),
        ).toBeInTheDocument();
        expect(screen.getByRole("checkbox", { name: "Select row 1" })).toBeInTheDocument();
        expect(screen.getByText("Actions")).toBeInTheDocument();
    });

    it("names DataTable's inline editor in English and keeps an explicit editLabels entry", () => {
        inLocale(
            "en",
            <DataTable<Person>
                data={PEOPLE}
                columns={[{ key: "name", header: "Name", editable: true }]}
                rowKey={(row) => row.id}
                onCellChange={() => undefined}
                editLabels={{ saved: (column) => `${column} ok` }}
            />,
        );
        expect(screen.getByRole("button", { name: "Edit Name: Ada" })).toBeInTheDocument();
    });

    it("keeps an explicit DataTable label over the en table", () => {
        inLocale(
            "en",
            <DataTable<Person>
                data={PEOPLE}
                columns={[{ key: "name", header: "Name" }]}
                rowKey={(row) => row.id}
                searchable
                searchLabel="Buscar pessoas"
            />,
        );
        expect(screen.getByRole("searchbox", { name: "Buscar pessoas" })).toBeInTheDocument();
    });
});

describe("pickers and inputs speak the active language (#746)", () => {
    it("translates Command's placeholder, name and empty message", () => {
        inLocale("en", <Command open onOpenChange={vi.fn()} items={[]} />);
        expect(screen.getByRole("dialog", { name: "Command palette" })).toBeInTheDocument();
        expect(screen.getByPlaceholderText("Type a command…")).toBeInTheDocument();
        expect(screen.getByText("No results")).toBeInTheDocument();
    });

    it("translates the Combobox placeholder and the MultiSelect chip remove button", () => {
        const options = [{ value: "a", label: "Alpha" }];
        inLocale(
            "en",
            <>
                <Combobox options={options} value="" onChange={() => undefined} />
                <MultiSelect options={options} value={["a"]} onChange={() => undefined} />
            </>,
        );
        expect(screen.getByPlaceholderText("Select")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Remove Alpha" })).toBeInTheDocument();
    });

    it("keeps the pt-BR picker placeholder with no provider", () => {
        render(<Combobox options={[]} value="" onChange={() => undefined} />);
        expect(screen.getByPlaceholderText("Selecione")).toBeInTheDocument();
    });

    it("translates FileUpload, ChipInput, PasswordInput and StepperInput", () => {
        inLocale(
            "en",
            <>
                <FileUpload value={[]} onChange={() => undefined} />
                <ChipInput value={[]} onChange={() => undefined} aria-label="Empty tags" />
                <ChipInput value={["red"]} onChange={() => undefined} aria-label="Tags" />
                <PasswordInput label="Password" showStrength defaultValue="a" />
                <StepperInput value={1} onChange={() => undefined} />
            </>,
        );
        expect(screen.getByText("Drag files here or click to select")).toBeInTheDocument();
        expect(screen.getByPlaceholderText("Add and press Enter…")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Remove red" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Show password" })).toBeInTheDocument();
        expect(screen.getByText("Very weak")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Decrease" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Increase" })).toBeInTheDocument();
    });
});

describe("status and overlay pieces speak the active language (#746)", () => {
    it("translates UpdatePrompt, SyncStatusBadge and the BottomSheet handle", () => {
        inLocale(
            "en",
            <>
                <UpdatePrompt open onUpdate={() => undefined} onDismiss={() => undefined} />
                <SyncStatusBadge tone="syncing" />
                <BottomSheet open onClose={() => undefined}>
                    body
                </BottomSheet>
            </>,
        );
        expect(screen.getByText("A new version is available.")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Update" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Dismiss" })).toBeInTheDocument();
        expect(screen.getByText("Syncing…")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Drag to close" })).toBeInTheDocument();
    });

    it("translates NotificationCenter's heading, count, actions and empty state", () => {
        const { rerender } = inLocale(
            "en",
            <NotificationCenter
                items={[{ id: "a", title: "Shipped", receivedAt: 0 }]}
                onMarkAllRead={() => undefined}
                onDismiss={() => undefined}
                now={60_000}
            />,
        );
        expect(screen.getByRole("heading", { name: /^Notifications/ })).toBeInTheDocument();
        expect(screen.getByLabelText("1 unread")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Mark all as read" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Dismiss: Shipped" })).toBeInTheDocument();
        rerender(
            <I18nProvider locale="en" messages={{ en: {} }} storageKey={null}>
                <NotificationCenter items={[]} />
            </I18nProvider>,
        );
        expect(screen.getByText("No notifications")).toBeInTheDocument();
    });

    it("names the toast close button and the scheduler grid in English", () => {
        inLocale(
            "en",
            <ToastProvider defaultDuration={0}>
                <OneToast />
                <Scheduler events={[]} anchor={new Date(2026, 0, 5)} />
            </ToastProvider>,
        );
        act(() => screen.getByRole("button", { name: "open" }).click());
        expect(screen.getByRole("button", { name: "Close notification" })).toBeInTheDocument();
        expect(screen.getByRole("group", { name: "Time grid" })).toBeInTheDocument();
    });
});

describe("components with a locale prop follow the provider (#746)", () => {
    it("reads English from an en provider when locale is omitted", () => {
        inLocale(
            "en-GB",
            <FilterPanel onApply={() => undefined}>
                <span>fields</span>
            </FilterPanel>,
        );
        expect(screen.getByText("Filters")).toBeInTheDocument();
    });

    it("keeps an explicit locale prop over the provider", () => {
        inLocale(
            "en",
            <FilterPanel locale="pt-BR" onApply={() => undefined}>
                <span>fields</span>
            </FilterPanel>,
        );
        expect(screen.getByText("Filtros")).toBeInTheDocument();
    });

    it("keeps CopyButton in English with no provider and follows a pt-BR provider", () => {
        render(<CopyButton value="x" />);
        expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument();
        inLocale("pt-BR", <CopyButton value="y" />);
        expect(screen.getByRole("button", { name: "Copiar" })).toBeInTheDocument();
    });
});
