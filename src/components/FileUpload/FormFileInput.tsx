/**
 * @tempest-limits file-lines, props-count, function-lines — progressive-enhancement
 * cumulative file picker keeps one real `<input type="file" name={name}>` per
 * selection batch, synchronizes `input.files` through `DataTransfer` on filter
 * and removal, and adopts pre-hydration selections on mount.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { InputHTMLAttributes } from "react";
import { UPLOAD_MESSAGES } from "@/i18n/messages/upload";
import { useTempestText } from "@/i18n/use-tempest-text";
import { cn } from "@/utils/cn";
import {
    formatFileSize,
    syncInputFiles,
    useObjectUrlPreviews,
    validateIncomingFiles,
    type FileUploadRejection,
} from "./file-upload-utils";
import styles from "./FileUpload.module.css";

interface FileBatch {
    id: number;
    files: File[];
}

export interface FormFileInputProps {
    /** Shared `name` attribute applied to every `<input type="file">` submitted by the form. */
    name: string;
    label?: string;
    /** Accept attribute forwarded to each `<input type="file">`. */
    accept?: string;
    /** Allow picking multiple files per opening. Default: `true`. */
    multiple?: boolean;
    /** Optional `capture` attribute for mobile camera capture. */
    capture?: InputHTMLAttributes<HTMLInputElement>["capture"];
    /** Max file size in bytes. */
    maxSize?: number;
    /** Maximum total files allowed (including `existingCount`). */
    maxFiles?: number;
    /** Number of already-saved files counted against `maxFiles`. Default: `0`. */
    existingCount?: number;
    /** Render local `blob:` previews for image files before submitting. Default: `true`. */
    showPreviews?: boolean;
    /** Called when files fail `accept`, exceed `maxSize` or surpass `maxFiles`. */
    onReject?: (rejected: FileUploadRejection[]) => void;
    disabled?: boolean;
    /** Title shown on the empty picker trigger. */
    title?: string;
    /** Helper line below the title. */
    subtitle?: string;
    className?: string;
}

/**
 * Progressive-enhancement cumulative file input for native HTML
 * `multipart/form-data` forms.
 *
 * On mobile browsers, reopening `<input type="file">` replaces the previous
 * selection. `FormFileInput` renders one `<input type="file" name={name}>` per
 * pick, keeps the last input empty for the next photo, never disables filled
 * inputs (disabled inputs are omitted from form submissions), adopts any files
 * selected before hydration on mount, and syncs removals via `DataTransfer`.
 */
export function FormFileInput({
    name,
    label,
    accept,
    multiple = true,
    capture,
    maxSize,
    maxFiles,
    existingCount = 0,
    showPreviews = true,
    onReject,
    disabled = false,
    title: titleProp,
    subtitle,
    className,
}: FormFileInputProps) {
    const text = useTempestText(UPLOAD_MESSAGES);
    const title = titleProp === undefined ? text.t("tempest.upload.prompt") : titleProp;
    const nextIdRef = useRef<number>(1);
    const inputRefs = useRef<Map<number, HTMLInputElement>>(new Map());
    const [batches, setBatches] = useState<FileBatch[]>([{ id: 0, files: [] }]);
    const adoptedRef = useRef<boolean>(false);

    const allFiles = useMemo(() => batches.flatMap((batch) => batch.files), [batches]);
    const previews = useObjectUrlPreviews(allFiles, showPreviews);
    const atLimit = maxFiles !== undefined && existingCount + allFiles.length >= maxFiles;
    const activeBatchId = batches[batches.length - 1]?.id ?? 0;

    function adoptFromInput(batchId: number, input: HTMLInputElement, currentCount: number): void {
        if (!input.files || input.files.length === 0) return;
        const remaining =
            maxFiles === undefined
                ? Number.POSITIVE_INFINITY
                : Math.max(0, maxFiles - existingCount - currentCount);
        const { accepted, rejected } = validateIncomingFiles({
            incoming: input.files,
            accept,
            maxSize,
            remaining,
        });

        if (rejected.length > 0) {
            onReject?.(rejected);
        }

        if (accepted.length === 0) {
            syncInputFiles(input, []);
            input.value = "";
            return;
        }

        if (rejected.length > 0) {
            syncInputFiles(input, accepted);
        }

        const nextEmptyId = nextIdRef.current;
        nextIdRef.current += 1;
        setBatches((prev) => [
            ...prev.map((batch) => (batch.id === batchId ? { ...batch, files: accepted } : batch)),
            { id: nextEmptyId, files: [] },
        ]);
    }

    useEffect(() => {
        if (adoptedRef.current) return;
        adoptedRef.current = true;
        const firstInput = inputRefs.current.get(0);
        if (firstInput && firstInput.files && firstInput.files.length > 0) {
            adoptFromInput(0, firstInput, 0);
        }
    });

    function removeFile(batchId: number, fileIndex: number): void {
        setBatches((prev) => {
            const nextBatches: FileBatch[] = [];
            for (const batch of prev) {
                if (batch.id !== batchId) {
                    nextBatches.push(batch);
                    continue;
                }
                const updated = batch.files.filter((_, index) => index !== fileIndex);
                const input = inputRefs.current.get(batchId) ?? null;
                syncInputFiles(input, updated);
                if (updated.length > 0) {
                    nextBatches.push({ ...batch, files: updated });
                } else if (batchId === prev[prev.length - 1]?.id) {
                    nextBatches.push({ ...batch, files: [] });
                }
            }
            if (nextBatches.length === 0) {
                const emptyId = nextIdRef.current;
                nextIdRef.current += 1;
                return [{ id: emptyId, files: [] }];
            }
            return nextBatches;
        });
    }

    const triggerDisabled = disabled || atLimit;

    return (
        <div className={cn(styles.wrapper, className)}>
            {label && <label className={styles.label}>{label}</label>}
            <div className={cn(styles.dropzone, triggerDisabled && styles.disabled)}>
                <p className={styles.title}>{title}</p>
                {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
                {batches.map((batch) => {
                    const isActive = batch.id === activeBatchId;
                    const isFilled = batch.files.length > 0;
                    return (
                        <input
                            key={batch.id}
                            ref={(node) => {
                                if (node) {
                                    inputRefs.current.set(batch.id, node);
                                } else {
                                    inputRefs.current.delete(batch.id);
                                }
                            }}
                            type="file"
                            name={name}
                            accept={accept}
                            multiple={multiple}
                            capture={capture}
                            tabIndex={isActive ? 0 : -1}
                            disabled={isActive && !isFilled ? triggerDisabled : false}
                            className={isActive ? styles.srOnlyInput : styles.hidden}
                            onChange={(event) => {
                                adoptFromInput(batch.id, event.target, allFiles.length);
                            }}
                        />
                    );
                })}
            </div>

            {allFiles.length > 0 && (
                <ul className={styles.files}>
                    {batches.flatMap((batch) =>
                        batch.files.map((file, fileIndex) => {
                            const previewUrl = previews.get(file);
                            return (
                                <li
                                    key={`${batch.id}-${file.name}-${fileIndex}`}
                                    className={styles.file}
                                >
                                    <div className={styles.fileInfo}>
                                        {previewUrl && (
                                            <img
                                                src={previewUrl}
                                                alt=""
                                                className={styles.preview}
                                            />
                                        )}
                                        <div>
                                            <div>{file.name}</div>
                                            <div className={styles.fileMeta}>
                                                {formatFileSize(file.size)}
                                            </div>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        aria-label={text.t("tempest.upload.remove", {
                                            name: file.name,
                                        })}
                                        className={styles.remove}
                                        onClick={() => removeFile(batch.id, fileIndex)}
                                    >
                                        ×
                                    </button>
                                </li>
                            );
                        }),
                    )}
                </ul>
            )}
        </div>
    );
}
