import React from 'react';
import {HomeAssistant, ThreedyCondition, ThreedyConfig} from "../../types";
import TemperatureStat from "./TemperatureStat";
import { getEntity } from '../../Utils/HomeAssistant';
import { printerState, statusInfo } from '../../Utils/Status';
import { localize } from '../../Translations';
import Stat from "./Stat";
import TimeStat from "./TimeStat";

/**
 * Entity id of a value of the integration, built from base_entity
 * (contract with hass-Duet3D: do not rename these suffixes).
 */
const getEntityName = (
    config: ThreedyConfig,
    condition: ThreedyCondition | string
): string | undefined => {
    const baseName = config.base_entity;
    switch (condition) {
        case 'Status':
            return `${baseName}_current_state`
        case 'Remaining':
            return `${baseName}_time_remaining`
        case 'Elapsed':
            return `${baseName}_time_elapsed`
        case 'Hotend':
            return `${baseName}_tool_1_current_temperature`
        case 'Hotend2':
            return `${baseName}_tool_2_current_temperature`
        case 'Bed':
            return `${baseName}_tool_bed_current_temperature`
        case 'Progress':
            return `${baseName}_progress`
        // added with hass-Duet3D v0.2.0 (optional: the card works without them)
        case 'FileProgress':
            return `${baseName}_file_progress`
        case 'Layer':
            return `${baseName}_current_layer`
        case 'TotalLayers':
            return `${baseName}_total_layers`
        case 'File':
            return `${baseName}_file_name`
        case 'X':
            return `${baseName}_position_x`
        case 'Y':
            return `${baseName}_position_y`
        case 'Z':
            return `${baseName}_position_z`
        default:
            return undefined
    }
};

/** Target temperature entity for a current-temperature entity. */
const targetEntityName = (entityId: string | undefined) =>
    entityId ? entityId.replace('_current_temperature', '_active_temperature') : undefined;

/** State of an entity as a number, or undefined (missing / unavailable). */
const numericState = (hass: HomeAssistant, entityId: string | undefined): number | undefined => {
    const entity = getEntity(hass, entityId);
    if (!entity) return undefined;
    const value = parseFloat(entity.state);
    return isNaN(value) ? undefined : value;
};

const renderTemperature = (
    hass: HomeAssistant,
    config: ThreedyConfig,
    condition: ThreedyCondition,
    defaultName: string
) => {
    const entityId = getEntityName(config, condition);
    const entity = getEntity(hass, entityId);
    return (
        <TemperatureStat
            key={condition}
            name={defaultName}
            temperatureEntity={entity}
            targetEntity={getEntity(hass, targetEntityName(entityId))}
            config={config}
        />
    )
};

/**
 * Function to dynamically render a stat by determining what type of stat it is
 */
const renderCondition = (
    hass: HomeAssistant,
    config: ThreedyConfig,
    condition: ThreedyCondition | string
) => {

    const printerStatus = printerState(hass, config);

    switch (condition) {
        case ThreedyCondition.Status:
            return (
                <Stat key={condition} name={localize(hass, 'stat.status')} value={statusInfo(hass, printerStatus).label} />
            )
        case ThreedyCondition.ETA:
            return (
                <TimeStat
                    key={condition}
                    name={localize(hass, 'stat.eta')}
                    timeEntity={ getEntity(hass, getEntityName(config, ThreedyCondition.Remaining)) }
                    condition={condition}
                    config={config}
                    direction={0}
                    status={printerStatus}
                    hass={hass}
                />
            )
        case ThreedyCondition.Elapsed:
            return (
                <TimeStat
                    key={condition}
                    name={localize(hass, 'stat.elapsed')}
                    timeEntity={ getEntity(hass, getEntityName(config, condition)) }
                    condition={condition}
                    config={config}
                    direction={1}
                    status={printerStatus}
                    hass={hass}
                />
            )
        case ThreedyCondition.Remaining:
            return (
                <TimeStat
                    key={condition}
                    name={localize(hass, 'stat.remaining')}
                    timeEntity={ getEntity(hass, getEntityName(config, condition)) }
                    condition={condition}
                    config={config}
                    direction={-1}
                    status={printerStatus}
                    hass={hass}
                />
            )
        case ThreedyCondition.Bed:
            return renderTemperature(hass, config, condition, localize(hass, 'stat.bed'));
        case ThreedyCondition.Hotend:
            return renderTemperature(hass, config, condition, localize(hass, 'stat.hotend'));
        case ThreedyCondition.Hotend2:
            return renderTemperature(hass, config, condition, localize(hass, 'stat.hotend2'));
        case ThreedyCondition.Layer: {
            const layer = numericState(hass, getEntityName(config, 'Layer'));
            const total = numericState(hass, getEntityName(config, 'TotalLayers'));
            const value = layer === undefined ? '-' : total ? `${layer} / ${total}` : `${layer}`;
            return <Stat key={condition} name={localize(hass, 'stat.layer')} value={value} />
        }
        case ThreedyCondition.File: {
            const entity = getEntity(hass, getEntityName(config, 'File'));
            const value = entity && entity.state !== 'unavailable' && entity.state !== 'unknown' ? entity.state : '-';
            return <Stat key={condition} name={localize(hass, 'stat.file')} value={value} />
        }
        default:
            return null;
    }

}

/**
 * Function to render all stats
 */
const renderStats = (
    hass: HomeAssistant,
    config: ThreedyConfig
) => {
    return config.monitored.map(
        condition => renderCondition( hass, config, condition )
    )
}

/**
 * Progress in %: by file position when the integration gives it (exact),
 * otherwise by filament (older integrations). 0 when unknown.
 */
const percentComplete = (
    hass: HomeAssistant,
    config: ThreedyConfig
): number => {
    const byFile = numericState(hass, getEntityName(config, 'FileProgress'));
    if (byFile !== undefined) return byFile;
    const byFilament = numericState(hass, getEntityName(config, ThreedyCondition.Progress));
    return byFilament === undefined ? 0 : byFilament;
}

export {
    renderStats,
    percentComplete,
    getEntityName,
    numericState
}
