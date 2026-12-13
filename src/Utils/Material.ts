import { ThreedyConfig } from "../types";

/**
 * Colours of the twin come from what is really on the printer:
 * the filament (natural PLA by default) and the print sheet (textured PEI).
 * Both can be set in the card config to match the real ones.
 */
export const filamentColor = (config: ThreedyConfig) => config.filament_color || '#e9e4d8';
export const bedColor = (config: ThreedyConfig) => config.bed_color || '#b8925a';

/** Darker shade of a #rrggbb colour (outlines, shading in 2D). */
export const shade = (hex: string, factor: number) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
    if (!m) return hex;
    const n = parseInt(m[1], 16);
    const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * factor)));
    return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
};
