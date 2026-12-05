import type { MessageTable } from "../use-tempest-text";

/** `NotificationCenter` defaults. */
export const NOTIFICATION_CENTER_MESSAGES = {
    "pt-BR": {
        "tempest.notifications.title": "Notificações",
        "tempest.notifications.unread": "{count} não lidas",
        "tempest.notifications.markAllRead": "Marcar todas como lidas",
        "tempest.notifications.empty": "Nenhuma notificação",
        "tempest.notifications.dismiss": "Descartar: {title}",
    },
    en: {
        "tempest.notifications.title": "Notifications",
        "tempest.notifications.unread": "{count} unread",
        "tempest.notifications.markAllRead": "Mark all as read",
        "tempest.notifications.empty": "No notifications",
        "tempest.notifications.dismiss": "Dismiss: {title}",
    },
} as const satisfies MessageTable<string>;
