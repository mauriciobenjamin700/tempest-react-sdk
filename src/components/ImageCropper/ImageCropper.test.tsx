import { act, createEvent, fireEvent, render, screen } from "@testing-library/react";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Strip CSS comments before matching rules.
 *
 * Not cosmetic: a comment that quotes CSS — this file's own explanation quotes
 * `img { max-height: 100% }` — carries a brace that closes a rule match early, so
 * the assertion reads a truncated body and fails on a declaration that is present.
 *
 * @param css - Stylesheet source.
 * @returns The source with comments removed.
 */
function stripComments(css: string): string {
    return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

/**
 * Collect every CSS module under a directory.
 *
 * @param dir - Directory to walk.
 * @param out - Accumulator.
 * @returns Absolute paths of the `*.module.css` files found.
 */
function collectCssModules(dir: string, out: string[] = []): string[] {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) collectCssModules(path, out);
        else if (entry.name.endsWith(".module.css")) out.push(path);
    }
    return out;
}

import { ImageCropper, type ImageCropperHandle } from "./ImageCropper";

const FRAME = 300;
const NATURAL = { width: 800, height: 400 };

let drawImage: ReturnType<typeof vi.fn>;
let toBlob: ReturnType<typeof vi.fn>;
let contextAvailable: boolean;

beforeEach(() => {
    contextAvailable = true;
    drawImage = vi.fn();
    toBlob = vi.fn((callback: BlobCallback) => callback(new Blob(["x"], { type: "image/png" })));

    // jsdom implements neither `getContext` nor `toBlob`; the crop path needs both.
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() =>
        contextAvailable ? ({ drawImage } as unknown as CanvasRenderingContext2D) : null,
    );
    Object.defineProperty(HTMLCanvasElement.prototype, "toBlob", {
        configurable: true,
        writable: true,
        value: toBlob,
    });

    // jsdom does no layout, so the frame would measure 0 and all crop maths would
    // collapse to zero.
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(FRAME);
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(FRAME);

    Object.defineProperty(URL, "createObjectURL", {
        configurable: true,
        writable: true,
        value: vi.fn(() => "blob:mock"),
    });
    Object.defineProperty(URL, "revokeObjectURL", {
        configurable: true,
        writable: true,
        value: vi.fn(),
    });
});

afterEach(() => {
    vi.restoreAllMocks();
});

/** Render the cropper and report the image its natural size has loaded. */
function renderCropper(props: Partial<React.ComponentProps<typeof ImageCropper>> = {}) {
    const utils = render(<ImageCropper src="/photo.jpg" {...props} />);
    const image = utils.container.querySelector("img") as HTMLImageElement;
    Object.defineProperty(image, "naturalWidth", { value: NATURAL.width, configurable: true });
    Object.defineProperty(image, "naturalHeight", { value: NATURAL.height, configurable: true });
    act(() => {
        fireEvent.load(image);
    });
    return { ...utils, image };
}

/**
 * The pan offset currently applied, parsed out of the inline transform.
 *
 * The `y` is optional because jsdom 31 serializes `translate(40px, 0px)` the way
 * CSSOM says to, as `translate(40px)`; a missing `y` is a zero, not a parse failure.
 */
function offsetOf(image: HTMLElement): { x: number; y: number } {
    const match = /translate\((-?[\d.]+)px(?:, (-?[\d.]+)px)?\)/.exec(image.style.transform);
    return match ? { x: Number(match[1]), y: Number(match[2] ?? 0) } : { x: NaN, y: NaN };
}

const frame = () => screen.getByRole("group", { name: "Área de recorte" });

describe("ImageCropper — loading the source", () => {
    it("renders a URL source directly", () => {
        const { image } = renderCropper();
        expect(image).toHaveAttribute("src", "/photo.jpg");
    });

    it("creates an object URL for a File and revokes it on unmount", () => {
        const file = new File(["x"], "photo.png", { type: "image/png" });
        const { unmount } = render(<ImageCropper src={file} />);
        expect(URL.createObjectURL).toHaveBeenCalledWith(file);
        unmount();
        expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:mock");
    });

    it("revokes the previous object URL when the source changes", () => {
        const first = new File(["a"], "a.png", { type: "image/png" });
        const second = new File(["b"], "b.png", { type: "image/png" });
        const { rerender } = render(<ImageCropper src={first} />);
        rerender(<ImageCropper src={second} />);
        expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:mock");
    });

    it("sizes the image to cover the frame once it loads", () => {
        const { image } = renderCropper();
        // 800×400 covering a 300×300 frame scales by 0.75.
        expect(image.style.width).toBe("600px");
        expect(image.style.height).toBe("300px");
    });

    it("gives the image an empty alt — it is a crop surface, not content", () => {
        const { image } = renderCropper();
        expect(image).toHaveAttribute("alt", "");
    });

    it("disables the controls until the image has loaded", () => {
        render(<ImageCropper src="/photo.jpg" />);
        expect(screen.getByLabelText("Zoom")).toBeDisabled();
        expect(screen.getByRole("button", { name: "Centralizar" })).toBeDisabled();
    });
});

describe("ImageCropper — panning", () => {
    it("follows a pointer drag along the axis with overflow", () => {
        const { image } = renderCropper();
        fireEvent.pointerDown(frame(), { pointerId: 1, clientX: 100, clientY: 100 });
        fireEvent.pointerMove(frame(), { pointerId: 1, clientX: 140, clientY: 100 });
        expect(offsetOf(image).x).toBe(40);
    });

    it("refuses to pan along an axis with no overflow — it would expose background", () => {
        const { image } = renderCropper();
        fireEvent.pointerDown(frame(), { pointerId: 1, clientX: 100, clientY: 100 });
        fireEvent.pointerMove(frame(), { pointerId: 1, clientX: 100, clientY: 180 });
        // The image is exactly as tall as the frame at zoom 1.
        expect(offsetOf(image).y).toBe(0);
    });

    it("clamps at the edge instead of letting the image slide away", () => {
        const { image } = renderCropper();
        fireEvent.pointerDown(frame(), { pointerId: 1, clientX: 0, clientY: 0 });
        fireEvent.pointerMove(frame(), { pointerId: 1, clientX: 5000, clientY: 0 });
        // Overflow is (600 - 300) / 2 = 150.
        expect(offsetOf(image).x).toBe(150);
    });

    it("ignores moves from a different pointer mid-drag", () => {
        const { image } = renderCropper();
        fireEvent.pointerDown(frame(), { pointerId: 1, clientX: 100, clientY: 100 });
        fireEvent.pointerMove(frame(), { pointerId: 2, clientX: 200, clientY: 100 });
        expect(offsetOf(image).x).toBe(0);
    });

    it("stops panning after the pointer is released", () => {
        const { image } = renderCropper();
        fireEvent.pointerDown(frame(), { pointerId: 1, clientX: 100, clientY: 100 });
        fireEvent.pointerMove(frame(), { pointerId: 1, clientX: 130, clientY: 100 });
        fireEvent.pointerUp(frame(), { pointerId: 1 });
        fireEvent.pointerMove(frame(), { pointerId: 1, clientX: 200, clientY: 100 });
        expect(offsetOf(image).x).toBe(30);
    });
});

describe("ImageCropper — zoom", () => {
    it("zooms from the slider and grows the displayed image", () => {
        const { image } = renderCropper();
        fireEvent.change(screen.getByLabelText("Zoom"), { target: { value: "2" } });
        expect(image.style.width).toBe("1200px");
    });

    it("clamps zoom to the 1…maxZoom range", () => {
        const { image } = renderCropper({ maxZoom: 2 });
        fireEvent.change(screen.getByLabelText("Zoom"), { target: { value: "9" } });
        expect(image.style.width).toBe("1200px");
        fireEvent.change(screen.getByLabelText("Zoom"), { target: { value: "0.1" } });
        expect(image.style.width).toBe("600px");
    });

    it("re-clamps the offset when zooming back out", () => {
        const { image } = renderCropper();
        fireEvent.change(screen.getByLabelText("Zoom"), { target: { value: "3" } });
        fireEvent.pointerDown(frame(), { pointerId: 1, clientX: 0, clientY: 0 });
        fireEvent.pointerMove(frame(), { pointerId: 1, clientX: 5000, clientY: 5000 });
        expect(offsetOf(image).y).toBeGreaterThan(0);

        fireEvent.change(screen.getByLabelText("Zoom"), { target: { value: "1" } });
        // At zoom 1 there is no vertical overflow left, so the offset must collapse.
        expect(offsetOf(image).y).toBe(0);
    });

    it("zooms on wheel, in on scroll-up and out on scroll-down", () => {
        const { image } = renderCropper();
        fireEvent.wheel(frame(), { deltaY: -100 });
        const zoomedIn = parseFloat(image.style.width);
        expect(zoomedIn).toBeGreaterThan(600);
        fireEvent.wheel(frame(), { deltaY: 100 });
        expect(parseFloat(image.style.width)).toBeLessThan(zoomedIn);
    });

    it("cancels the wheel scroll, so the page does not scroll while zooming", () => {
        renderCropper();
        const event = createEvent.wheel(frame(), { deltaY: -100, cancelable: true });
        fireEvent(frame(), event);
        expect(event.defaultPrevented).toBe(true);
    });
});

describe("ImageCropper — keyboard", () => {
    it("pans with the arrow keys", () => {
        const { image } = renderCropper();
        fireEvent.keyDown(frame(), { key: "ArrowRight" });
        expect(offsetOf(image).x).toBe(12);
        fireEvent.keyDown(frame(), { key: "ArrowLeft" });
        expect(offsetOf(image).x).toBe(0);
    });

    it("moves in bigger steps with Shift held", () => {
        const { image } = renderCropper();
        fireEvent.keyDown(frame(), { key: "ArrowRight", shiftKey: true });
        expect(offsetOf(image).x).toBe(48);
    });

    it("zooms with + and -", () => {
        const { image } = renderCropper();
        fireEvent.keyDown(frame(), { key: "+" });
        expect(parseFloat(image.style.width)).toBeGreaterThan(600);
        fireEvent.keyDown(frame(), { key: "-" });
        expect(parseFloat(image.style.width)).toBeCloseTo(600, 1);
    });

    it("recentres with 0", () => {
        const { image } = renderCropper();
        fireEvent.keyDown(frame(), { key: "ArrowRight", shiftKey: true });
        fireEvent.keyDown(frame(), { key: "+" });
        fireEvent.keyDown(frame(), { key: "0" });
        expect(offsetOf(image)).toEqual({ x: 0, y: 0 });
        expect(image.style.width).toBe("600px");
    });

    it("leaves unrelated keys alone", () => {
        const { image } = renderCropper();
        fireEvent.keyDown(frame(), { key: "a" });
        expect(offsetOf(image)).toEqual({ x: 0, y: 0 });
    });

    it("is focusable and describes its own shortcuts", () => {
        renderCropper();
        expect(frame()).toHaveAttribute("tabIndex", "0");
        expect(frame()).toHaveAccessibleDescription(/Setas movem/);
    });
});

describe("ImageCropper — exporting", () => {
    it("draws the crop region from the natural pixels and resolves a Blob", async () => {
        const ref = createRef<ImageCropperHandle>();
        render(<ImageCropper ref={ref} src="/photo.jpg" />);
        const image = document.querySelector("img") as HTMLImageElement;
        Object.defineProperty(image, "naturalWidth", { value: 800, configurable: true });
        Object.defineProperty(image, "naturalHeight", { value: 400, configurable: true });
        act(() => {
            fireEvent.load(image);
        });

        const blob = await ref.current!.crop();
        expect(blob).toBeInstanceOf(Blob);
        // Centre square of an 800×400 source, exported 1:1.
        expect(drawImage).toHaveBeenCalledWith(image, 200, 0, 400, 400, 0, 0, 400, 400);
    });

    it("caps the output at maxSize while keeping the ratio", async () => {
        const ref = createRef<ImageCropperHandle>();
        render(<ImageCropper ref={ref} src="/photo.jpg" maxSize={100} />);
        const image = document.querySelector("img") as HTMLImageElement;
        Object.defineProperty(image, "naturalWidth", { value: 800, configurable: true });
        Object.defineProperty(image, "naturalHeight", { value: 400, configurable: true });
        act(() => {
            fireEvent.load(image);
        });

        await ref.current!.crop();
        const [, , , , , , , outW, outH] = drawImage.mock.calls[0];
        expect([outW, outH]).toEqual([100, 100]);
    });

    it("forwards the requested type and quality to the encoder", async () => {
        const ref = createRef<ImageCropperHandle>();
        render(
            <ImageCropper ref={ref} src="/photo.jpg" outputType="image/jpeg" outputQuality={0.5} />,
        );
        const image = document.querySelector("img") as HTMLImageElement;
        Object.defineProperty(image, "naturalWidth", { value: 400, configurable: true });
        Object.defineProperty(image, "naturalHeight", { value: 400, configurable: true });
        act(() => {
            fireEvent.load(image);
        });

        await ref.current!.crop();
        expect(toBlob).toHaveBeenCalledWith(expect.any(Function), "image/jpeg", 0.5);
    });

    it("resolves null instead of throwing before the image has loaded", async () => {
        const ref = createRef<ImageCropperHandle>();
        render(<ImageCropper ref={ref} src="/photo.jpg" />);
        await expect(ref.current!.crop()).resolves.toBeNull();
    });

    it("resolves null when no 2D context is available", async () => {
        contextAvailable = false;
        const ref = createRef<ImageCropperHandle>();
        render(<ImageCropper ref={ref} src="/photo.jpg" />);
        const image = document.querySelector("img") as HTMLImageElement;
        Object.defineProperty(image, "naturalWidth", { value: 400, configurable: true });
        Object.defineProperty(image, "naturalHeight", { value: 400, configurable: true });
        act(() => {
            fireEvent.load(image);
        });
        await expect(ref.current!.crop()).resolves.toBeNull();
    });

    it("exposes reset on the handle", () => {
        const ref = createRef<ImageCropperHandle>();
        const { container } = render(<ImageCropper ref={ref} src="/photo.jpg" />);
        const image = container.querySelector("img") as HTMLImageElement;
        Object.defineProperty(image, "naturalWidth", { value: 800, configurable: true });
        Object.defineProperty(image, "naturalHeight", { value: 400, configurable: true });
        act(() => {
            fireEvent.load(image);
        });
        fireEvent.keyDown(frame(), { key: "ArrowRight" });
        act(() => ref.current!.reset());
        expect(offsetOf(image)).toEqual({ x: 0, y: 0 });
    });
});

describe("ImageCropper — reporting and options", () => {
    it("reports every crop change", () => {
        const onCropChange = vi.fn();
        renderCropper({ onCropChange });
        fireEvent.keyDown(frame(), { key: "ArrowRight" });
        expect(onCropChange).toHaveBeenCalledWith({ zoom: 1, offset: { x: 12, y: 0 } });
    });

    it("does not report a pan that changed nothing", () => {
        const onCropChange = vi.fn();
        renderCropper({ onCropChange });
        // No vertical overflow, so this is a no-op.
        fireEvent.keyDown(frame(), { key: "ArrowDown" });
        expect(onCropChange).not.toHaveBeenCalled();
    });

    it("applies the requested aspect ratio to the frame", () => {
        renderCropper({ aspect: 16 / 9 });
        // jsdom serializes the shorthand as "<ratio> / 1".
        expect(parseFloat(frame().style.aspectRatio)).toBeCloseTo(16 / 9, 5);
    });

    it("accepts a custom accessible name", () => {
        renderCropper({ label: "Foto do documento" });
        expect(screen.getByRole("group", { name: "Foto do documento" })).toBeInTheDocument();
    });

    it("recentres from the Centralizar button", () => {
        const { image } = renderCropper();
        fireEvent.keyDown(frame(), { key: "ArrowRight" });
        fireEvent.click(screen.getByRole("button", { name: "Centralizar" }));
        expect(offsetOf(image)).toEqual({ x: 0, y: 0 });
    });
});

describe("ImageCropper — an image with no intrinsic size", () => {
    it("stays unloaded, so the controls do not enable over an unusable image", () => {
        const { container } = render(<ImageCropper src="/broken.svg" />);
        const image = container.querySelector("img") as HTMLImageElement;
        // An SVG without a viewBox decodes fine and reports 0×0.
        Object.defineProperty(image, "naturalWidth", { value: 0, configurable: true });
        Object.defineProperty(image, "naturalHeight", { value: 0, configurable: true });
        act(() => {
            fireEvent.load(image);
        });

        expect(screen.getByLabelText("Zoom")).toBeDisabled();
        expect(screen.getByRole("button", { name: "Centralizar" })).toBeDisabled();
        expect(image.style.width).toBe("");
    });

    it("resolves null from crop() rather than exporting a zero-size canvas", async () => {
        const ref = createRef<ImageCropperHandle>();
        const { container } = render(<ImageCropper ref={ref} src="/broken.svg" />);
        const image = container.querySelector("img") as HTMLImageElement;
        Object.defineProperty(image, "naturalWidth", { value: 0, configurable: true });
        Object.defineProperty(image, "naturalHeight", { value: 0, configurable: true });
        act(() => {
            fireEvent.load(image);
        });
        await expect(ref.current!.crop()).resolves.toBeNull();
    });
});

describe("ImageCropper — before the image reports its size", () => {
    it("ignores a zoom key, because there is nothing to scale yet", () => {
        render(<ImageCropper src="/photo.jpg" />);

        fireEvent.keyDown(frame(), { key: "+" });

        const image = screen.getByRole("presentation", { hidden: true });
        expect(image.style.width).toBe("");
    });

    it("ignores a pointer drag, because there is nothing to pan yet", () => {
        const { container } = render(<ImageCropper src="/photo.jpg" />);
        const image = container.querySelector("img") as HTMLImageElement;

        fireEvent.pointerDown(frame(), { pointerId: 1, clientX: 0, clientY: 0 });
        fireEvent.pointerMove(frame(), { pointerId: 1, clientX: 40, clientY: 0 });

        expect(image.style.transform).not.toContain("translate(40px");
    });
});

describe("ImageCropper — the drag that is not ours", () => {
    it("ignores a release from a pointer that never started the drag", () => {
        const { image } = renderCropper();

        fireEvent.pointerDown(frame(), { pointerId: 1, clientX: 0, clientY: 0 });
        fireEvent.pointerUp(frame(), { pointerId: 2 });
        fireEvent.pointerMove(frame(), { pointerId: 1, clientX: -40, clientY: 0 });

        expect(offsetOf(image).x, "the original drag is still live").toBeLessThan(0);
    });

    it("renders a round frame when asked for one", () => {
        const { container } = render(<ImageCropper src="/photo.jpg" shape="circle" />);
        const region = container.querySelector('[role="group"]') as HTMLElement;
        expect(region.className).toContain("circle");
    });
});

describe("ImageCropper — measuring the frame with a ResizeObserver", () => {
    /**
     * jsdom ships no `ResizeObserver`, so the observe branch never runs there.
     * This double records the subscription and exposes the callback, which is
     * what lets a frame resize be simulated.
     */
    function stubResizeObserver(): { fire: () => void; disconnected: () => number } {
        let callback: (() => void) | null = null;
        let disconnects = 0;
        class FakeResizeObserver {
            constructor(handler: () => void) {
                callback = handler;
            }
            observe(): void {}
            unobserve(): void {}
            disconnect(): void {
                disconnects += 1;
            }
        }
        vi.stubGlobal("ResizeObserver", FakeResizeObserver);
        return { fire: () => callback?.(), disconnected: () => disconnects };
    }

    it("re-measures the frame on resize and stops observing when it unmounts", () => {
        const observer = stubResizeObserver();
        const { image, unmount } = renderCropper();
        const before = image.style.width;

        act(() => observer.fire());
        expect(image.style.width).toBe(before);

        unmount();
        expect(observer.disconnected()).toBe(1);
        vi.unstubAllGlobals();
    });

    it("crops nothing when the frame has collapsed to no area", async () => {
        vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(0);
        vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(0);
        const ref = createRef<ImageCropperHandle>();
        renderCropper({ ref });

        await expect(ref.current?.crop()).resolves.toBeNull();
    });
});

describe("the preview image against an app's own reset", () => {
    const css = stripComments(readFileSync(join(__dirname, "ImageCropper.module.css"), "utf8"));

    /**
     * The image is sized inline from the zoom, so either `max-*` cap silently
     * overrides it, and an app reset carrying `img { max-height: 100% }` is enough.
     *
     * The defect this pins was invisible by construction: `crop()` builds its
     * rectangle from `computeCropRect({ image: natural, ... })` and never reads the
     * rendered element, so the export stayed correct while the preview was squashed
     * on one axis. Nothing pointed at the CSS: it took measuring `clientHeight`
     * against `style.height` to find. jsdom computes no layout, so the assertions
     * have to be on the declarations rather than on the rendered box.
     *
     * The first version of this test assumed a 0-0-1 element rule meets no
     * competition on this node, so the class rule was enough. That stopped being
     * true when the SDK CSS moved into `@layer tempest.components`: an unlayered
     * app rule beats a layered one whatever the specificity. Measured in
     * transport-frontend, whose global CSS carries `img { max-width: 100% }`: an
     * 800x500 image at zoom 3 asked for 1709x1068 inline and rendered 356x1068.
     * The caps now live inline too, which sits above every author layer.
     */
    it("sets both caps inline, where no app rule can override them", () => {
        const { image } = renderCropper();
        expect(image.style.maxWidth).toBe("none");
        expect(image.style.maxHeight).toBe("none");
    });

    it("keeps both caps in the class rule for the scoped build", () => {
        const rule = /\.image\s*\{([\s\S]*?)\}/.exec(css)?.[1] ?? "";
        expect(rule).toMatch(/max-width:\s*none/);
        expect(rule).toMatch(/max-height:\s*none/);
    });
});

/**
 * The same trap, for every component that ships one.
 *
 * A rule that neutralises one cap and not the other is the shape of the bug above,
 * whatever component it appears in: it says the element is sized by something other
 * than the cascade, and then leaves the other axis open to the app.
 */
describe("every CSS module in the SDK", () => {
    const modules = collectCssModules(join(__dirname, "..", ".."));

    it("neutralises max-width and max-height together, or neither", () => {
        const unpaired: string[] = [];
        for (const file of modules) {
            const css = stripComments(readFileSync(file, "utf8"));
            for (const match of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
                const body = match[2] ?? "";
                const width = /max-width:\s*none/.test(body);
                const height = /max-height:\s*none/.test(body);
                if (width !== height) {
                    const selector = (match[1] ?? "").trim().split("\n").pop()?.trim();
                    unpaired.push(`${relative(join(__dirname, "..", ".."), file)} — ${selector}`);
                }
            }
        }
        expect(unpaired).toEqual([]);
    });
});
