import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FormFileInput } from "./FormFileInput";

function makeFile(name: string, size = 100, type = "image/png"): File {
    return new File([new ArrayBuffer(size)], name, { type });
}

class MockDataTransfer {
    private list: File[] = [];
    items = {
        add: (file: File) => {
            this.list.push(file);
        },
    };
    get files(): FileList {
        const result: Record<number | string, unknown> = {
            length: this.list.length,
            item: (index: number) => this.list[index] ?? null,
            [Symbol.iterator]: () => this.list[Symbol.iterator](),
        };
        this.list.forEach((file, index) => {
            result[index] = file;
        });
        return result as unknown as FileList;
    }
}

function setInputFiles(input: HTMLInputElement, files: File[]): void {
    const transfer = new MockDataTransfer();
    for (const file of files) transfer.items.add(file);
    Object.defineProperty(input, "files", {
        configurable: true,
        writable: true,
        value: transfer.files,
    });
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe("FormFileInput (#1001)", () => {
    it("accumulates multiple selections across separate native inputs and never disables filled inputs", () => {
        vi.stubGlobal("DataTransfer", MockDataTransfer);
        const onReject = vi.fn();

        const { container } = render(
            <FormFileInput name="photos" accept="image/*" maxFiles={2} onReject={onReject} />,
        );

        const firstInput = container.querySelector('input[type="file"]') as HTMLInputElement;
        const a = makeFile("a.png");
        setInputFiles(firstInput, [a]);
        fireEvent.change(firstInput);

        expect(screen.getByText("a.png")).toBeInTheDocument();
        let inputs = container.querySelectorAll(
            'input[type="file"]',
        ) as NodeListOf<HTMLInputElement>;
        expect(inputs).toHaveLength(2);
        expect(inputs[0].disabled).toBe(false);
        expect(inputs[0].tabIndex).toBe(-1);
        expect(inputs[1].tabIndex).toBe(0);
        expect(inputs[1].disabled).toBe(false);

        const b = makeFile("b.png");
        const surplus = makeFile("c.png");
        setInputFiles(inputs[1], [b, surplus]);
        fireEvent.change(inputs[1]);

        expect(onReject).toHaveBeenCalledWith([{ file: surplus, reason: "count" }]);
        expect(inputs[1].files?.length).toBe(1);
        expect(inputs[1].files?.[0].name).toBe("b.png");

        inputs = container.querySelectorAll('input[type="file"]') as NodeListOf<HTMLInputElement>;
        expect(inputs).toHaveLength(3);
        expect(inputs[0].disabled).toBe(false);
        expect(inputs[1].disabled).toBe(false);
        expect(inputs[2].disabled).toBe(true);
    });

    it("removes one file from a multi-file input while preserving the others via DataTransfer", () => {
        vi.stubGlobal("DataTransfer", MockDataTransfer);

        const { container } = render(<FormFileInput name="photos" accept="image/*" />);
        const input = container.querySelector('input[type="file"]') as HTMLInputElement;
        const first = makeFile("one.png");
        const second = makeFile("two.png");
        setInputFiles(input, [first, second]);
        fireEvent.change(input);

        fireEvent.click(screen.getByRole("button", { name: "Remover one.png" }));

        expect(screen.queryByText("one.png")).not.toBeInTheDocument();
        expect(screen.getByText("two.png")).toBeInTheDocument();
        expect(input.files?.length).toBe(1);
        expect(input.files?.[0].name).toBe("two.png");
    });

    it("rejects all invalid files and keeps the single active input empty", () => {
        vi.stubGlobal("DataTransfer", MockDataTransfer);
        const onReject = vi.fn();

        const { container } = render(
            <FormFileInput name="photos" accept="image/*" maxSize={50} onReject={onReject} />,
        );
        const input = container.querySelector('input[type="file"]') as HTMLInputElement;
        const wrongType = makeFile("doc.pdf", 10, "application/pdf");
        const tooBig = makeFile("huge.png", 500, "image/png");
        setInputFiles(input, [wrongType, tooBig]);
        fireEvent.change(input);

        expect(onReject).toHaveBeenCalledWith([
            { file: wrongType, reason: "type" },
            { file: tooBig, reason: "size" },
        ]);
        expect(container.querySelectorAll('input[type="file"]')).toHaveLength(1);
        expect(input.files?.length).toBe(0);
    });
});
