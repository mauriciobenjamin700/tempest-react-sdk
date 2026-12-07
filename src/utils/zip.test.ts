import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it, vi, type MockInstance } from "vitest";
import { createZip } from "./zip";
import type { ZipProgress } from "./zip";
import { writeXlsx } from "./xlsx";

async function unzipBlob(blob: Blob): Promise<Record<string, Uint8Array>> {
    return unzipSync(new Uint8Array(await blob.arrayBuffer()));
}

async function methods(blob: Blob): Promise<Record<string, number>> {
    const found: Record<string, number> = {};
    unzipSync(new Uint8Array(await blob.arrayBuffer()), {
        filter: (file) => {
            found[file.name] = file.compression;
            return false;
        },
    });
    return found;
}

function pseudoRandom(length: number): Uint8Array {
    const bytes = new Uint8Array(length);
    let state = 0x2545f491;
    for (let i = 0; i < length; i++) {
        state ^= state << 13;
        state ^= state >>> 17;
        state ^= state << 5;
        bytes[i] = state & 0xff;
    }
    return bytes;
}

/**
 * Make every `performance.now()` read land a full second after the previous one,
 * so `createZip` finds its 8 ms slice spent after every 64 KB chunk and yields.
 *
 * The yield tests used to get their yields from wall time: a 4–8 MiB level-6
 * deflate takes long enough that the slice runs out on its own. That made them
 * the slowest tests in the file and, with the machine loaded, the deflate alone
 * outlasted Vitest's 5 s timeout (#869). Stepping the clock asserts the same
 * property — the work is cut into slices with a macrotask between them — on a
 * fixture of a few chunks, whatever the speed of the machine.
 *
 * @returns The spy; call `mockRestore()` when done.
 */
function stepClock(): MockInstance<() => number> {
    let now = 0;
    return vi.spyOn(performance, "now").mockImplementation(() => (now += 1000));
}

describe("createZip", () => {
    it("round-trips strings, bytes and Blobs, in a Blob of type application/zip", async () => {
        const sheet = writeXlsx(["Animal", "Grau"], [["Ovelha 12", 3]]);
        const blob = await createZip([
            { path: "leia-me.txt", data: "Exportação — ç, ã, é" },
            { path: "historico.xlsx", data: sheet },
            { path: "fotos/1.bin", data: new Blob([new Uint8Array([1, 2, 3])]) },
        ]);
        expect(blob.type).toBe("application/zip");
        const files = await unzipBlob(blob);
        expect(strFromU8(files["leia-me.txt"] as Uint8Array)).toBe("Exportação — ç, ã, é");
        expect(files["historico.xlsx"]).toEqual(sheet);
        expect(Array.from(files["fotos/1.bin"] as Uint8Array)).toEqual([1, 2, 3]);
    });

    it("reports progress in input bytes, monotonic, ending at the total", async () => {
        const big = pseudoRandom(300 * 1024);
        const calls: ZipProgress[] = [];
        await createZip(
            [
                { path: "a.csv", data: "x".repeat(100 * 1024) },
                { path: "b.bin", data: big },
            ],
            { onProgress: (progress) => calls.push(progress) },
        );
        const total = 100 * 1024 + big.length;
        expect(calls.length).toBeGreaterThan(2);
        expect(calls.every((call) => call.total === total)).toBe(true);
        for (let i = 1; i < calls.length; i++) {
            expect(calls[i]!.loaded).toBeGreaterThanOrEqual(calls[i - 1]!.loaded);
        }
        expect(calls.at(-1)).toEqual({ loaded: total, total });
    });

    it("counts a Blob and a string by their byte size before reading them", async () => {
        const calls: ZipProgress[] = [];
        await createZip(
            [
                { path: "a.txt", data: "ção" },
                { path: "b.bin", data: new Blob([new Uint8Array(10)]) },
            ],
            { onProgress: (progress) => calls.push(progress) },
        );
        expect(calls[0]?.total).toBe(5 + 10);
    });

    it("stores already-compressed formats and deflates the rest", async () => {
        const blob = await createZip([
            { path: "fotos/a.JPG", data: pseudoRandom(1024) },
            { path: "video.mp4", data: pseudoRandom(1024) },
            { path: "dados.csv", data: "a;b\n".repeat(500) },
        ]);
        expect(await methods(blob)).toEqual({ "fotos/a.JPG": 0, "video.mp4": 0, "dados.csv": 8 });
    });

    it("lets an entry level override both the archive level and the automatic store", async () => {
        const blob = await createZip(
            [
                { path: "a.jpg", data: pseudoRandom(64), level: 9 },
                { path: "b.csv", data: "a;b\n".repeat(50) },
                { path: "c.csv", data: "a;b\n".repeat(50), level: 6 },
            ],
            { level: 0 },
        );
        expect(await methods(blob)).toEqual({ "a.jpg": 8, "b.csv": 0, "c.csv": 8 });
    });

    it("compresses repetitive text far below its size", async () => {
        const text = "2026-11-15;Fazenda Boa Vista;FAMACHA 3\n".repeat(20_000);
        const blob = await createZip([{ path: "historico.csv", data: text }]);
        expect(blob.size).toBeLessThan(text.length / 50);
    });

    it("writes empty files and an empty archive", async () => {
        const files = await unzipBlob(await createZip([{ path: "vazio.txt", data: "" }]));
        expect(files["vazio.txt"]).toEqual(new Uint8Array(0));
        expect(await unzipBlob(await createZip([]))).toEqual({});
    });

    it("refuses empty and duplicate paths before reading anything", async () => {
        await expect(createZip([{ path: "", data: "x" }])).rejects.toThrow(TypeError);
        await expect(
            createZip([
                { path: "a.txt", data: "1" },
                { path: "a.txt", data: "2" },
            ]),
        ).rejects.toThrow(/duplicate path "a.txt"/);
    });

    it.each([
        ["a parent segment at the start", "../evil.sh"],
        ["a parent segment in the middle", "fotos/../../evil.sh"],
        ["a lone parent segment", ".."],
        ["a trailing parent segment", "fotos/.."],
        ["an absolute POSIX path", "/etc/passwd"],
        ["a Windows drive path with a backslash", "C:\\Windows\\evil.exe"],
        ["a Windows drive path with a slash", "C:/Windows/evil.exe"],
        ["a drive-relative Windows path", "c:evil.exe"],
        ["a backslash separator", "fotos\\a.jpg"],
        ["a leading backslash", "\\evil.sh"],
        ["a NUL byte", "a.txt\u0000.jpg"],
    ])("refuses %s, which a naive extractor turns into zip-slip", async (_label, path) => {
        await expect(createZip([{ path, data: "x" }])).rejects.toThrow(TypeError);
    });

    /**
     * Security audit run-16 §6 (#657): Unicode look-alikes of `.`, `/`, `\`
     * and `:` passed the ASCII checks. An extractor that converts names to
     * the Windows ANSI code page with best-fit mapping, or one that applies
     * NFKC, turns them back into the separators the checks refuse.
     */
    it.each([
        ["fullwidth full stops (best-fit and NFKC: ..)", "．．/evil.sh"],
        ["fullwidth full stops and reverse solidus", "．．＼evil.sh"],
        ["a division slash after ..", "..∕evil.sh"],
        ["a fraction slash after ..", "..⁄evil.sh"],
        ["one dot leaders (NFKC: ..)", "․․/evil.sh"],
        ["a two dot leader (NFKC: ..)", "fotos/‥/‥/evil.sh"],
        ["a leading fullwidth solidus", "／etc/passwd"],
        ["a yen sign after .. (best-fit 932: \\)", "..¥evil.sh"],
        ["a won sign after .. (best-fit 949: \\)", "..₩evil.sh"],
        ["a set minus after .. (best-fit: \\)", "..∖evil.sh"],
        ["a fullwidth colon drive", "C：evil.exe"],
        ["a ratio sign drive (best-fit: :)", "C∶evil.exe"],
        ["an Armenian full stop drive (best-fit: :)", "C։evil.exe"],
        ["a leading acute accent (best-fit 1253: /)", "´etc/passwd"],
    ])("refuses %s, which folds into zip-slip (#657)", async (_label, path) => {
        await expect(createZip([{ path, data: "x" }])).rejects.toThrow(TypeError);
    });

    it("keeps names whose look-alikes do not fold into an escape (#657)", async () => {
        const paths = [
            "recibo ¥1000.pdf",
            "fotos/a．b.jpg",
            "nota 1⁄2.txt",
            "․config",
            "Don´t stop.txt",
        ];
        const files = await unzipBlob(await createZip(paths.map((path) => ({ path, data: path }))));
        expect(Object.keys(files).sort()).toEqual([...paths].sort());
    });

    /**
     * #885: `WindowsBestFit` maps 344 non-ASCII code points to an ASCII letter
     * (`Ĉ` → `C`, `Ā` → `A` in 1252), so a non-ASCII character before a colon
     * can land as a drive prefix; and a conversion with `WC_DISCARDNS` drops a
     * combining mark that NFC and NFKC keep, so `..\u0301` lands as `..`. All of
     * these were accepted on `main` at `4eebe1ce` (`createZip([{ path, data }])`
     * per name over `dist/utils/zip.js`).
     */
    it.each([
        ["a circumflex C before a colon (best-fit 1252: C:)", "Ĉ:evil.exe"],
        ["a macron A drive with a slash (best-fit 1252: A:/)", "Ā:/x.txt"],
        ["a slashed O drive, which NFKD does not reduce (best-fit: O:)", "Ø:evil.exe"],
        ["a decomposed C and circumflex before a colon", "C\u0302:evil.exe"],
        ["an accented letter before a look-alike colon", "é∶evil.exe"],
        ["dot dot and a combining acute as a segment", "..\u0301/evil.sh"],
        ["a combining acute between the dots", ".\u0301./evil.sh"],
        ["a trailing dot dot with combining marks", "fotos/..\u0301\u0300"],
    ])("refuses %s, which best-fit can fold into zip-slip (#885)", async (_label, path) => {
        await expect(createZip([{ path, data: "x" }])).rejects.toThrow(TypeError);
    });

    it("keeps non-ASCII names, ASCII signs before a colon and marks that fold into a plain name (#885)", async () => {
        const paths = ["Ĉ.txt", "Ā/x.txt", "fotos/ação:1.jpg", "C\u0303aminho/x.txt", "1:2.txt"];
        const files = await unzipBlob(await createZip(paths.map((path) => ({ path, data: path }))));
        expect(Object.keys(files).sort()).toEqual([...paths].sort());
    });

    /**
     * Security audit run-20 (#901): the OEM code pages, which Unicode does not
     * publish, map `Š` to `\\` (860), `ˊ` and the combining acute to `/` (860,
     * 861, 865) and `…` to `:` (855, 866, 869). All of these built on 0.102.0
     * (`createZip([{ path, data }])` per name over `dist/utils/zip.js`).
     * `..\u0301x` was kept by #885 as the plain name `..x`; under OEM 860 it is
     * `../x`, so that assertion moved here.
     */
    it.each([
        ["a caron S after .. (OEM 860: \\)", "..Šx"],
        ["caron S separators to a UNC path (OEM 860: \\\\srv)", "ŠŠsrvŠshareŠx"],
        ["dot dot caron S twice", "a/..Š..Ševil.exe"],
        ["a leading caron S (OEM 860: absolute)", "Škoda.pdf"],
        ["a modifier acute after .. (OEM 860: /)", "..ˊx"],
        ["a leading modifier acute (OEM 860: /etc)", "ˊetcˊpasswd"],
        ["a combining acute after .. (OEM 860: /)", "..\u0301x"],
        ["an ellipsis drive (OEM 866: C:)", "C…evil.exe"],
        ["ellipses as dots (OEM 437: ..) before a caron S", "……Šx"],
    ])("refuses %s, which an OEM code page folds into zip-slip (#901)", async (_label, path) => {
        await expect(createZip([{ path, data: "x" }])).rejects.toThrow(TypeError);
    });

    it("keeps OEM look-alikes inside a folder or a name (#901)", async () => {
        const paths = [
            "fotos/Škoda.pdf",
            "cafe\u0301.txt",
            "reticências….txt",
            "notas/1∖2.txt",
            "fotos/São Paulo.jpg",
        ];
        const files = await unzipBlob(await createZip(paths.map((path) => ({ path, data: path }))));
        expect(Object.keys(files).sort()).toEqual([...paths].sort());
    });

    /**
     * Security audit run-17 §5 (#684): a segment made only of dots and spaces
     * (`...`, `.. `, ` `) passed every check. Win32 path normalization trims
     * trailing dots and spaces, so `.. ` can come back as `..` and `... ` as
     * an empty segment; whether a given extractor does it is not ours to rely
     * on, and no real file is named like that.
     */
    it.each([
        ["three dots", ".../evil.sh"],
        ["dot dot space", "fotos/.. /evil.sh"],
        ["a lone space", " /evil.sh"],
        ["a trailing space-only segment", "fotos/ "],
        ["dot space", ". /evil.sh"],
        ["space dot dot", " ../evil.sh"],
        ["fullwidth full stops (NFKC: ...)", "．．．/evil.sh"],
        ["dot dot ideographic space (NFKC: .. )", "..\u3000/evil.sh"],
    ])("refuses a segment of only dots and spaces: %s (#684)", async (_label, path) => {
        await expect(createZip([{ path, data: "x" }])).rejects.toThrow(/only of dots and spaces/);
    });

    it("refuses an unsafe path before reading any entry", async () => {
        const blob = new Blob(["x"]);
        const read = vi.spyOn(blob, "arrayBuffer");
        await expect(
            createZip([
                { path: "ok.txt", data: blob },
                { path: "../evil.sh", data: "x" },
            ]),
        ).rejects.toThrow(/unsafe path "\.\.\/evil\.sh"/);
        expect(read).not.toHaveBeenCalled();
    });

    it("keeps legitimate names, subfolders and dots inside a segment", async () => {
        const paths = [
            "fotos/a.jpg",
            "fotos/2026/11/b.png",
            "..config",
            "fotos/a..b.txt",
            "./leia-me.txt",
            "relatório final.txt",
        ];
        const files = await unzipBlob(await createZip(paths.map((path) => ({ path, data: path }))));
        expect(Object.keys(files).sort()).toEqual([...paths].sort());
    });

    /**
     * A macrotask the page queued before the build runs before the build
     * settles — which only happens if `createZip` hands the event loop back
     * between slices. Without a yield the whole build resolves on microtasks and
     * the page's message is still waiting. The clock is stepped (see
     * {@link stepClock}) so the slice runs out after each chunk on any machine.
     */
    it("yields to the event loop while it works, so the page keeps moving", async () => {
        const clock = stepClock();
        const page = new MessageChannel();
        let pageRan = false;
        page.port1.onmessage = () => {
            pageRan = true;
        };
        page.port2.postMessage(null);
        try {
            await createZip([{ path: "a.bin", data: pseudoRandom(256 * 1024) }]);
            expect(pageRan).toBe(true);
        } finally {
            clock.mockRestore();
            page.port1.close();
        }
    });

    it("rejects with the reason when aborted before starting", async () => {
        const controller = new AbortController();
        controller.abort(new Error("cancelado"));
        await expect(
            createZip([{ path: "a.txt", data: "x" }], { signal: controller.signal }),
        ).rejects.toThrow("cancelado");
    });

    /**
     * The signal is read at each yield, so this needs yields: the clock is
     * stepped (see {@link stepClock}) instead of deflating 8 MiB until wall time
     * ran the slice out, which made it load-sensitive the same way (#869).
     */
    it("stops mid-way when aborted during the build", async () => {
        const clock = stepClock();
        const controller = new AbortController();
        const onProgress = vi.fn((progress: ZipProgress) => {
            if (progress.loaded >= 256 * 1024) controller.abort(new Error("cancelado"));
        });
        try {
            await expect(
                createZip([{ path: "a.bin", data: pseudoRandom(1024 * 1024) }], {
                    signal: controller.signal,
                    onProgress,
                }),
            ).rejects.toThrow("cancelado");
        } finally {
            clock.mockRestore();
        }
        const last = onProgress.mock.calls.at(-1)?.[0];
        expect(last?.loaded).toBeLessThan(1024 * 1024);
    });

    /**
     * The stepped clock (see {@link stepClock}) makes every chunk yield, so the
     * `setTimeout` fallback is taken on each of the four chunks, rather than
     * only when a 2 MiB deflate happened to outlast the slice (#869).
     */
    it("works without MessageChannel, falling back to setTimeout", async () => {
        const clock = stepClock();
        vi.stubGlobal("MessageChannel", undefined);
        try {
            const files = await unzipBlob(
                await createZip([{ path: "a.bin", data: pseudoRandom(256 * 1024) }]),
            );
            expect(files["a.bin"]?.length).toBe(256 * 1024);
        } finally {
            vi.unstubAllGlobals();
            clock.mockRestore();
        }
    });
});
