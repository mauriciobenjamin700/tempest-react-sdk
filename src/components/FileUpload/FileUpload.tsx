/**
 * @tempest-limits file-lines, props-count, function-lines — the picker (accept,
 * multiple, capture, maxSize, maxFiles, existingCount, showPreviews, onReject)
 * and the list of chosen files (value, onChange, disabled) are one control, and
 * title/subtitle/label exist because the empty state is the biggest part of the
 * surface.
 */
import { useRef, useState } from "react";
import type { DragEvent, InputHTMLAttributes } from "react";
import { UPLOAD_MESSAGES } from "@/i18n/messages/upload";
import { useTempestText } from "@/i18n/use-tempest-text";
import { cn } from "@/utils/cn";
import {
    formatFileSize,
    useObjectUrlPreviews,
    validateIncomingFiles,
    type FileUploadRejection,
    type FileUploadRejectReason,
} from "./file-upload-utils";
import styles from "./FileUpload.module.css";

export type { FileUploadRejection, FileUploadRejectReason };

export interface FileUploadProps {
    /** Files currently in the dropzone (controlled). */
    value: File[];
    /** Called with the new list when the user adds or removes a file. */
    onChange: (files: File[]) => void;
    label?: string;
    /** Accept attribute forwarded to `<input>`. */
    accept?: string;
    /** Allow multiple files. Default: false. */
    multiple?: boolean;
    /**
     * `capture` attribute forwarded to the file `<input>`: on a phone it skips the picker
     * and opens the camera (`"environment"` the rear one, `"user"` the front one; `true`
     * leaves the choice to the browser). Desktop browsers ignore it and open the file
     * dialog. Pair it with `accept="image/*"` (or `video/*`) — the attribute only means
     * something for media — and expect one shot per opening even with `multiple`.
     */
    capture?: InputHTMLAttributes<HTMLInputElement>["capture"];
    /** Max file size in bytes. Files above are rejected via `onReject`. */
    maxSize?: number;
    /** Maximum total files allowed (including `existingCount`). Surplus files are rejected with reason `"count"`. */
    maxFiles?: number;
    /** Number of already-saved files counted against `maxFiles`. Default: `0`. */
    existingCount?: number;
    /** Render local `blob:` thumbnail previews for image files before upload. Default: `false`. */
    showPreviews?: boolean;
    /** Called with rejected files when they fail `accept`, exceed `maxSize` or surpass `maxFiles`. */
    onReject?: (rejected: FileUploadRejection[]) => void;
    disabled?: boolean;
    /** Title shown on the empty dropzone. */
    title?: string;
    /** Helper line below the title. */
    subtitle?: string;
    className?: string;
}

/**
 * Drag-and-drop file dropzone. Pair with `uploadWithProgress` from the SDK
 * to wire actual uploads with byte-level progress.
 */
export function FileUpload({
    value,
    onChange,
    label,
    accept,
    multiple = false,
    capture,
    maxSize,
    maxFiles,
    existingCount = 0,
    showPreviews = false,
    onReject,
    disabled,
    title: titleProp,
    subtitle,
    className,
}: FileUploadProps) {
    const text = useTempestText(UPLOAD_MESSAGES);
    const title = titleProp === undefined ? text.t("tempest.upload.prompt") : titleProp;
    const [dragging, setDragging] = useState<boolean>(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const previews = useObjectUrlPreviews(value, showPreviews);

    function addFiles(incoming: FileList | File[]): void {
        const remaining =
            maxFiles === undefined
                ? Number.POSITIVE_INFINITY
                : Math.max(0, maxFiles - existingCount - (multiple ? value.length : 0));
        const { accepted, rejected } = validateIncomingFiles({
            incoming,
            accept,
            maxSize,
            remaining,
        });

        if (rejected.length > 0) onReject?.(rejected);
        if (accepted.length === 0) return;

        const next = multiple ? [...value, ...accepted] : accepted.slice(0, 1);
        onChange(next);
    }

    function handleDrop(event: DragEvent<HTMLDivElement>): void {
        event.preventDefault();
        setDragging(false);
        if (disabled) return;
        if (event.dataTransfer?.files) addFiles(event.dataTransfer.files);
    }

    function remove(index: number): void {
        const next = value.slice();
        next.splice(index, 1);
        onChange(next);
    }

    return (
        <div className={cn(styles.wrapper, className)}>
            {label && <label className={styles.label}>{label}</label>}
            <div
                className={cn(
                    styles.dropzone,
                    dragging && styles.active,
                    disabled && styles.disabled,
                )}
                role="button"
                tabIndex={disabled ? -1 : 0}
                onClick={() => !disabled && inputRef.current?.click()}
                onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        inputRef.current?.click();
                    }
                }}
                onDragEnter={(event) => {
                    event.preventDefault();
                    if (!disabled) setDragging(true);
                }}
                onDragOver={(event) => event.preventDefault()}
                onDragLeave={() => setDragging(false)}
                onDrop={handleDrop}
            >
                <div className={styles.icon} aria-hidden>
                    <UploadIcon />
                </div>
                <p className={styles.title}>{title}</p>
                {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
                <input
                    ref={inputRef}
                    type="file"
                    accept={accept}
                    multiple={multiple}
                    capture={capture}
                    disabled={disabled}
                    className={styles.hidden}
                    onChange={(event) => {
                        if (event.target.files) addFiles(event.target.files);
                        event.target.value = "";
                    }}
                />
            </div>

            {value.length > 0 && (
                <ul className={styles.files}>
                    {value.map((file, index) => {
                        const previewUrl = previews.get(file);
                        return (
                            <li key={`${file.name}-${index}`} className={styles.file}>
                                <div className={styles.fileInfo}>
                                    {previewUrl && (
                                        <img src={previewUrl} alt="" className={styles.preview} />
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
                                    onClick={() => remove(index)}
                                >
                                    ×
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}

function UploadIcon() {
    return (
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none">
            <path
                d="M12 16V4m0 0l-4 4m4-4l4 4M4 20h16"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
        </svg>
    );
}
