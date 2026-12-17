import React, { useContext, useState } from 'react';
import { IoPause, IoPlay, IoStop } from 'react-icons/io5';
import ThreedyContext from '../../Contexts/ThreedyContext';
import { getEntity } from '../../Utils/HomeAssistant';
import { localize, TextKey } from '../../Translations';

/**
 * Pause / resume / cancel, using the button entities of hass-Duet3D >= 0.2.0
 * (button.<name>_pause, _resume, _cancel). A button is shown only when its
 * entity exists and is usable in the current state.
 */
const ACTIONS: { suffix: string, label: TextKey, Icon: typeof IoPause, confirm?: TextKey }[] = [
    { suffix: 'pause',  label: 'action.pause',  Icon: IoPause },
    { suffix: 'resume', label: 'action.resume', Icon: IoPlay },
    { suffix: 'cancel', label: 'action.cancel', Icon: IoStop, confirm: 'action.cancel_confirm' },
];

const styles = {
    Row: {
        display: 'flex',
        flexDirection: 'row' as const,
        justifyContent: 'center',
        gap: 12,
        width: '100%',
        padding: '0 16px 16px 16px',
        boxSizing: 'border-box' as const,
    },
    Button: {
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        border: 'none',
        borderRadius: 18,
        padding: '8px 16px',
        fontSize: 15,
        cursor: 'pointer',
        color: 'var(--text-primary-color, white)',
        backgroundColor: 'var(--primary-color)',
    },
};

const Actions = () => {
    const { hass, config } = useContext(ThreedyContext);
    const [busy, setBusy] = useState(false);

    if (config.show_actions === false || !config.base_entity) return null;
    const base = config.base_entity.replace(/^sensor\./, 'button.');

    const buttons = ACTIONS
        .map(action => ({ ...action, entity: getEntity(hass, `${base}_${action.suffix}`) }))
        .filter(action => action.entity && action.entity.state !== 'unavailable');

    if (buttons.length === 0) return null;

    const press = async (action) => {
        if (action.confirm && !window.confirm(localize(hass, action.confirm))) return;
        setBusy(true);
        try {
            await hass.callService('button', 'press', { entity_id: action.entity.entity_id });
        } finally {
            setBusy(false);
        }
    };

    return (
        <div style={styles.Row}>
            {buttons.map(action => (
                <button
                    key={action.suffix}
                    style={{
                        ...styles.Button,
                        opacity: busy ? 0.5 : 1,
                        backgroundColor: action.suffix === 'cancel' ? 'var(--error-color, #db4437)' : styles.Button.backgroundColor,
                    }}
                    disabled={busy}
                    onClick={() => press(action)}
                >
                    <action.Icon /> {localize(hass, action.label)}
                </button>
            ))}
        </div>
    );
};

export default Actions;
