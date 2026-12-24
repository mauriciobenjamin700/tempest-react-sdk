import { createContext } from "react";
import type { ReactNode } from "react";

/**
 * How the SDK shows a dialog of its own through the app's `ModalsProvider`.
 *
 * Internal, and in a file of its own: a hook that may never show a prompt reads
 * the context without pulling the dialog components into its bundle.
 */
export interface ModalsPresenter {
    /**
     * Render a node at the end of the stack until it is closed.
     *
     * @param render - Renders the node.
     * @param onEvict - Called when the provider drops it without `close`:
     *   `closeAll()`, or the provider unmounting.
     * @returns The id to close it with.
     */
    present: (render: () => ReactNode, onEvict: () => void) => string;
    /** Remove a presented node. */
    close: (id: string) => void;
    /** Work in progress by key, so callers under one provider can share it. */
    shared: Map<string, Promise<unknown>>;
}

/** The nearest `ModalsProvider`'s presenter, or `null` outside one. */
export const ModalsPresenterContext = createContext<ModalsPresenter | null>(null);
