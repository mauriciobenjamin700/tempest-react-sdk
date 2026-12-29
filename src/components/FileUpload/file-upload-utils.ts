import { useEffect, useState } from "react";
import { matchesAccept } from "@/utils/file-accept";

/** Reason a file was rejected before entering the list. */
export type FileUploadRejectReason = "size" | "type" | "count";

/** Entry emitted by `onReject`. */
export interface FileUploadRejection {
    file: File;
    reason: FileUploadRejectReason;
}

/**
 * Formats a byte length using binary units (`B`, `KB`, `MB`).
 *
 * @param bytes - File size in bytes.
 * @returns Human-readable size label.
 */
export function formatFileSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Options for {@link validateIncomingFiles}. */
export interface ValidateIncomingFilesOptions {
    incoming: FileList | readonly File[];
    accept?: string;
    maxSize?: number;
    remaining: number;
}

/**
 * Filters incoming files by `accept`, `maxSize` and remaining slot count.
 *
 * Validation runs in order (`type` -> `size` -> `count`) so an invalid file
 * never consumes a remaining slot from `maxFiles`.
 *
 * @param options - Incoming files and validation limits.
 * @returns Accepted and rejected lists.
 */
export function validateIncomingFiles({
    incoming,
    accept,
    maxSize,
    remaining,
}: ValidateIncomingFilesOptions): {
    accepted: File[];
    rejected: FileUploadRejection[];
} {
    const accepted: File[] = [];
    const rejected: FileUploadRejection[] = [];
    let slotsLeft = remaining;

    for (const file of Array.from(incoming)) {
        if (!matchesAccept(file, accept)) {
            rejected.push({ file, reason: "type" });
            continue;
        }
        if (maxSize !== undefined && maxSize > 0 && file.size > maxSize) {
            rejected.push({ file, reason: "size" });
            continue;
        }
        if (slotsLeft <= 0) {
            rejected.push({ file, reason: "count" });
            continue;
        }
        accepted.push(file);
        slotsLeft -= 1;
    }

    return { accepted, rejected };
}

/**
 * Writes an explicit list of files into a native `<input type="file">` via
 * `DataTransfer` so multipart form submissions match the UI after filtering or
 * removing an item from a multi-file selection.
 *
 * @param input - Target file input element.
 * @param files - Files that should remain assigned to the input.
 */
export function syncInputFiles(input: HTMLInputElement | null, files: readonly File[]): void {
    if (!input || typeof DataTransfer === "undefined") return;
    const transfer = new DataTransfer();
    for (const file of files) {
        transfer.items.add(file);
    }
    input.files = transfer.files;
}

/**
 * Manages local `blob:` preview URLs for image files and revokes every URL when
 * its file leaves `files` or when the component unmounts.
 *
 * @param files - Currently displayed files.
 * @param enabled - When `false`, no object URLs are allocated.
 * @returns Map from `File` instance to its active object URL.
 */
export function useObjectUrlPreviews(files: readonly File[], enabled: boolean): Map<File, string> {
    const [previews, setPreviews] = useState<Map<File, string>>(() => new Map());

    useEffect(() => {
        const canCreate =
            enabled && typeof URL !== "undefined" && typeof URL.createObjectURL === "function";
        const canRevoke = typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function";

        const created: string[] = [];
        const next = new Map<File, string>();
        if (canCreate) {
            for (const file of files) {
                if (!file.type.startsWith("image/")) continue;
                const url = URL.createObjectURL(file);
                created.push(url);
                next.set(file, url);
            }
        }
        setPreviews(next);

        return () => {
            if (!canRevoke) return;
            for (const url of created) {
                URL.revokeObjectURL(url);
            }
        };
    }, [files, enabled]);

    return previews;
}
