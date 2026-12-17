import {HomeAssistant, ThreedyConfig} from "../types";
import { localize, TextKey } from "../Translations";

/** States where a print job is running (same list as the integration). */
export const JOB_STATES = [
    'processing', 'simulating', 'pausing', 'paused', 'resuming', 'cancelling', 'changingTool'
];

type StatusInfo = { label: string, color: string };

/** Colour for every RRF state, plus HA's own states. The label is the text "status.<state>". */
const STATUS_COLORS: { [state: string]: string } = {
    processing:   '#4caf50',
    simulating:   '#8bc34a',
    pausing:      '#ff9800',
    paused:       '#ff9800',
    resuming:     '#8bc34a',
    cancelling:   '#ff5722',
    changingTool: '#8bc34a',
    idle:         '#00bcd4',
    busy:         '#ffc107',
    starting:     '#ffc107',
    updating:     '#9c27b0',
    halted:       '#f44336',
    off:          '#9e9e9e',
    disconnected: '#9e9e9e',
    offline:      '#9e9e9e',
};

const UNKNOWN_COLOR = '#f44336';

/** Printer state, never throws: 'offline' when the entity is missing / unavailable. */
export const printerState = (hass: HomeAssistant, config: ThreedyConfig): string => {
    const entity = hass && hass.states ? hass.states[`${config.base_entity}_current_state`] : undefined;
    if (!entity || entity.state === 'unavailable' || entity.state === 'unknown' || entity.state === '') {
        return 'offline';
    }
    return entity.state;
};

/** Label in the language of the user + colour; a state the card does not know is shown as it is. */
export const statusInfo = (hass: HomeAssistant, state: string): StatusInfo => STATUS_COLORS[state]
    ? { label: localize(hass, `status.${state}` as TextKey), color: STATUS_COLORS[state] }
    : { label: state || localize(hass, 'status.unknown'), color: UNKNOWN_COLOR };

export const isJobRunning = (state: string): boolean => JOB_STATES.includes(state);
