import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocationPicker } from "./LocationPicker";
import { roundPoint } from "./round-point";

describe("roundPoint", () => {
    it("rounds to 6 decimal places by default and normalizes bounds", () => {
        expect(roundPoint({ latitude: -23.55051987, longitude: -46.63330894 })).toEqual({
            latitude: -23.55052,
            longitude: -46.633309,
        });
        expect(roundPoint({ latitude: -0.0000001, longitude: 181.1234567 }, 4)).toEqual({
            latitude: 0,
            longitude: -178.8765,
        });
    });
});

describe("LocationPicker", () => {
    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it("emits rounded coordinates on map click and keeps a single SVG on external point updates", () => {
        const onChange = vi.fn();
        const { container, rerender } = render(
            <LocationPicker
                point={{ latitude: -23.5505, longitude: -46.6333 }}
                onChange={onChange}
                height={300}
                tileUrl="https://tiles.example/{z}/{x}/{y}.png"
                tileAttribution="© OpenStreetMap"
            />,
        );

        const svg = container.querySelector("svg") as SVGSVGElement;
        vi.spyOn(svg, "getBoundingClientRect").mockReturnValue({
            left: 0,
            top: 0,
            width: 600,
            height: 300,
            right: 600,
            bottom: 300,
            x: 0,
            y: 0,
            toJSON: () => ({}),
        });

        expect(screen.getByText("© OpenStreetMap")).toBeInTheDocument();
        expect(screen.getByText("-23.550500, -46.633300")).toBeInTheDocument();

        fireEvent.click(svg, { clientX: 350, clientY: 120 });
        expect(onChange).toHaveBeenCalledTimes(1);
        const emitted = onChange.mock.calls[0][0];
        expect(String(emitted.latitude).split(".")[1]?.length ?? 0).toBeLessThanOrEqual(6);
        expect(String(emitted.longitude).split(".")[1]?.length ?? 0).toBeLessThanOrEqual(6);

        rerender(
            <LocationPicker
                point={{ latitude: -22.9068, longitude: -43.1729 }}
                onChange={onChange}
                height={300}
            />,
        );
        expect(container.querySelector("svg")).toBe(svg);
        expect(screen.getByText("-22.906800, -43.172900")).toBeInTheDocument();
    });

    it("adjusts the pin with arrow keys and pointer drag", () => {
        const onChange = vi.fn();
        const { container } = render(
            <LocationPicker
                point={{ latitude: -23.55, longitude: -46.63 }}
                onChange={onChange}
                height={300}
            />,
        );

        const svg = container.querySelector("svg") as SVGSVGElement;
        vi.spyOn(svg, "getBoundingClientRect").mockReturnValue({
            left: 0,
            top: 0,
            width: 600,
            height: 300,
            right: 600,
            bottom: 300,
            x: 0,
            y: 0,
            toJSON: () => ({}),
        });

        const pin = screen.getByRole("button", { name: /Marcador de localização/ });
        fireEvent.keyDown(pin, { key: "ArrowUp" });
        expect(onChange).toHaveBeenLastCalledWith({ latitude: -23.5499, longitude: -46.63 });

        fireEvent.keyDown(pin, { key: "ArrowRight", shiftKey: true });
        expect(onChange).toHaveBeenLastCalledWith({ latitude: -23.55, longitude: -46.629 });

        fireEvent.pointerDown(pin, { pointerId: 1, clientX: 300, clientY: 150 });
        fireEvent.pointerMove(pin, { pointerId: 1, clientX: 340, clientY: 130 });
        fireEvent.pointerUp(pin, { pointerId: 1, clientX: 340, clientY: 130 });
        expect(onChange).toHaveBeenCalledTimes(3);
    });

    it("handles geolocation success and stops loading with a message when denied", () => {
        const onChange = vi.fn();
        const getCurrentPosition = vi.fn(
            (_success: PositionCallback, error?: PositionErrorCallback | null) => {
                error?.({
                    code: 1,
                    message: "Denied",
                    PERMISSION_DENIED: 1,
                    POSITION_UNAVAILABLE: 2,
                    TIMEOUT: 3,
                } as GeolocationPositionError);
            },
        );
        Object.defineProperty(navigator, "geolocation", {
            configurable: true,
            value: { getCurrentPosition },
        });

        render(<LocationPicker point={null} onChange={onChange} />);
        const button = screen.getByRole("button", { name: "Usar minha localização" });
        fireEvent.click(button);
        expect(button).not.toBeDisabled();
        expect(screen.getByRole("alert")).toHaveTextContent("Permissão de localização recusada");

        getCurrentPosition.mockImplementationOnce((success: PositionCallback) => {
            success({
                coords: { latitude: -23.5505199, longitude: -46.6333088 },
            } as GeolocationPosition);
        });
        fireEvent.click(button);
        expect(onChange).toHaveBeenCalledWith({ latitude: -23.55052, longitude: -46.633309 });
    });
});
