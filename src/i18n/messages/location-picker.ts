import type { MessageTable } from "../use-tempest-text";

/** `LocationPicker` defaults. */
export const LOCATION_PICKER_MESSAGES = {
    "pt-BR": {
        "tempest.locationPicker.mapLabel": "Mapa de seleção de localização",
        "tempest.locationPicker.useMyLocation": "Usar minha localização",
        "tempest.locationPicker.locating": "Obtendo localização…",
        "tempest.locationPicker.geoUnavailable": "Geolocalização não disponível neste navegador.",
        "tempest.locationPicker.geoDenied":
            "Permissão de localização recusada. Clique no mapa para marcar o ponto.",
        "tempest.locationPicker.geoError": "Não foi possível obter sua localização.",
        "tempest.locationPicker.pinLabel": "Marcador de localização. Use as setas para ajustar.",
        "tempest.locationPicker.coordinates": "{lat}, {lng}",
    },
    "pt-PT": {
        "tempest.locationPicker.useMyLocation": "Usar a minha localização",
        "tempest.locationPicker.locating": "A obter localização…",
        "tempest.locationPicker.geoError": "Não foi possível obter a sua localização.",
    },
    en: {
        "tempest.locationPicker.mapLabel": "Location picker map",
        "tempest.locationPicker.useMyLocation": "Use my location",
        "tempest.locationPicker.locating": "Getting location…",
        "tempest.locationPicker.geoUnavailable": "Geolocation is not available in this browser.",
        "tempest.locationPicker.geoDenied":
            "Location permission denied. Click on the map to place the pin.",
        "tempest.locationPicker.geoError": "Could not retrieve your location.",
        "tempest.locationPicker.pinLabel": "Location pin. Use arrow keys to adjust.",
        "tempest.locationPicker.coordinates": "{lat}, {lng}",
    },
} as const satisfies MessageTable<string>;
