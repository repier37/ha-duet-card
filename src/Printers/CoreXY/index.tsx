import React, { useContext } from 'react';
import ThreedyContext from '../../Contexts/ThreedyContext';
import { getEntity } from '../../Utils/HomeAssistant';
import { getEntityName, numericState } from '../../Components/Stats/utils';
import { printerState, isJobRunning } from '../../Utils/Status';

/**
 * CoreXY with a bed moving in Z (like the DBot), seen from the front.
 * Uses the real positions of hass-Duet3D >= 0.2.0 (sensor.<name>_position_x/y/z):
 * the head follows X, the bed goes down with Z, the printed part grows on the bed.
 * Axis limits come from the sensors' min / max attributes, or printer_config
 * { x, y, z } (mm), or 300 mm.
 */

const range = (hass, entityId, fallback: number) => {
    const entity = getEntity(hass, entityId);
    const min = entity ? parseFloat(entity.attributes.min) : NaN;
    const max = entity ? parseFloat(entity.attributes.max) : NaN;
    if (!isNaN(min) && !isNaN(max) && max > min) return { min, max };
    return { min: 0, max: fallback };
};

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

// movement between two refreshes (5 s while printing) is smoothed
const MOVE = { transition: 'transform 4.5s linear' };

const CoreXY = ({ printerConfig }) => {
    const { hass, config } = useContext(ThreedyContext);
    const size = printerConfig || {};

    const rx = range(hass, getEntityName(config, 'X'), size.x || 300);
    const ry = range(hass, getEntityName(config, 'Y'), size.y || 300);
    const rz = range(hass, getEntityName(config, 'Z'), size.z || 300);

    const x = numericState(hass, getEntityName(config, 'X'));
    const y = numericState(hass, getEntityName(config, 'Y'));
    const z = numericState(hass, getEntityName(config, 'Z'));
    const known = x !== undefined && z !== undefined;

    const W = rx.max - rx.min;          // build width (mm)
    const H = rz.max - rz.min;          // build height (mm)
    const M = 30;                       // frame margin
    const TOP = 52;                     // nozzle tip line
    const viewW = W + 2 * M;
    const viewH = TOP + H + 30;

    const headX = known ? clamp(x - rx.min, 0, W) : W / 2;
    const bedZ = known ? clamp(z - rz.min, 0, H) : 0;
    const running = isJobRunning(printerState(hass, config));

    // Y shown as depth: head a bit darker at the back
    const depth = y !== undefined ? clamp((y - ry.min) / (ry.max - ry.min), 0, 1) : 0.5;
    const headColor = `rgb(${Math.round(200 - 60 * depth)},${Math.round(200 - 60 * depth)},${Math.round(205 - 60 * depth)})`;

    const partWidth = Math.max(10, W * 0.3);

    return (
        <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
            <svg viewBox={`0 0 ${viewW} ${viewH}`} style={{ width: '100%', maxHeight: 260 }} preserveAspectRatio="xMidYMid meet">
                {/* frame */}
                <rect x={4} y={4} width={viewW - 8} height={viewH - 8} rx={10}
                      fill="none" stroke="#777" strokeWidth={8} />
                {/* build volume */}
                <rect x={M} y={TOP} width={W} height={H} rx={6} fill="rgba(127,127,127,0.08)" />
                {/* XY gantry rail */}
                <rect x={12} y={22} width={viewW - 24} height={8} rx={4} fill="#999" />

                {/* bed + printed part: move down with Z */}
                <g style={{ ...MOVE, transform: `translateY(${bedZ}px)` }}>
                    {running && bedZ > 0 ? (
                        <rect x={M + (W - partWidth) / 2} y={TOP - bedZ} width={partWidth} height={bedZ}
                              fill="var(--primary-color, #03a9f4)" opacity={0.85} rx={2}
                              style={{ transition: 'all 4.5s linear' }} />
                    ) : null}
                    <rect x={M - 6} y={TOP} width={W + 12} height={7} rx={3} fill="#999" />
                </g>

                {/* print head: moves with X */}
                <g style={{ ...MOVE, transform: `translateX(${headX}px)` }}>
                    <rect x={M - 18} y={14} width={36} height={30} rx={4} fill={headColor} />
                    <polygon points={`${M - 6},44 ${M + 6},44 ${M},${TOP}`} fill="#888" />
                </g>
            </svg>
            <p style={{ margin: '6px 0 0 0', fontSize: 12, opacity: 0.7, fontVariantNumeric: 'tabular-nums' }}>
                {known
                    ? `X ${x.toFixed(1)}  Y ${y !== undefined ? y.toFixed(1) : '-'}  Z ${z.toFixed(2)}`
                    : 'Position inconnue'}
            </p>
        </div>
    );
};

export default CoreXY;
