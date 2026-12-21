/**
 * @tempest-limits props-count — the prop list is the native SDK's `ProfilePage`
 * one for one (user, sections, the edit action and its label, the sign-out action,
 * its label and the four texts of its confirmation), so a screen written for one
 * SDK reads the same on the other. The web adds only `headingLevel` and `as`, the
 * two things a page needs to sit inside another layout, and widens `onSignOut` to
 * accept a returned promise.
 */
import { createElement, useContext, useState } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { ChevronRight, LogOut } from "lucide-react";
import { PROFILE_PAGE_MESSAGES } from "@/i18n/messages/profile-page";
import { useTempestText } from "@/i18n/use-tempest-text";
import { cn } from "@/utils/cn";
import { MainLandmarkContext } from "../AppShell/landmark";
import { Avatar } from "../Avatar";
import { Button } from "../Button";
import { Card } from "../Card";
import { ConfirmDialog } from "../ConfirmDialog";
import { ListTile } from "../ListTile";
import styles from "./ProfilePage.module.css";

/** User summary rendered in the {@link ProfilePage} header. */
export interface ProfileUser {
    /** Display name — the page heading, and the source of the avatar initials. */
    name: string;
    /** E-mail shown under the name. */
    email?: string;
    /** Photo URL. Without it, or when it fails to load, the avatar shows the initials of `name`. */
    avatarUrl?: string;
    /** Third line under the e-mail — a role, a plan, "Membro desde 2024". */
    subtitle?: string;
}

/** One row inside a {@link ProfileSection}. */
export interface ProfileSectionItem {
    /** Stable key of the row. */
    id: string;
    /** Primary text of the row. */
    label: string;
    /** Secondary line under the label. */
    subtitle?: string;
    /** Value shown on the right — "Pro", "pt-BR", "Ativado". */
    value?: string;
    /** Leading icon. Decorative: the row is named by its text. */
    icon?: ReactNode;
    /**
     * Makes the row a button that calls this. Named `onPress`, not `onClick`, so
     * the same `sections` array works in the native SDK's `ProfilePage`.
     */
    onPress?: () => void;
}

/** A titled group of rows shown below the {@link ProfilePage} header. */
export interface ProfileSection {
    /** Group heading, rendered one level below the page heading. */
    title?: string;
    /** The rows, in order. */
    items: ProfileSectionItem[];
}

/** Heading level of the user's name. */
export type ProfilePageHeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export interface ProfilePageProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
    /** User shown in the header. */
    user: ProfileUser;
    /** Groups of rows below the header. Default `[]`. */
    sections?: ProfileSection[];
    /** "Edit profile" action. Omit to hide the button. */
    onEdit?: () => void;
    /** Label of the edit button. Default `tempest.profilePage.edit` ("Editar perfil" / "Edit profile"). */
    editLabel?: string;
    /**
     * Sign-out action. Omit to hide the button. May return a promise — pass
     * `auth.logout` from `createTempestAuth` as is: the confirm button spins and the
     * dialog stays locked until it settles.
     */
    onSignOut?: () => void | Promise<void>;
    /** Label of the sign-out button. Default `tempest.profilePage.signOut` ("Sair" / "Sign out"). */
    signOutLabel?: string;
    /** Ask in a `ConfirmDialog` before calling `onSignOut`. Default `true`. */
    confirmSignOut?: boolean;
    /** Title of the confirmation. Default `tempest.profilePage.signOutTitle`. */
    signOutTitle?: string;
    /** Description of the confirmation. Default `tempest.profilePage.signOutDescription`. */
    signOutDescription?: string;
    /** Confirm button of the confirmation. Default: `signOutLabel`. */
    signOutConfirmLabel?: string;
    /** Cancel button of the confirmation. Default: the `ConfirmDialog` one ("Cancelar" / "Cancel"). */
    signOutCancelLabel?: string;
    /** Heading level of the user's name. Default `1`; section titles take the next level. */
    headingLevel?: ProfilePageHeadingLevel;
    /**
     * Root element. Default `"main"` — or `"div"` inside `AppShell`, whose content
     * area already is the `<main>`. Pass `"div"` under any other layout that owns one.
     */
    as?: "main" | "div";
}

/**
 * The right side of a row: its value, then a chevron when the row navigates.
 *
 * @param item - The row.
 * @returns The trailing slot, or `undefined` when the row has neither.
 */
function trailingOf(item: ProfileSectionItem): ReactNode {
    if (item.value === undefined && !item.onPress) return undefined;
    return (
        <>
            {item.value}
            {item.onPress && <ChevronRight size={16} aria-hidden />}
        </>
    );
}

/**
 * The account screen of an authenticated app: avatar (initials when there is no
 * photo), name, e-mail, an "Edit profile" button, grouped rows and "Sign out".
 *
 * Same name and props as the native SDK's `ProfilePage`, so `user` and `sections`
 * can live in code both apps share. It reads no session itself: the SDK's auth
 * stores are typed by the app's own user model, so the app maps its user to
 * {@link ProfileUser} and passes `onSignOut={auth.logout}`. Importing the auth
 * module here would not find a session anyway, and would put its store in the
 * bundle of every app that renders a profile without it.
 *
 * Sign-out owns the async state an app used to write around `ConfirmDialog`: while
 * the promise from `onSignOut` is pending the confirm button spins and every way
 * out of the dialog is closed (#615). It closes when the promise resolves; when it
 * rejects the dialog stays open, so the user can retry, and the rejection is not
 * swallowed — handle it inside `onSignOut` to show a message.
 *
 * The avatar is hidden from assistive technology: the name next to it is the
 * heading, and reading the initials before it says the same thing twice.
 *
 * @example
 * <ProfilePage
 *     user={{ name: "Maria Silva", email: "maria@exemplo.com", avatarUrl: user.photo }}
 *     sections={[{ title: "Conta", items: [{ id: "plan", label: "Plano", value: "Pro" }] }]}
 *     onEdit={() => navigate("/perfil/editar")}
 *     onSignOut={auth.logout}
 * />
 */
export function ProfilePage({
    user,
    sections = [],
    onEdit,
    editLabel,
    onSignOut,
    signOutLabel,
    confirmSignOut = true,
    signOutTitle,
    signOutDescription,
    signOutConfirmLabel,
    signOutCancelLabel,
    headingLevel = 1,
    as,
    className,
    ...props
}: ProfilePageProps): ReactNode {
    const text = useTempestText(PROFILE_PAGE_MESSAGES);
    const insideMain = useContext(MainLandmarkContext);
    const [confirmOpen, setConfirmOpen] = useState<boolean>(false);
    const [signingOut, setSigningOut] = useState<boolean>(false);
    const signOutText = signOutLabel ?? text.t("tempest.profilePage.signOut");
    const sectionLevel = Math.min(headingLevel + 1, 6);

    const signOut = async (): Promise<void> => {
        if (!onSignOut) return;
        setSigningOut(true);
        try {
            await onSignOut();
            setConfirmOpen(false);
        } finally {
            setSigningOut(false);
        }
    };

    return createElement(
        as ?? (insideMain ? "div" : "main"),
        { ...props, className: cn(styles.root, className) },
        <header className={styles.header}>
            <span className={styles.avatar} aria-hidden>
                <Avatar src={user.avatarUrl} name={user.name} alt="" size="xl" />
            </span>
            <div className={styles.identity}>
                {createElement(`h${headingLevel}`, { className: styles.name }, user.name)}
                {user.email && <p className={styles.email}>{user.email}</p>}
                {user.subtitle && <p className={styles.subtitle}>{user.subtitle}</p>}
            </div>
            {onEdit && (
                <Button variant="secondary" size="sm" className={styles.edit} onClick={onEdit}>
                    {editLabel ?? text.t("tempest.profilePage.edit")}
                </Button>
            )}
        </header>,
        sections.map((section, index) => (
            <section key={`${section.title ?? "section"}-${index}`} className={styles.section}>
                {section.title &&
                    createElement(
                        `h${sectionLevel}`,
                        { className: styles.sectionTitle },
                        section.title,
                    )}
                <Card flush>
                    <ul className={styles.list}>
                        {section.items.map((item) => (
                            <li key={item.id} className={styles.row}>
                                <ListTile
                                    className={styles.tile}
                                    leading={
                                        item.icon === undefined ? undefined : (
                                            <span aria-hidden>{item.icon}</span>
                                        )
                                    }
                                    title={item.label}
                                    subtitle={item.subtitle}
                                    trailing={trailingOf(item)}
                                    onClick={item.onPress}
                                />
                            </li>
                        ))}
                    </ul>
                </Card>
            </section>
        )),
        onSignOut && (
            <Button
                variant="secondary"
                className={styles.signOut}
                leftIcon={<LogOut size={16} aria-hidden />}
                loading={!confirmSignOut && signingOut}
                onClick={() => (confirmSignOut ? setConfirmOpen(true) : void signOut())}
            >
                {signOutText}
            </Button>
        ),
        onSignOut && confirmSignOut && (
            <ConfirmDialog
                open={confirmOpen}
                title={signOutTitle ?? text.t("tempest.profilePage.signOutTitle")}
                description={signOutDescription ?? text.t("tempest.profilePage.signOutDescription")}
                confirmLabel={signOutConfirmLabel ?? signOutText}
                cancelLabel={signOutCancelLabel}
                confirmIcon={<LogOut size={16} aria-hidden />}
                variant="danger"
                loading={signingOut}
                onConfirm={signOut}
                onCancel={() => setConfirmOpen(false)}
            />
        ),
    );
}
