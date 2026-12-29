import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { RatingStars } from "./RatingStars";

describe("RatingStars", () => {
    it("renders max stars", () => {
        render(<RatingStars value={0} max={5} />);
        expect(screen.getAllByRole("radio")).toHaveLength(5);
    });

    it("calls onChange when star clicked", async () => {
        const onChange = vi.fn();
        render(<RatingStars value={0} onChange={onChange} />);
        await userEvent.click(screen.getAllByRole("radio")[2]);
        expect(onChange).toHaveBeenCalledWith(3);
    });

    it("readonly mode does not call onChange", async () => {
        const onChange = vi.fn();
        render(<RatingStars value={3} onChange={onChange} readonly />);
        await userEvent.click(screen.getAllByRole("radio")[0]);
        expect(onChange).not.toHaveBeenCalled();
    });

    it("aria-checked reflects value", () => {
        render(<RatingStars value={3} />);
        const stars = screen.getAllByRole("radio");
        expect(stars[2]).toHaveAttribute("aria-checked", "true");
        expect(stars[0]).toHaveAttribute("aria-checked", "false");
    });

    it("previews on hover and drops the preview when the pointer leaves", async () => {
        const user = userEvent.setup();
        render(<RatingStars value={0} onChange={() => {}} max={5} />);
        const stars = screen.getAllByRole("radio");
        const third = stars[2];

        await user.hover(third);
        expect(third.className).toMatch(/filled/);

        await user.unhover(third);
        await user.unhover(screen.getByRole("radiogroup"));

        expect(screen.getAllByRole("radio")[2].className).not.toMatch(/filled/);
    });
});

describe("RatingStars — native radio form mode (#999)", () => {
    it("renders native radio inputs inside a fieldset and submits the selected value in FormData", async () => {
        const user = userEvent.setup();
        render(
            <form data-testid="rating-form">
                <RatingStars name="rating" defaultValue={2} legend="Nota" required />
            </form>,
        );

        const form = screen.getByTestId("rating-form") as HTMLFormElement;
        expect(screen.getByRole("group", { name: "Nota" })).toBeInTheDocument();

        const radios = screen.getAllByRole("radio") as HTMLInputElement[];
        expect(radios).toHaveLength(5);
        expect(radios[1].checked).toBe(true);
        expect(radios[0].required).toBe(true);
        expect(radios[3]).toHaveAccessibleName("4 estrelas, 4 de 5");
        expect(new FormData(form).get("rating")).toBe("2");

        await user.click(radios[3]);
        expect(radios[3].checked).toBe(true);
        expect(new FormData(form).get("rating")).toBe("4");
    });

    it("supports controlled value and onChange alongside name", async () => {
        const user = userEvent.setup();
        const onChange = vi.fn();
        render(<RatingStars name="score" value={3} onChange={onChange} />);

        const radios = screen.getAllByRole("radio") as HTMLInputElement[];
        expect(radios[2].checked).toBe(true);

        await user.click(radios[4]);
        expect(onChange).toHaveBeenCalledWith(5);
    });
});
