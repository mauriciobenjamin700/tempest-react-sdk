import { act, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PixCheckout } from "./PixCheckout";
import type { PixCharge } from "./types";

const encoder = vi.hoisted(() => ({ loads: 0 }));

vi.mock("@/components/QRCode", async (importOriginal) => {
    encoder.loads += 1;
    return importOriginal();
});

const PNG =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

function charge(overrides: Partial<PixCharge> = {}): PixCharge {
    return {
        provider: "mercado_pago",
        provider_charge_id: "ORDTST01",
        reference: "order-1042",
        amount_cents: 10964,
        currency: "BRL",
        status: "pending",
        provider_status: "action_required",
        br_code: "00020101021226820014br.gov.bcb.pix2560pix.example/qr/v2/abc6304ABCD",
        qr_code_base64: PNG,
        qr_code_image_url: null,
        end_to_end_id: null,
        expires_at: null,
        paid_at: null,
        ...overrides,
    };
}

describe("PixCheckout QR encoder loading", () => {
    it("never loads the QR encoder for a charge that brings its own Base64 (Mercado Pago), and loads it behind a same-size, same-name box for one that does not (OpenPix)", async () => {
        const { unmount } = render(<PixCheckout charge={charge()} />);
        await act(async () => {
            await vi.dynamicImportSettled();
        });
        expect(screen.getByRole("img", { name: "QR code do Pix" }).tagName.toLowerCase()).toBe(
            "img",
        );
        expect(encoder.loads).toBe(0);
        unmount();

        render(<PixCheckout charge={charge({ qr_code_base64: null })} qrSize={180} />);
        const pending = screen.getByRole("img", { name: "QR code do Pix" });
        expect(pending.tagName.toLowerCase()).toBe("span");
        expect(pending).toHaveAttribute("aria-busy", "true");
        expect(pending).toHaveStyle({ width: "180px", height: "180px" });
        await act(async () => {
            await vi.dynamicImportSettled();
        });
        expect(encoder.loads).toBe(1);
        expect(screen.getByRole("img", { name: "QR code do Pix" }).tagName.toLowerCase()).toBe(
            "svg",
        );
    });
});
