/**
 * Hand control back to the event loop.
 *
 * A `MessageChannel` message is a macrotask without the 4 ms clamp browsers put
 * on nested `setTimeout`, which over a few hundred slices would add up to a
 * second of pure waiting.
 *
 * @returns A promise settled on the next macrotask.
 */
export function yieldToEventLoop(): Promise<void> {
    return new Promise((resolve) => {
        if (typeof MessageChannel === "undefined") {
            setTimeout(resolve, 0);
            return;
        }
        const channel = new MessageChannel();
        channel.port1.onmessage = () => {
            channel.port1.close();
            resolve();
        };
        channel.port2.postMessage(null);
    });
}
