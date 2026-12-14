import { expect, test } from "@playwright/test";

/**
 * The ImageCropper preview keeps the image ratio under an app's global `img` reset.
 *
 * The SDK CSS lives in `@layer tempest.components`, and an unlayered app rule beats a
 * layered one whatever the specificity, so `img { max-width: 100% }` in the app used to
 * override the cropper's `max-width: none` class rule. The image is sized inline from
 * the zoom; with the width capped at the frame, only the height grew, and the preview
 * stretched vertically. transport-frontend hit it with an 800x500 photo: zoom 3 asked
 * for 1709x1068 and rendered 356x1068.
 *
 * jsdom computes no layout, so only a real browser can measure the rendered box.
 */
for (const width of [390, 1280]) {
    test.describe(`ImageCropper under an app img reset at ${width}px`, () => {
        test.use({ viewport: { width, height: 900 } });

        test("the preview keeps the natural ratio at every zoom", async ({ page }) => {
            await page.goto("/", { waitUntil: "domcontentloaded" });
            await page.evaluate(() => {
                const style = document.createElement("style");
                style.textContent = "img { max-width: 100%; max-height: 100%; }";
                document.head.append(style);
            });
            const section = page.locator("#image-cropper");
            await section.scrollIntoViewIfNeeded();
            const image = section.locator("[aria-label='Foto de perfil'] img").first();
            await expect
                .poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth))
                .toBeGreaterThan(0);

            const measure = () =>
                image.evaluate((element: HTMLImageElement) => {
                    const box = element.getBoundingClientRect();
                    return {
                        rendered: box.width / box.height,
                        natural: element.naturalWidth / element.naturalHeight,
                        maxWidth: getComputedStyle(element).maxWidth,
                    };
                });

            const atOne = await measure();
            expect(atOne.maxWidth).toBe("none");
            expect(atOne.rendered).toBeCloseTo(atOne.natural, 2);

            await section.locator("input[type=range]").first().fill("3");
            const atThree = await measure();
            expect(atThree.rendered).toBeCloseTo(atThree.natural, 2);
        });
    });
}
