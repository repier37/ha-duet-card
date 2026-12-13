import React, { useContext } from 'react';
import ThreedyContext from '../../Contexts/ThreedyContext';
import { getEntity } from '../../Utils/HomeAssistant';

import styles from './styles';
import {getEntityName, percentComplete, renderStats} from "./utils";

type StatsProps = {
    showPercent?: boolean
};

/** Thumbnail of the file being printed (camera.<name>_thumbnail of the integration). */
const Thumbnail = ({ hass, config }) => {
    if (config.show_thumbnail === false || !config.base_entity) return null;
    const camera = getEntity(hass, config.base_entity.replace(/^sensor\./, 'camera.') + '_thumbnail');
    if (!camera || camera.state === 'unavailable' || !camera.attributes.entity_picture) return null;
    const file = getEntity(hass, getEntityName(config, 'File'));
    const url = `${camera.attributes.entity_picture}&file=${encodeURIComponent(file ? file.state : '')}`;
    return <img src={url} style={{ ...styles.Thumbnail }} alt="" />;
};

const Stats: React.FC<StatsProps> = ({ showPercent = true }) => {

    const {
        hass,
        config,
    } = useContext(ThreedyContext);

    const round = config.round === undefined ? true : config.round;
    const percent = percentComplete(hass, config);

    return (
        <div style={{ ...styles.Stats }}>
            {
                showPercent ? (
                    <div style={{ ...styles.Percent }}>
                        <Thumbnail hass={hass} config={config} />
                        <p style={{ ...styles.PercentText }}>{round ? Math.round(percent) : percent.toFixed(1)}%</p>
                    </div>
                ) : (null)
            }
            <div style={{ ...styles.Monitored }}>
                {
                    config.monitored ? renderStats(hass, config) : null
                }
            </div>
        </div>
    )
}

export default Stats;
