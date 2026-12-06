import { INSTALL_MESSAGES } from "@/i18n/messages/install";
import { richText } from "@/i18n/rich-text";
import { useTempestText } from "@/i18n/use-tempest-text";
import type { InstallHintInput } from "./install-hints";
import { InstallCopyLink } from "./InstallCopyLink";

/**
 * The instruction itself, as a component so it reads the active `I18nProvider`.
 *
 * Each sentence is one `tempest.install.*` key with the markup in named slots
 * (`{share}`, `{menu}`, `{link}`), so a catalog translates the whole sentence and
 * moves the bold entries where its grammar puts them.
 *
 * @param props - The method (one that has an instruction) and the Chrome intent.
 * @returns The instruction.
 */
export function InstallHint({ method, openInChromeIntent }: InstallHintInput) {
    const { t } = useTempestText(INSTALL_MESSAGES);
    if (method === "ios") {
        return richText(t("tempest.install.ios"), {
            share: <strong>{t("tempest.install.share")}</strong>,
            addToHome: <strong>{t("tempest.install.addToHome")}</strong>,
        });
    }
    if (method === "open-in-browser") {
        return (
            <>
                {t("tempest.install.inAppBrowser")}{" "}
                {openInChromeIntent
                    ? richText(t("tempest.install.openInChrome"), {
                          link: (
                              <a href={openInChromeIntent}>
                                  {t("tempest.install.openInChromeLink")}
                              </a>
                          ),
                      })
                    : richText(t("tempest.install.openInSafari"), {
                          menu: <strong>⋯</strong>,
                          safari: <strong>{t("tempest.install.safari")}</strong>,
                          browser: <strong>{t("tempest.install.browser")}</strong>,
                      })}
                <InstallCopyLink />
            </>
        );
    }
    return (
        <>
            {richText(t("tempest.install.manual"), {
                menu: <strong>⋮</strong>,
                installApp: <strong>{t("tempest.install.installApp")}</strong>,
            })}
            {openInChromeIntent ? (
                <>
                    {" "}
                    {richText(t("tempest.install.manualChrome"), {
                        link: (
                            <a href={openInChromeIntent}>{t("tempest.install.manualChromeLink")}</a>
                        ),
                    })}
                </>
            ) : null}
        </>
    );
}
