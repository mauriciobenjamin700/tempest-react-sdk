import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MediaGallery, type MediaGalleryItem } from "./index";

const ITEMS: MediaGalleryItem[] = [
    { src: "/img-1.jpg", thumbnail: "/thumb-1.jpg", alt: "Foto 1" },
    { src: "/img-2.jpg", thumbnail: "/thumb-2.jpg", alt: "Foto 2" },
    { src: "/img-3.jpg", thumbnail: "/thumb-3.jpg", alt: "Foto 3" },
];

describe("MediaGallery (#997)", () => {
    it("renders an accessible placeholder when items is empty", () => {
        render(<MediaGallery items={[]} />);
        expect(screen.getByRole("img", { name: "Sem imagens disponíveis" })).toBeInTheDocument();
        expect(screen.getByText("Sem imagens disponíveis")).toBeInTheDocument();
    });

    it("hides thumbnails and counter when there is only one image", () => {
        render(<MediaGallery items={[ITEMS[0]]} aspectRatio="1 / 1" objectFit="cover" />);
        expect(screen.queryByRole("list", { name: "Miniaturas" })).not.toBeInTheDocument();
        expect(screen.queryByText("1 / 1")).not.toBeInTheDocument();
        expect(screen.getByAltText("Foto 1")).toHaveStyle({ objectFit: "cover" });
    });

    it("navigates across thumbnails with aria-current and updates the counter", async () => {
        const user = userEvent.setup();
        const onIndexChange = vi.fn();
        render(<MediaGallery items={ITEMS} onIndexChange={onIndexChange} />);

        expect(screen.getByText("1 / 3")).toBeInTheDocument();
        const secondThumb = screen.getByRole("button", { name: "Ver imagem 2 de 3" });
        await user.click(secondThumb);

        expect(onIndexChange).toHaveBeenCalledWith(1);
        expect(secondThumb).toHaveAttribute("aria-current", "true");
        expect(screen.getByText("2 / 3")).toBeInTheDocument();
    });

    it("opens Lightbox at the active index when zooming and renders overlay slots", async () => {
        const user = userEvent.setup();
        render(
            <MediaGallery
                items={ITEMS}
                defaultIndex={1}
                overlays={{ topLeft: <span>Novo</span> }}
            />,
        );

        expect(screen.getByText("Novo")).toBeInTheDocument();
        const zoomButtons = screen.getAllByRole("button", { name: "Ampliar imagem" });
        await user.click(zoomButtons[zoomButtons.length - 1]);

        expect(screen.getByRole("dialog")).toBeInTheDocument();
    });
});
