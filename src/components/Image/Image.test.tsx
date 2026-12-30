import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Image } from "./Image";

describe("Image", () => {
    it("renders an img with src and lazy loading by default", () => {
        render(<Image src="/photo.jpg" alt="A photo" />);
        const img = screen.getByAltText("A photo") as HTMLImageElement;
        expect(img.tagName).toBe("IMG");
        expect(img.getAttribute("src")).toBe("/photo.jpg");
        expect(img.getAttribute("loading")).toBe("lazy");
    });

    it("uses eager loading when lazy is false", () => {
        render(<Image src="/photo.jpg" alt="A photo" lazy={false} />);
        expect(screen.getByAltText("A photo").getAttribute("loading")).toBe("eager");
    });

    it("swaps to fallback on error", () => {
        render(<Image src="/broken.jpg" fallback="/fallback.jpg" alt="A photo" />);
        const img = screen.getByAltText("A photo") as HTMLImageElement;
        fireEvent.error(img);
        expect(img.getAttribute("src")).toBe("/fallback.jpg");
    });

    it("does not loop when the fallback also fails", () => {
        render(<Image src="/broken.jpg" fallback="/fallback.jpg" alt="A photo" />);
        const img = screen.getByAltText("A photo") as HTMLImageElement;
        fireEvent.error(img);
        expect(img.getAttribute("src")).toBe("/fallback.jpg");
        fireEvent.error(img);
        expect(img.getAttribute("src")).toBe("/fallback.jpg");
    });

    it("forwards className and calls onError", () => {
        const onError = vi.fn();
        render(<Image src="/photo.jpg" alt="A photo" className="custom" onError={onError} />);
        const img = screen.getByAltText("A photo");
        expect(img.className).toContain("custom");
        fireEvent.error(img);
        expect(onError).toHaveBeenCalledTimes(1);
    });

    it("renders the new src when the prop changes", () => {
        const { rerender } = render(<Image src="/a.jpg" alt="A photo" />);
        rerender(<Image src="/b.jpg" alt="A photo" />);
        expect(screen.getByAltText("A photo").getAttribute("src")).toBe("/b.jpg");
    });

    it("leaves the fallback and tries the new src when it changes after an error", () => {
        const { rerender } = render(
            <Image src="/broken.jpg" fallback="/fallback.jpg" alt="A photo" />,
        );
        fireEvent.error(screen.getByAltText("A photo"));
        rerender(<Image src="/ok.jpg" fallback="/fallback.jpg" alt="A photo" />);
        expect(screen.getByAltText("A photo").getAttribute("src")).toBe("/ok.jpg");
    });

    it("renders a ReactNode fallback without an img when src is null", () => {
        render(<Image src={null} fallback={<span>AL</span>} alt="Ana Lima" />);
        expect(screen.getByText("AL")).toBeInTheDocument();
        expect(screen.queryByRole("img")).not.toBeInTheDocument();
    });

    it("renders a string fallback without requesting an empty src when src is empty", () => {
        render(<Image src="" fallback="/placeholder.jpg" alt="Ana Lima" />);
        const img = screen.getByAltText("Ana Lima") as HTMLImageElement;
        expect(img.getAttribute("src")).toBe("/placeholder.jpg");
    });

    it("renders nothing when src is missing and no fallback is provided", () => {
        const { container } = render(<Image src={undefined} alt="No image" />);
        expect(container).toBeEmptyDOMElement();
    });

    it("swaps to a ReactNode fallback on error and retries a new src", () => {
        const onError = vi.fn();
        const { rerender } = render(
            <Image
                src="/bad.jpg"
                fallback={<span>Fallback icon</span>}
                alt="A photo"
                onError={onError}
            />,
        );
        fireEvent.error(screen.getByAltText("A photo"));
        expect(onError).toHaveBeenCalledTimes(1);
        expect(screen.queryByRole("img")).not.toBeInTheDocument();
        expect(screen.getByText("Fallback icon")).toBeInTheDocument();

        rerender(<Image src="/ok.jpg" fallback={<span>Fallback icon</span>} alt="A photo" />);
        expect(screen.getByAltText("A photo").getAttribute("src")).toBe("/ok.jpg");
    });

    it("keeps a ReactNode fallback when returning to the src that already failed", () => {
        const { rerender } = render(
            <Image src="/bad.jpg" fallback={<span>Fallback icon</span>} alt="A photo" />,
        );
        fireEvent.error(screen.getByAltText("A photo"));
        expect(screen.getByText("Fallback icon")).toBeInTheDocument();

        rerender(<Image src="/bad.jpg" fallback={<span>Fallback icon</span>} alt="A photo" />);
        expect(screen.queryByRole("img")).not.toBeInTheDocument();
        expect(screen.getByText("Fallback icon")).toBeInTheDocument();
    });
});
