/**
 * @tempest-limits file-lines — the imperative API (open, close, confirm, prompt) and
 * the stack that renders it live in one file so the returned promise and the mounted
 * element cannot drift apart.
 */
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import type { ReactNode } from "react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Modal } from "@/components/Modal";
import type { ModalSize } from "@/components/Modal";
import { MissingProviderError } from "@/utils/missing-provider-error";
import styles from "./ModalsManager.module.css";
import { ModalsPresenterContext, type ModalsPresenter } from "./presenter";

/** Options accepted by {@link ModalsApi.open}. */
export interface OpenModalOptions {
    /** Header title. */
    title?: ReactNode;
    /** Modal body content. */
    children: ReactNode;
    /** Dialog size. Default `md`. */
    size?: ModalSize;
    /** Allow closing by clicking the backdrop. Default `true`. */
    closeOnBackdrop?: boolean;
    /** Allow closing with the Esc key. Default `true`. */
    closeOnEsc?: boolean;
    /** Hide the header close button. */
    hideCloseButton?: boolean;
    /** Called after the modal is removed from the stack. */
    onClose?: () => void;
}

/** Options accepted by {@link ModalsApi.confirm}. */
export interface ConfirmModalOptions {
    /** Header title. */
    title?: ReactNode;
    /** Prompt message rendered in the dialog body. */
    message: ReactNode;
    /** Confirm button label. Default `Confirmar`. */
    confirmLabel?: string;
    /** Cancel button label. Default `Cancelar`. */
    cancelLabel?: string;
    /** Render the confirm button in the danger variant. */
    danger?: boolean;
    /**
     * Informative notice: one button only (`confirmLabel`, e.g. "Entendi"), which
     * takes the initial focus. Forwarded to {@link ConfirmDialog}'s `hideCancel`;
     * `Escape`, the backdrop and the close button still call `onCancel`.
     */
    hideCancel?: boolean;
    /** Called when the user confirms. */
    onConfirm?: () => void | Promise<void>;
    /** Called when the user cancels or dismisses. */
    onCancel?: () => void;
}

/** Imperative API returned by {@link useModals}. */
export interface ModalsApi {
    /** Push a content modal. Returns its stack id. */
    open: (options: OpenModalOptions) => string;
    /** Push a confirmation dialog. Returns its stack id. */
    confirm: (options: ConfirmModalOptions) => string;
    /** Remove the modal with the given id. */
    close: (id: string) => void;
    /** Remove every modal from the stack. */
    closeAll: () => void;
}

interface ContentEntry {
    kind: "content";
    id: string;
    options: OpenModalOptions;
}

interface ConfirmEntry {
    kind: "confirm";
    id: string;
    options: ConfirmModalOptions;
}

/** A dialog the SDK renders whole, through {@link ModalsPresenterContext}. */
interface PresentedEntry {
    kind: "presented";
    id: string;
    render: () => ReactNode;
}

type StackEntry = ContentEntry | ConfirmEntry | PresentedEntry;

const ModalsContext = createContext<ModalsApi | null>(null);

/** Props for {@link ModalsProvider}. */
export interface ModalsProviderProps {
    children: ReactNode;
}

/**
 * Provides imperative modal control via {@link useModals} and renders the open
 * modal stack. Mount once near the app root.
 *
 * @example
 * <ModalsProvider>
 *     <App />
 * </ModalsProvider>
 */
export function ModalsProvider({ children }: ModalsProviderProps) {
    const [stack, setStack] = useState<StackEntry[]>([]);
    const counter = useRef(0);
    const evictions = useRef(new Map<string, () => void>());
    const [shared] = useState(() => new Map<string, Promise<unknown>>());

    const nextId = useCallback((): string => {
        counter.current += 1;
        return `modal-${counter.current}`;
    }, []);

    const evictAll = useCallback((): void => {
        const pending = [...evictions.current.values()];
        evictions.current.clear();
        for (const onEvict of pending) onEvict();
    }, []);

    useEffect(() => evictAll, [evictAll]);

    const close = useCallback((id: string): void => {
        evictions.current.delete(id);
        setStack((current) => current.filter((entry) => entry.id !== id));
    }, []);

    const closeAll = useCallback((): void => {
        setStack([]);
        evictAll();
    }, [evictAll]);

    const open = useCallback(
        (options: OpenModalOptions): string => {
            const id = nextId();
            setStack((current) => [...current, { kind: "content", id, options }]);
            return id;
        },
        [nextId],
    );

    const confirm = useCallback(
        (options: ConfirmModalOptions): string => {
            const id = nextId();
            setStack((current) => [...current, { kind: "confirm", id, options }]);
            return id;
        },
        [nextId],
    );

    const api = useMemo<ModalsApi>(
        () => ({ open, confirm, close, closeAll }),
        [open, confirm, close, closeAll],
    );

    const presenter = useMemo<ModalsPresenter>(
        () => ({
            present: (render, onEvict) => {
                const id = nextId();
                evictions.current.set(id, onEvict);
                setStack((current) => [...current, { kind: "presented", id, render }]);
                return id;
            },
            close,
            shared,
        }),
        [nextId, close, shared],
    );

    return (
        <ModalsContext.Provider value={api}>
            <ModalsPresenterContext.Provider value={presenter}>
                {children}
                <div className={styles.stack}>
                    {stack.map((entry) => (
                        <StackedEntry key={entry.id} entry={entry} close={close} />
                    ))}
                </div>
            </ModalsPresenterContext.Provider>
        </ModalsContext.Provider>
    );
}

interface StackedEntryProps {
    entry: StackEntry;
    close: (id: string) => void;
}

function StackedEntry({ entry, close }: StackedEntryProps) {
    if (entry.kind === "presented") return entry.render();
    if (entry.kind === "content") return <ContentModal entry={entry} close={close} />;
    return <ConfirmModal entry={entry} close={close} />;
}

interface ContentModalProps {
    entry: ContentEntry;
    close: (id: string) => void;
}

function ContentModal({ entry, close }: ContentModalProps) {
    const { options, id } = entry;
    const handleClose = (): void => {
        options.onClose?.();
        close(id);
    };
    return (
        <Modal
            open
            onClose={handleClose}
            title={options.title}
            size={options.size}
            closeOnBackdrop={options.closeOnBackdrop}
            closeOnEsc={options.closeOnEsc}
            hideCloseButton={options.hideCloseButton}
        >
            {options.children}
        </Modal>
    );
}

interface ConfirmModalProps {
    entry: ConfirmEntry;
    close: (id: string) => void;
}

function ConfirmModal({ entry, close }: ConfirmModalProps) {
    const { options, id } = entry;
    const [loading, setLoading] = useState(false);

    const handleConfirm = async (): Promise<void> => {
        try {
            setLoading(true);
            await options.onConfirm?.();
        } finally {
            setLoading(false);
            close(id);
        }
    };

    const handleCancel = (): void => {
        options.onCancel?.();
        close(id);
    };

    return (
        <ConfirmDialog
            open
            title={options.title ?? ""}
            description={options.message}
            confirmLabel={options.confirmLabel}
            cancelLabel={options.cancelLabel}
            variant={options.danger ? "danger" : "primary"}
            hideCancel={options.hideCancel}
            loading={loading}
            onConfirm={handleConfirm}
            onCancel={handleCancel}
        />
    );
}

/**
 * Access the imperative modals API. Must be used within a {@link ModalsProvider}.
 *
 * @example
 * const modals = useModals();
 * modals.confirm({ message: "Excluir item?", danger: true, onConfirm: del });
 *
 * @throws {MissingProviderError} When called outside a {@link ModalsProvider}.
 */
export function useModals(): ModalsApi {
    const api = useContext(ModalsContext);
    if (api === null) {
        throw new MissingProviderError(
            "useModals",
            "ModalsProvider",
            "useModals must be used within a <ModalsProvider>",
        );
    }
    return api;
}
