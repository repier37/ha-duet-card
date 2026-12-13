import {HomeAssistant, ThreedyConfig} from "../types";

/** States where a print job is running (same list as the integration). */
export const JOB_STATES = [
    'processing', 'simulating', 'pausing', 'paused', 'resuming', 'cancelling', 'changingTool'
];

type StatusInfo = { label: string, color: string };

/** French label + colour for every RRF state, plus HA's own states. */
const STATUS: { [state: string]: StatusInfo } = {
    processing:   { label: 'Impression',          color: '#4caf50' },
    simulating:   { label: 'Simulation',          color: '#8bc34a' },
    pausing:      { label: 'Mise en pause',       color: '#ff9800' },
    paused:       { label: 'En pause',            color: '#ff9800' },
    resuming:     { label: 'Reprise',             color: '#8bc34a' },
    cancelling:   { label: 'Annulation',          color: '#ff5722' },
    changingTool: { label: "Changement d'outil",  color: '#8bc34a' },
    idle:         { label: 'Prête',               color: '#00bcd4' },
    busy:         { label: 'Occupée',             color: '#ffc107' },
    starting:     { label: 'Démarrage',           color: '#ffc107' },
    updating:     { label: 'Mise à jour',         color: '#9c27b0' },
    halted:       { label: 'Arrêt d’urgence',     color: '#f44336' },
    off:          { label: 'Éteinte',             color: '#9e9e9e' },
    disconnected: { label: 'Déconnectée',         color: '#9e9e9e' },
    offline:      { label: 'Hors ligne',          color: '#9e9e9e' },
};

const UNKNOWN: StatusInfo = { label: 'Inconnu', color: '#f44336' };

/** Printer state, never throws: 'offline' when the entity is missing / unavailable. */
export const printerState = (hass: HomeAssistant, config: ThreedyConfig): string => {
    const entity = hass && hass.states ? hass.states[`${config.base_entity}_current_state`] : undefined;
    if (!entity || entity.state === 'unavailable' || entity.state === 'unknown' || entity.state === '') {
        return 'offline';
    }
    return entity.state;
};

export const statusInfo = (state: string): StatusInfo => STATUS[state] || { ...UNKNOWN, label: state || UNKNOWN.label };

export const isJobRunning = (state: string): boolean => JOB_STATES.includes(state);
