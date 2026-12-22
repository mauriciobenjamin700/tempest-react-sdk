import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Avatar } from "./Avatar";

describe("Avatar", () => {
    it("renders initials from name when src is absent", () => {
        render(<Avatar name="Maria Silva" />);
        expect(screen.getByText("MS")).toBeInTheDocument();
    });

    it("uses single name fallback (first two letters)", () => {
        render(<Avatar name="Madonna" />);
        expect(screen.getByText("Ma")).toBeInTheDocument();
    });

    it("renders image when src is provided", () => {
        render(<Avatar src="https://x/y.png" name="Carlos" alt="Carlos avatar" />);
        const img = screen.getByRole("img");
        expect(img).toHaveAttribute("src", "https://x/y.png");
    });

    it("retries the image when src changes after a load error", () => {
        const { rerender } = render(<Avatar src="https://x/broken.png" name="Maria Silva" />);
        fireEvent.error(screen.getByRole("img"));
        expect(screen.queryByRole("img")).not.toBeInTheDocument();
        expect(screen.getByText("MS")).toBeInTheDocument();

        rerender(<Avatar src="https://x/ok.png" name="Maria Silva" />);
        expect(screen.getByRole("img")).toHaveAttribute("src", "https://x/ok.png");
    });

    it("keeps initials when src returns to the url that already failed", () => {
        const { rerender } = render(<Avatar src="https://x/broken.png" name="Maria Silva" />);
        fireEvent.error(screen.getByRole("img"));
        rerender(<Avatar src="https://x/broken.png" name="Maria Silva" />);
        expect(screen.queryByRole("img")).not.toBeInTheDocument();
        expect(screen.getByText("MS")).toBeInTheDocument();
    });

    it("retries a url that failed before once another url failed after it", () => {
        const { rerender } = render(<Avatar src="https://x/a.png" name="Maria Silva" />);
        fireEvent.error(screen.getByRole("img"));
        rerender(<Avatar src="https://x/b.png" name="Maria Silva" />);
        fireEvent.error(screen.getByRole("img"));
        rerender(<Avatar src="https://x/a.png" name="Maria Silva" />);
        expect(screen.getByRole("img")).toHaveAttribute("src", "https://x/a.png");
    });
});
