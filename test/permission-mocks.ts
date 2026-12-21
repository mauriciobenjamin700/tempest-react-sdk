import { vi, type Mock } from "vitest";

import type { PermissionStatus } from "../src/hooks/use-permission-status";

/**
 * Test doubles for the browser permission APIs `usePermissionStatus` and
 * `PermissionPage` read: the Permissions API per name, `getUserMedia`,
 * `navigator.geolocation` and `Notification`. jsdom ships none of them.
 *
 * Every stub goes through {@link stubProperty}, which records how to put the
 * original back; call {@link restorePermissionStubs} in `afterEach`.
 */

/** A `PermissionStatus` whose listeners the test can see and fire. */
export interface FakePermissionStatus {
    state: PermissionStatus;
    listeners: Set<() => void>;
    addEventListener: (type: string, listener: () => void) => void;
    removeEventListener: (type: string, listener: () => void) => void;
}

/** What {@link installPermissionQuery} returns. */
export interface PermissionQueryStub {
    query: Mock<(descriptor: { name: string }) => Promise<FakePermissionStatus>>;
    status: (name: string) => FakePermissionStatus;
    change: (name: string, next: PermissionStatus) => void;
}

/** What {@link fakeMediaStream} returns. */
export interface FakeMediaStream {
    stream: MediaStream;
    tracks: Array<{ stop: Mock<() => void> }>;
}

const restores: Array<() => void> = [];

/**
 * Replace a property for the current test.
 *
 * @param target - The object (`navigator`, `document`, `globalThis`).
 * @param key - Property name.
 * @param value - The stand-in; `undefined` removes the API.
 */
export function stubProperty(target: object, key: string, value: unknown): void {
    const previous = Object.getOwnPropertyDescriptor(target, key);
    Object.defineProperty(target, key, { configurable: true, writable: true, value });
    restores.push(() => {
        if (previous) Object.defineProperty(target, key, previous);
        else delete (target as Record<string, unknown>)[key];
    });
}

/** Put back every property stubbed since the last call, newest first. */
export function restorePermissionStubs(): void {
    while (restores.length) restores.pop()?.();
}

/**
 * A fresh permission status object.
 *
 * @param state - Initial state.
 * @returns The fake.
 */
export function fakePermissionStatus(state: PermissionStatus): FakePermissionStatus {
    const listeners = new Set<() => void>();
    return {
        state,
        listeners,
        addEventListener: (_type, listener) => listeners.add(listener),
        removeEventListener: (_type, listener) => listeners.delete(listener),
    };
}

/**
 * Install a Permissions API that answers per name. A name missing from `states`
 * throws `TypeError`, as Firefox before 132 does for `camera`.
 *
 * @param states - State per query name.
 * @returns The `query` mock, a status getter and `change` to flip a state and fire `change`.
 */
export function installPermissionQuery(
    states: Partial<Record<string, PermissionStatus>>,
): PermissionQueryStub {
    const statuses = new Map<string, FakePermissionStatus>();
    for (const [name, state] of Object.entries(states)) {
        if (state) statuses.set(name, fakePermissionStatus(state));
    }
    const query = vi.fn(async ({ name }: { name: string }) => {
        const status = statuses.get(name);
        if (!status) throw new TypeError(`'${name}' is not a valid permission name`);
        return status;
    });
    stubProperty(navigator, "permissions", { query });
    return {
        query,
        status: (name: string): FakePermissionStatus => statuses.get(name) as FakePermissionStatus,
        change: (name: string, next: PermissionStatus): void => {
            const status = statuses.get(name) as FakePermissionStatus;
            status.state = next;
            status.listeners.forEach((listener) => listener());
        },
    };
}

/**
 * Install `navigator.mediaDevices.getUserMedia`.
 *
 * @param impl - What it does.
 * @returns The mock.
 */
export function installGetUserMedia(
    impl: (constraints: MediaStreamConstraints) => Promise<MediaStream>,
): Mock<(constraints: MediaStreamConstraints) => Promise<MediaStream>> {
    const getUserMedia = vi.fn(impl);
    stubProperty(navigator, "mediaDevices", { getUserMedia });
    return getUserMedia;
}

/**
 * A stream of two tracks whose `stop` is observable.
 *
 * @returns The stream and its tracks.
 */
export function fakeMediaStream(): FakeMediaStream {
    const tracks = [{ stop: vi.fn<() => void>() }, { stop: vi.fn<() => void>() }];
    return { stream: { getTracks: () => tracks } as unknown as MediaStream, tracks };
}

/**
 * An `Error` carrying a DOMException name (`NotAllowedError`, `NotFoundError`).
 *
 * @param name - The name.
 * @returns The error.
 */
export function domError(name: string): Error {
    const error = new Error(name);
    error.name = name;
    return error;
}
