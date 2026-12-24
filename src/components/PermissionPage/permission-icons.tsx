import type { ReactNode } from "react";
import { Bell, Camera, MapPin, Mic } from "lucide-react";
import type { PermissionKind } from "@/hooks/permission-driver";

/** The icon `PermissionPage` and `PermissionPrompt` show when no `icon` is passed. */
export const PERMISSION_ICONS: Record<PermissionKind, ReactNode> = {
    camera: <Camera size={24} aria-hidden="true" />,
    microphone: <Mic size={24} aria-hidden="true" />,
    geolocation: <MapPin size={24} aria-hidden="true" />,
    location: <MapPin size={24} aria-hidden="true" />,
    notifications: <Bell size={24} aria-hidden="true" />,
};
