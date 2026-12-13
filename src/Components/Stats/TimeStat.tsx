import React, {useEffect, useState} from "react";
import {HassEntity} from "home-assistant-js-websocket";
import {ThreedyCondition, ThreedyConfig} from "../../types";
import { isJobRunning } from "../../Utils/Status";
import Stat from "./Stat";
import moment from 'moment';

const formatDuration = (
    time: number,
    round: boolean
) => {
    if (round) return moment.duration(time, "seconds").humanize();
    const t = moment.duration(Math.max(0, time), 'seconds');
    const d = Math.floor(t.asDays());
    const h = t.hours();
    const m = t.minutes();
    const s = t.seconds();
    const text = `${d > 0 ? `${d}j ` : ''}${h > 0 ? `${h}h ` : ''}${m > 0 ? `${m}min ` : ''}${d === 0 && h === 0 ? `${s}s` : ''}`;
    return text.trim() || '0s';
}

const renderTime = (
    time: number,
    condition: ThreedyCondition,
    config: ThreedyConfig
) => {
    const r = config.round_time;
    switch (condition) {
        case ThreedyCondition.Remaining:
        case ThreedyCondition.Elapsed:
            return formatDuration(time, r)
        case ThreedyCondition.ETA:
            return moment().add(time, 'seconds').format(config.use_24hr === false ? "h:mm a" : "HH:mm")
        default:
            return '-'
    }
}

/** The integration gives minutes; undefined when missing / unavailable. */
const getTotalSeconds = (timeEntity?: HassEntity): number | undefined => {
    if (!timeEntity) return undefined;
    const minutes = parseFloat(timeEntity.state);
    return isNaN(minutes) ? undefined : Math.round(minutes * 60);
}

type TimeStatProps = {
    name: string,
    timeEntity?: HassEntity,
    condition: ThreedyCondition
    config: ThreedyConfig,
    direction: number
    status: string
}

const TimeStat: React.FC<TimeStatProps> = ({name, timeEntity, condition, config, direction, status}) => {
    const totalSeconds = getTotalSeconds(timeEntity);
    const [ time, setTime ] = useState<number>(totalSeconds || 0);
    // count between two refreshes only while really printing (not paused)
    const ticking = status === 'processing' || status === 'simulating';

    useEffect(() => {
        setTime(totalSeconds || 0);
        if (!ticking || direction === 0) return;
        const id = window.setInterval(() => setTime(t => t + direction), 1000);
        return () => window.clearInterval(id);
    }, [timeEntity && timeEntity.state, ticking]);

    const showEmpty = !isJobRunning(status) || totalSeconds === undefined;

    return (
        <Stat
            name={name}
            value={ showEmpty ? "-" : renderTime(time, condition, config) }
        />
    )
}

export default TimeStat;
