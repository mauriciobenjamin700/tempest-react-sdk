import { AUTH_MESSAGES } from "./messages/auth";
import { AVATAR_GROUP_MESSAGES } from "./messages/avatar-group";
import { BAR_LIST_MESSAGES } from "./messages/bar-list";
import { CALENDAR_MESSAGES } from "./messages/calendar";
import { DATE_RANGE_MESSAGES } from "./messages/date-range";
import { CAROUSEL_MESSAGES } from "./messages/carousel";
import { CHARTS_MESSAGES } from "./messages/charts";
import { IMAGE_CROPPER_MESSAGES } from "./messages/image-cropper";
import { INSTALL_MESSAGES } from "./messages/install";
import { KANBAN_MESSAGES } from "./messages/kanban";
import { LIGHTBOX_MESSAGES } from "./messages/lightbox";
import { LOCATION_PICKER_MESSAGES } from "./messages/location-picker";
import { MEDIA_GALLERY_MESSAGES } from "./messages/media-gallery";
import { MEGA_MENU_MESSAGES } from "./messages/mega-menu";
import { NAVIGATION_RAIL_MESSAGES } from "./messages/navigation-rail";
import { PERF_HUD_MESSAGES } from "./messages/perf-hud";
import { PIN_INPUT_MESSAGES } from "./messages/pin-input";
import { POST_INSTALL_MESSAGES } from "./messages/post-install";
import { RANGE_SLIDER_MESSAGES } from "./messages/range-slider";
import { RATING_STARS_MESSAGES } from "./messages/rating-stars";
import { REFRESH_INDICATOR_MESSAGES } from "./messages/refresh-indicator";
import { SCROLL_AREA_MESSAGES } from "./messages/scroll-area";
import { SELECT_MESSAGES } from "./messages/select";
import { SIGNATURE_PAD_MESSAGES } from "./messages/signature-pad";
import { SPARKLINE_MESSAGES } from "./messages/sparkline";
import { STORAGE_USAGE_MESSAGES } from "./messages/storage-usage";
import { PROFILE_PAGE_MESSAGES } from "./messages/profile-page";
import { PROGRESS_MESSAGES } from "./messages/progress";
import { TIME_PICKER_MESSAGES } from "./messages/time-picker";
import { TRUNCATE_TEXT_MESSAGES } from "./messages/truncate-text";
import { WIZARD_MESSAGES } from "./messages/wizard";
import { BOTTOM_SHEET_MESSAGES } from "./messages/bottom-sheet";
import { CHIP_INPUT_MESSAGES } from "./messages/chip-input";
import { COMMAND_MESSAGES } from "./messages/command";
import { DATA_TABLE_MESSAGES } from "./messages/data-table";
import { NOTIFICATION_CENTER_MESSAGES } from "./messages/notification-center";
import { OFFLINE_INDICATOR_MESSAGES } from "./messages/offline-indicator";
import { PASSWORD_INPUT_MESSAGES } from "./messages/password-input";
import { PERIOD_PICKER_MESSAGES } from "./messages/period-picker";
import { PICKER_MESSAGES } from "./messages/pickers";
import { SCHEDULER_MESSAGES } from "./messages/scheduler";
import { STEPPER_INPUT_MESSAGES } from "./messages/stepper-input";
import { SYNC_STATUS_MESSAGES } from "./messages/sync-status";
import { TABLE_MESSAGES } from "./messages/table";
import { TOAST_MESSAGES } from "./messages/toast";
import { UPDATE_PROMPT_MESSAGES } from "./messages/update-prompt";
import { UPLOAD_MESSAGES } from "./messages/upload";
import { VARIANT_PICKER_MESSAGES } from "./messages/variant-picker";
import { COMMON_MESSAGES } from "./messages/common";
import { COMPARISON_STAT_MESSAGES } from "./messages/comparison-stat";
import { CONFIRM_DIALOG_MESSAGES } from "./messages/confirm-dialog";
import { ERROR_STATE_MESSAGES } from "./messages/error-state";
import { NAVIGATION_MESSAGES } from "./messages/navigation";
import { PAGINATION_MESSAGES } from "./messages/pagination";
import { SEARCH_BAR_MESSAGES } from "./messages/search-bar";
import { SHARE_MESSAGES } from "./messages/share";
import { SPINNER_MESSAGES } from "./messages/spinner";
import { TAG_MESSAGES } from "./messages/tag";
import { API_CLIENT_ERROR_MESSAGES } from "./messages/api-client-error";
import { API_ERROR_MESSAGES } from "./messages/api-error";
import { AUTH_SESSION_ERROR_MESSAGES } from "./messages/auth-session-error";
import { PRESIGNED_ERROR_MESSAGES } from "./messages/presigned-error";
import { RESUMABLE_ERROR_MESSAGES } from "./messages/resumable-error";
import { UPLOAD_ERROR_MESSAGES } from "./messages/upload-error";
import { CAMERA_MESSAGES, MICROPHONE_MESSAGES, SCREEN_MESSAGES } from "./messages/media-access";
import { SPEECH_RECOGNITION_MESSAGES } from "./messages/speech-recognition";
import { VIACEP_MESSAGES } from "./messages/viacep";
import { PERMISSION_PAGE_MESSAGES } from "./messages/permission-page";
import {
    ERROR_PAGE_MESSAGES,
    FORCE_UPDATE_PAGE_MESSAGES,
    MAINTENANCE_PAGE_MESSAGES,
    NOT_FOUND_PAGE_MESSAGES,
} from "./messages/status-pages";

const TABLES = [
    COMMON_MESSAGES,
    COMPARISON_STAT_MESSAGES,
    ERROR_STATE_MESSAGES,
    CONFIRM_DIALOG_MESSAGES,
    PROFILE_PAGE_MESSAGES,
    SPINNER_MESSAGES,
    PAGINATION_MESSAGES,
    NAVIGATION_MESSAGES,
    TAG_MESSAGES,
    SEARCH_BAR_MESSAGES,
    SHARE_MESSAGES,
    BOTTOM_SHEET_MESSAGES,
    CHIP_INPUT_MESSAGES,
    COMMAND_MESSAGES,
    DATA_TABLE_MESSAGES,
    NOTIFICATION_CENTER_MESSAGES,
    OFFLINE_INDICATOR_MESSAGES,
    PASSWORD_INPUT_MESSAGES,
    PERIOD_PICKER_MESSAGES,
    PICKER_MESSAGES,
    SCHEDULER_MESSAGES,
    STEPPER_INPUT_MESSAGES,
    SYNC_STATUS_MESSAGES,
    TABLE_MESSAGES,
    TOAST_MESSAGES,
    UPDATE_PROMPT_MESSAGES,
    UPLOAD_MESSAGES,
    VARIANT_PICKER_MESSAGES,
    AUTH_MESSAGES,
    AVATAR_GROUP_MESSAGES,
    BAR_LIST_MESSAGES,
    CALENDAR_MESSAGES,
    DATE_RANGE_MESSAGES,
    CAROUSEL_MESSAGES,
    CHARTS_MESSAGES,
    IMAGE_CROPPER_MESSAGES,
    INSTALL_MESSAGES,
    KANBAN_MESSAGES,
    LIGHTBOX_MESSAGES,
    LOCATION_PICKER_MESSAGES,
    MEDIA_GALLERY_MESSAGES,
    MEGA_MENU_MESSAGES,
    NAVIGATION_RAIL_MESSAGES,
    PERF_HUD_MESSAGES,
    PIN_INPUT_MESSAGES,
    POST_INSTALL_MESSAGES,
    RANGE_SLIDER_MESSAGES,
    RATING_STARS_MESSAGES,
    REFRESH_INDICATOR_MESSAGES,
    SCROLL_AREA_MESSAGES,
    SIGNATURE_PAD_MESSAGES,
    SPARKLINE_MESSAGES,
    STORAGE_USAGE_MESSAGES,
    TIME_PICKER_MESSAGES,
    TRUNCATE_TEXT_MESSAGES,
    PROGRESS_MESSAGES,
    WIZARD_MESSAGES,
    SELECT_MESSAGES,
    API_ERROR_MESSAGES,
    API_CLIENT_ERROR_MESSAGES,
    AUTH_SESSION_ERROR_MESSAGES,
    UPLOAD_ERROR_MESSAGES,
    PRESIGNED_ERROR_MESSAGES,
    RESUMABLE_ERROR_MESSAGES,
    VIACEP_MESSAGES,
    MICROPHONE_MESSAGES,
    CAMERA_MESSAGES,
    SCREEN_MESSAGES,
    SPEECH_RECOGNITION_MESSAGES,
    PERMISSION_PAGE_MESSAGES,
    NOT_FOUND_PAGE_MESSAGES,
    ERROR_PAGE_MESSAGES,
    FORCE_UPDATE_PAGE_MESSAGES,
    MAINTENANCE_PAGE_MESSAGES,
] as const;

/**
 * The keys of one table, distributed over a union of tables.
 *
 * `keyof (A | B)` is the keys the two **share** — none, for tables with disjoint
 * keys — which made {@link TempestMessageKey} `never` until #878. A conditional
 * type distributes, so this yields every key of every table.
 */
type TableKeys<T> = T extends { en: infer E } ? keyof E : never;

/**
 * Keys of the SDK's own sentences — the default texts its components show when
 * the app passes none.
 */
export type TempestMessageKey = TableKeys<(typeof TABLES)[number]>;

/**
 * The SDK's default texts, in the two languages it ships: `pt-BR` and `en`.
 *
 * A component reads its default through the active `I18nProvider`, in this order:
 *
 * 1. the app's catalog, under the same key (active locale, then `fallbackLocale`);
 * 2. the built-in table, in English when the active locale is `en` or `en-*`;
 * 3. the built-in table in pt-BR — also what renders with no provider at all,
 *    which is the behaviour every app had before the texts went through i18n.
 *
 * An explicit prop (`title`, `retryLabel`, …) still wins over all three. So an
 * English app gets English defaults with no setup, and an app in another language
 * copies these keys into its own catalog — spreading `TEMPEST_MESSAGES.en` is a
 * fine starting point. Placeholders in braces (`{count}`, `{page}`) are filled by
 * the component.
 *
 * Each component reads only its own table, so this merged object costs bytes only
 * to the app that imports it.
 *
 * @example
 * <I18nProvider
 *     locale="es"
 *     messages={{ es: { ...TEMPEST_MESSAGES.en, "tempest.errorState.retry": "Reintentar" } }}
 * >
 *     <App />
 * </I18nProvider>
 */
export const TEMPEST_MESSAGES: Readonly<
    Record<"pt-BR" | "pt-PT" | "en", Record<TempestMessageKey, string>>
> = {
    "pt-BR": Object.assign({}, ...TABLES.map((table) => table["pt-BR"])),
    "pt-PT": Object.assign(
        {},
        ...TABLES.map((table) => table["pt-BR"]),
        ...TABLES.map((table) => ("pt-PT" in table ? table["pt-PT"] : undefined)).filter(Boolean),
    ),
    en: Object.assign({}, ...TABLES.map((table) => table.en)),
};
