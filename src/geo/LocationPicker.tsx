/**
 * @tempest-limits file-lines, function-lines, props-count — LocationPicker wires
 * Web Mercator projection, optional self-hosted tiles, click/drag/keyboard pin
 * placement, optional browser geolocation, and coordinate display into one
 * SSR-safe SVG map without external map dependencies.
 */
import { LocateFixed } from "lucide-react";
import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
    type HTMLAttributes,
    type KeyboardEvent as ReactKeyboardEvent,
    type MouseEvent as ReactMouseEvent,
    type PointerEvent as ReactPointerEvent,
} from "react";
import { LOCATION_PICKER_MESSAGES } from "@/i18n/messages/location-picker";
import { useTempestText } from "@/i18n/use-tempest-text";
import { cn } from "@/utils/cn";
import {
    centerLiveView,
    projectLive,
    tilesForView,
    type LiveMapView,
    type LiveMapViewport,
} from "./live-route-view";
import { projectMercator, unprojectMercator } from "./projection";
import { roundPoint } from "./round-point";
import type { Coordinate } from "./types";
import styles from "./LocationPicker.module.css";

const DEFAULT_CENTER: Coordinate = { latitude: -23.5505, longitude: -46.6333 };

export interface LocationPickerProps extends Omit<
    HTMLAttributes<HTMLDivElement>,
    "onChange" | "children"
> {
    /** Currently selected coordinate, or `null` when no pin is placed yet. */
    point: Coordinate | null;
    /** Called with the rounded coordinate after a click, drag, keyboard nudge, or GPS fix. */
    onChange: (point: Coordinate) => void;
    /** Initial map center used when `point` is `null`. Defaults to São Paulo. */
    defaultCenter?: Coordinate;
    /** Initial zoom level (`256 * 2^zoom` px per world). Default `15`. */
    zoom?: number;
    /** Explicit viewport height in pixels so the map never collapses to `0px`. Default `320`. */
    height?: number;
    /** Decimal precision passed to {@link roundPoint}. Default `6`. */
    precision?: number;
    /** Optional `{z}/{x}/{y}` tile URL template from a tile server you configure. */
    tileUrl?: string;
    /** Attribution text displayed directly over the tile layer without an external prefix. */
    tileAttribution?: string;
    /** Highest zoom level served by `tileUrl`. Default `19`. */
    tileMaxZoom?: number;
    /** Show the optional browser geolocation button. Default `true`. */
    showGeolocation?: boolean;
    /** Show the selected latitude/longitude pair with `tabular-nums`. Default `true`. */
    showCoordinates?: boolean;
    /** Disable pointer, keyboard and geolocation interactions. Default `false`. */
    disabled?: boolean;
    /** Override for the accessible map region label. */
    label?: string;
    /** Override for the geolocation button label. */
    locateLabel?: string;
    /** Degrees moved per arrow key press (`Shift` multiplies by 10). Default `0.0001`. */
    keyboardStep?: number;
}

function viewFromCenter(center: Coordinate, zoom: number): LiveMapView {
    const projected = projectMercator(center);
    return {
        centerX: projected.x,
        centerY: projected.y,
        scale: 256 * 2 ** zoom,
    };
}

function unprojectViewportPixel(
    view: LiveMapView,
    viewport: LiveMapViewport,
    px: number,
    py: number,
): Coordinate {
    return unprojectMercator({
        x: view.centerX + (px - viewport.width / 2) / view.scale,
        y: view.centerY + (py - viewport.height / 2) / view.scale,
    });
}

/**
 * Interactive single-point coordinate picker built on the SDK's zero-dependency
 * Web Mercator SVG engine (`live-route-view`).
 *
 * Unlike third-party DOM map libraries, it imports nothing browser-only at the
 * module level (SSR-safe), renders an inline SVG pin (no bundled PNG path bugs),
 * keeps a single mounted map instance while recentering on external `point`
 * updates, rounds coordinates at the source via {@link roundPoint}, and supports
 * click, pointer drag, keyboard arrows, and optional geolocation with clear error
 * handling.
 */
export function LocationPicker({
    point,
    onChange,
    defaultCenter = DEFAULT_CENTER,
    zoom = 15,
    height = 320,
    precision = 6,
    tileUrl,
    tileAttribution,
    tileMaxZoom = 19,
    showGeolocation = true,
    showCoordinates = true,
    disabled = false,
    label: labelProp,
    locateLabel: locateLabelProp,
    keyboardStep = 0.0001,
    className,
    ...rest
}: LocationPickerProps) {
    const text = useTempestText(LOCATION_PICKER_MESSAGES);
    const mapLabel = labelProp ?? text.t("tempest.locationPicker.mapLabel");
    const locateLabel = locateLabelProp ?? text.t("tempest.locationPicker.useMyLocation");

    const containerRef = useRef<HTMLDivElement>(null);
    const svgRef = useRef<SVGSVGElement>(null);
    const draggingRef = useRef<boolean>(false);
    const suppressClickRef = useRef<boolean>(false);

    const [width, setWidth] = useState<number>(600);
    const [view, setView] = useState<LiveMapView>(() =>
        viewFromCenter(point ?? defaultCenter, zoom),
    );
    const [locating, setLocating] = useState<boolean>(false);
    const [geoError, setGeoError] = useState<string | null>(null);

    const viewport: LiveMapViewport = useMemo(() => ({ width, height }), [width, height]);

    useEffect(() => {
        const node = containerRef.current;
        if (!node || typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver((entries) => {
            const measured = entries[0]?.contentRect.width;
            if (measured && measured > 0) setWidth(measured);
        });
        observer.observe(node);
        return () => observer.disconnect();
    }, []);

    const lastExternalPoint = useRef<Coordinate | null>(point);
    useEffect(() => {
        if (!point) {
            lastExternalPoint.current = null;
            return;
        }
        const prev = lastExternalPoint.current;
        if (prev && prev.latitude === point.latitude && prev.longitude === point.longitude) return;
        lastExternalPoint.current = point;
        if (!draggingRef.current) {
            setView((current) => centerLiveView(current, point));
        }
    }, [point]);

    const emitPoint = useCallback(
        (raw: Coordinate): void => {
            const rounded = roundPoint(raw, precision);
            lastExternalPoint.current = rounded;
            onChange(rounded);
        },
        [onChange, precision],
    );

    const coordinateFromClient = (clientX: number, clientY: number): Coordinate | null => {
        const svg = svgRef.current;
        if (!svg) return null;
        const rect = svg.getBoundingClientRect();
        const scaleX = rect.width > 0 ? width / rect.width : 1;
        const scaleY = rect.height > 0 ? height / rect.height : 1;
        const px = (clientX - rect.left) * scaleX;
        const py = (clientY - rect.top) * scaleY;
        return unprojectViewportPixel(view, viewport, px, py);
    };

    const handleMapClick = (event: ReactMouseEvent<SVGSVGElement>): void => {
        if (disabled) return;
        if (suppressClickRef.current) {
            suppressClickRef.current = false;
            return;
        }
        const next = coordinateFromClient(event.clientX, event.clientY);
        if (next) emitPoint(next);
    };

    const handlePinPointerDown = (event: ReactPointerEvent<SVGGElement>): void => {
        if (disabled) return;
        event.stopPropagation();
        draggingRef.current = true;
        suppressClickRef.current = false;
        event.currentTarget.setPointerCapture?.(event.pointerId);
    };

    const handlePinPointerMove = (event: ReactPointerEvent<SVGGElement>): void => {
        if (disabled || !draggingRef.current) return;
        event.stopPropagation();
        suppressClickRef.current = true;
        const next = coordinateFromClient(event.clientX, event.clientY);
        if (next) emitPoint(next);
    };

    const handlePinPointerUp = (event: ReactPointerEvent<SVGGElement>): void => {
        if (!draggingRef.current) return;
        event.stopPropagation();
        draggingRef.current = false;
        event.currentTarget.releasePointerCapture?.(event.pointerId);
    };

    const handlePinKeyDown = (event: ReactKeyboardEvent<SVGGElement>): void => {
        if (disabled || !point) return;
        const step = event.shiftKey ? keyboardStep * 10 : keyboardStep;
        let nextLat = point.latitude;
        let nextLng = point.longitude;
        if (event.key === "ArrowUp") nextLat += step;
        else if (event.key === "ArrowDown") nextLat -= step;
        else if (event.key === "ArrowRight") nextLng += step;
        else if (event.key === "ArrowLeft") nextLng -= step;
        else return;
        event.preventDefault();
        emitPoint({ latitude: nextLat, longitude: nextLng });
    };

    const handleUseMyLocation = (): void => {
        if (disabled || locating) return;
        setGeoError(null);
        if (typeof navigator === "undefined" || !navigator.geolocation) {
            setGeoError(text.t("tempest.locationPicker.geoUnavailable"));
            return;
        }
        setLocating(true);
        navigator.geolocation.getCurrentPosition(
            (position) => {
                setLocating(false);
                const next = roundPoint(
                    {
                        latitude: position.coords.latitude,
                        longitude: position.coords.longitude,
                    },
                    precision,
                );
                setView((current) => centerLiveView(current, next));
                lastExternalPoint.current = next;
                onChange(next);
            },
            (error) => {
                setLocating(false);
                setGeoError(
                    error.code === 1
                        ? text.t("tempest.locationPicker.geoDenied")
                        : text.t("tempest.locationPicker.geoError"),
                );
            },
        );
    };

    const pinPixel = point ? projectLive(view, viewport, point) : null;
    const tiles = useMemo(
        () => (tileUrl ? tilesForView(view, viewport, tileUrl, tileMaxZoom) : []),
        [tileUrl, view, viewport, tileMaxZoom],
    );

    const gridLines = useMemo(() => {
        if (tileUrl) return null;
        const cols = 6;
        const rows = 4;
        return {
            vertical: Array.from({ length: cols - 1 }, (_, i) => ((i + 1) * width) / cols),
            horizontal: Array.from({ length: rows - 1 }, (_, i) => ((i + 1) * height) / rows),
        };
    }, [tileUrl, width, height]);

    return (
        <div className={cn(styles.root, className)} {...rest}>
            <div
                ref={containerRef}
                className={styles.viewport}
                style={{ height }}
                role="region"
                aria-label={mapLabel}
            >
                <svg
                    ref={svgRef}
                    className={cn(styles.svg, disabled && styles.svgDisabled)}
                    width="100%"
                    height={height}
                    viewBox={`0 0 ${width} ${height}`}
                    preserveAspectRatio="xMidYMid slice"
                    onClick={handleMapClick}
                >
                    {tiles.length > 0 && (
                        <g className={styles.tiles} aria-hidden="true">
                            {tiles.map((tile) => (
                                <image
                                    key={tile.url}
                                    href={tile.url}
                                    x={tile.x}
                                    y={tile.y}
                                    width={tile.size}
                                    height={tile.size}
                                />
                            ))}
                        </g>
                    )}

                    {gridLines && (
                        <g className={styles.grid} aria-hidden="true">
                            {gridLines.vertical.map((x) => (
                                <line key={`v-${x}`} x1={x} y1={0} x2={x} y2={height} />
                            ))}
                            {gridLines.horizontal.map((y) => (
                                <line key={`h-${y}`} x1={0} y1={y} x2={width} y2={y} />
                            ))}
                        </g>
                    )}

                    {pinPixel && (
                        <g
                            className={styles.pin}
                            transform={`translate(${pinPixel.x}, ${pinPixel.y})`}
                            role="button"
                            tabIndex={disabled ? -1 : 0}
                            aria-label={text.t("tempest.locationPicker.pinLabel")}
                            onPointerDown={handlePinPointerDown}
                            onPointerMove={handlePinPointerMove}
                            onPointerUp={handlePinPointerUp}
                            onPointerCancel={handlePinPointerUp}
                            onKeyDown={handlePinKeyDown}
                        >
                            <path
                                className={styles.pinShape}
                                d="M0 -28 C-9 -28 -15 -21 -15 -13 C-15 -4 0 0 0 0 C0 0 15 -4 15 -13 C15 -21 9 -28 0 -28 Z"
                            />
                            <circle className={styles.pinDot} cx={0} cy={-14} r={5} />
                        </g>
                    )}
                </svg>

                {tileAttribution && <span className={styles.attribution}>{tileAttribution}</span>}
            </div>

            {(showGeolocation || (showCoordinates && point)) && (
                <div className={styles.footer}>
                    {showGeolocation && (
                        <button
                            type="button"
                            className={styles.locateButton}
                            disabled={disabled || locating}
                            onClick={handleUseMyLocation}
                        >
                            <LocateFixed size={16} aria-hidden />
                            <span>
                                {locating ? text.t("tempest.locationPicker.locating") : locateLabel}
                            </span>
                        </button>
                    )}
                    {showCoordinates && point && (
                        <span className={styles.coords}>
                            {text.t("tempest.locationPicker.coordinates", {
                                lat: point.latitude.toFixed(precision),
                                lng: point.longitude.toFixed(precision),
                            })}
                        </span>
                    )}
                </div>
            )}

            {geoError && (
                <p className={styles.error} role="alert">
                    {geoError}
                </p>
            )}
        </div>
    );
}
