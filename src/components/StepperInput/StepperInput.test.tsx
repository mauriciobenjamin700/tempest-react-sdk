import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { StepperInput } from "./StepperInput";

describe("StepperInput", () => {
    it("renders the current value", () => {
        render(<StepperInput value={3} onChange={() => {}} />);
        expect(screen.getByText("3")).toBeInTheDocument();
    });

    it("increments by step", async () => {
        const onChange = vi.fn();
        render(<StepperInput value={5} onChange={onChange} step={2} />);
        await userEvent.click(screen.getByLabelText("Aumentar"));
        expect(onChange).toHaveBeenCalledWith(7);
    });

    it("decrements by step", async () => {
        const onChange = vi.fn();
        render(<StepperInput value={5} onChange={onChange} />);
        await userEvent.click(screen.getByLabelText("Diminuir"));
        expect(onChange).toHaveBeenCalledWith(4);
    });

    it("clamps to min", async () => {
        const onChange = vi.fn();
        render(<StepperInput value={1} onChange={onChange} min={1} />);
        expect(screen.getByLabelText("Diminuir")).toBeDisabled();
        await userEvent.click(screen.getByLabelText("Diminuir"));
        expect(onChange).not.toHaveBeenCalled();
    });

    it("clamps to max", async () => {
        const onChange = vi.fn();
        render(<StepperInput value={10} onChange={onChange} max={10} />);
        expect(screen.getByLabelText("Aumentar")).toBeDisabled();
    });

    it("respects disabled prop", async () => {
        const onChange = vi.fn();
        render(<StepperInput value={5} onChange={onChange} disabled />);
        await userEvent.click(screen.getByLabelText("Aumentar"));
        expect(onChange).not.toHaveBeenCalled();
    });

    it("renders via format()", () => {
        render(<StepperInput value={3} onChange={() => {}} format={(n) => `${n} un.`} />);
        expect(screen.getByText("3 un.")).toBeInTheDocument();
    });
});

describe("StepperInput — disabled", () => {
    it("never emits from the handlers while disabled", () => {
        const onChange = vi.fn();
        const { container } = render(<StepperInput value={5} onChange={onChange} disabled />);
        const buttons = container.querySelectorAll("button");
        buttons.forEach((button) => {
            expect(button).toBeDisabled();
            fireEvent.click(button);
        });
        expect(onChange).not.toHaveBeenCalled();
    });
});

describe("StepperInput — label branch", () => {
    it("renders a label when given and none otherwise", () => {
        const { container, unmount } = render(
            <StepperInput value={1} onChange={vi.fn()} label="Quantidade" />,
        );
        expect(screen.getByText("Quantidade")).toBeInTheDocument();
        unmount();

        const { container: bare } = render(<StepperInput value={1} onChange={vi.fn()} />);
        expect(bare.querySelector("label")).toBeNull();
        expect(container).toBeDefined();
    });
});

describe("StepperInput — functional updater and native submit mode (#1000)", () => {
    it("applies rapid consecutive clicks without losing increments via onStep", () => {
        let state = 2;
        const onStep = (updater: (prev: number) => number): void => {
            state = updater(state);
        };
        render(<StepperInput value={2} onStep={onStep} min={1} max={5} />);

        const inc = screen.getByLabelText("Aumentar");
        fireEvent.click(inc);
        fireEvent.click(inc);
        fireEvent.click(inc);
        expect(state).toBe(5);

        const dec = screen.getByLabelText("Diminuir");
        fireEvent.click(dec);
        expect(state).toBe(4);
    });

    it("clamps functional updater calls to min and max", () => {
        let state = 4;
        const onStep = (updater: (prev: number) => number): void => {
            state = updater(state);
        };
        render(<StepperInput value={4} onStep={onStep} min={2} max={5} step={2} />);

        fireEvent.click(screen.getByLabelText("Aumentar"));
        expect(state).toBe(5);
    });

    it("renders native submit buttons with clamped next values when name is set", () => {
        render(
            <form>
                <StepperInput value={4} name="quantity" min={1} max={5} step={2} />
            </form>,
        );

        const dec = screen.getByLabelText("Diminuir") as HTMLButtonElement;
        const inc = screen.getByLabelText("Aumentar") as HTMLButtonElement;
        expect(dec.type).toBe("submit");
        expect(dec.name).toBe("quantity");
        expect(dec.value).toBe("2");
        expect(inc.type).toBe("submit");
        expect(inc.name).toBe("quantity");
        expect(inc.value).toBe("5");
    });

    it("still updates the polite live region with the displayed value", () => {
        const { rerender } = render(<StepperInput value={2} name="quantity" />);
        expect(screen.getByRole("status")).toHaveTextContent("2");
        rerender(<StepperInput value={3} name="quantity" />);
        expect(screen.getByRole("status")).toHaveTextContent("3");
    });
});
