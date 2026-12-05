import { describe, expect, it } from "vitest";

import { matchesAccept } from "./file-accept";

function file(name: string, type: string): File {
    return new File(["x"], name, { type });
}

describe("matchesAccept", () => {
    it.each([
        [".pdf", file("Relatorio.PDF", "application/pdf")],
        ["image/*", file("foto.jpg", "image/jpeg")],
        ["IMAGE/*", file("foto.png", "image/png")],
        ["text/csv", file("tabela.csv", "text/csv")],
        [".pdf, image/*", file("foto.webp", "image/webp")],
    ])("accepts a file matching %s", (accept, candidate) => {
        expect(matchesAccept(candidate, accept)).toBe(true);
    });

    it.each([
        ["image/*", file("doc.pdf", "application/pdf")],
        [".pdf", file("doc.pdf.exe", "application/octet-stream")],
        ["text/csv", file("dados.txt", "text/plain")],
        ["image/*", file("imagem", "imagex/png")],
    ])("rejects a file outside %s", (accept, candidate) => {
        expect(matchesAccept(candidate, accept)).toBe(false);
    });

    it("does not let a trailing comma accept every untyped file", () => {
        expect(matchesAccept(file("payload.bin", ""), "image/*,")).toBe(false);
        expect(matchesAccept(file("foto.png", "image/png"), "image/*,")).toBe(true);
    });

    it.each([undefined, "", " , "])("accepts everything when accept is %j", (accept) => {
        expect(matchesAccept(file("qualquer.bin", ""), accept)).toBe(true);
    });
});
