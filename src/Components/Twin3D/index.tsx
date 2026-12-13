import React, { useContext, useEffect, useRef, useState } from 'react';
import ThreedyContext from '../../Contexts/ThreedyContext';
import { getEntity } from '../../Utils/HomeAssistant';
import { getEntityName, numericState } from '../Stats/utils';
import { printerState, isJobRunning } from '../../Utils/Status';
import { TwinScene, Toolpath, parseToolpath, Volume } from './Scene';

/**
 * Digital twin: the part being printed in 3D, from the toolpath served by
 * hass-Duet3D >= 0.3.0. Loaded only when `twin_3d: true` (separate file).
 */

const axisRange = (hass, entityId, fallback: number): [number, number] => {
    const entity = getEntity(hass, entityId);
    const min = entity ? parseFloat(entity.attributes.min) : NaN;
    const max = entity ? parseFloat(entity.attributes.max) : NaN;
    return !isNaN(min) && !isNaN(max) && max > min ? [min, max] : [0, fallback];
};

const download = async (hass, url: string): Promise<ArrayBuffer> => {
    // hass.fetchWithAuth adds the login of the current user
    const response: Response = hass.fetchWithAuth
        ? await hass.fetchWithAuth(`/api/${url}`)
        : await fetch(`/api/${url}`, { headers: { Authorization: `Bearer ${hass.auth.data.access_token}` } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.arrayBuffer();
};

const cssColor = (name: string, fallback: string) => {
    const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return value || fallback;
};

const Twin3D = () => {
    const { hass, config } = useContext(ThreedyContext);
    const container = useRef<HTMLDivElement>(null);
    const scene = useRef<TwinScene>();
    const [toolpath, setToolpath] = useState<Toolpath>();
    const [message, setMessage] = useState<string>();

    const progressEntity = getEntity(hass, getEntityName(config, 'FileProgress'));
    const attrs = progressEntity ? progressEntity.attributes : {};
    const url: string | undefined = attrs.toolpath_url;
    const status: string = attrs.toolpath_status || 'none';
    const file: string | undefined = attrs.toolpath_file;
    const filePosition = parseFloat(attrs.file_position);
    const state = printerState(hass, config);

    const size = config.printer_config || {};
    const volume: Volume = {
        x: axisRange(hass, getEntityName(config, 'X'), size.x || 300),
        y: axisRange(hass, getEntityName(config, 'Y'), size.y || 300),
        z: axisRange(hass, getEntityName(config, 'Z'), size.z || 300),
    };

    // create / destroy the three.js scene
    useEffect(() => {
        if (!container.current) return;
        const twin = new TwinScene(container.current, {
            printed: cssColor('--primary-color', '#03a9f4'),
            layer: '#ff9800',
            ghost: cssColor('--primary-color', '#03a9f4'),
            text: cssColor('--primary-text-color', '#212121'),
        });
        scene.current = twin;
        const observer = new ResizeObserver(() => twin.resize());
        observer.observe(container.current);
        return () => {
            observer.disconnect();
            twin.dispose();
            scene.current = undefined;
        };
    }, []);

    useEffect(() => {
        scene.current && scene.current.setVolume(volume);
    }, [volume.x[0], volume.x[1], volume.y[0], volume.y[1], volume.z[1]]);

    // download the toolpath once per file
    useEffect(() => {
        if (!url) {
            setMessage("L'intégration Duet3D 0.3.0 ou plus est nécessaire");
            return;
        }
        if (status === 'loading') { setMessage('Lecture du G-code sur la Duet…'); return; }
        if (status === 'error') { setMessage('G-code illisible'); return; }
        if (status !== 'ready') { setMessage('Aucune impression'); return; }
        if (toolpath && toolpath.file === file) return;
        let cancelled = false;
        setMessage('Chargement de la pièce…');
        download(hass, url)
            .then(buffer => {
                if (cancelled) return;
                setToolpath(parseToolpath(buffer));
                setMessage(undefined);
            })
            .catch(err => !cancelled && setMessage(`Pièce indisponible (${err.message})`));
        return () => { cancelled = true; };
    }, [url, status, file]);

    useEffect(() => {
        scene.current && scene.current.setToolpath(toolpath);
    }, [toolpath]);

    // progress: exact position in the file while a job runs, whole part otherwise
    const running = isJobRunning(state);
    useEffect(() => {
        if (!scene.current || !toolpath) return;
        scene.current.setProgress(isNaN(filePosition) ? 0 : filePosition, !running);
    }, [toolpath, filePosition, running]);

    const x = numericState(hass, getEntityName(config, 'X'));
    const y = numericState(hass, getEntityName(config, 'Y'));
    const z = numericState(hass, getEntityName(config, 'Z'));
    useEffect(() => {
        scene.current && scene.current.setNozzle(x, y, z);
    }, [x, y, z]);

    return (
        <div style={{ position: 'relative', width: '100%', height: config.twin_height || 320, boxSizing: 'border-box', padding: '0 16px 16px 16px' }}>
            <div ref={container} style={{ width: '100%', height: '100%', borderRadius: 12, overflow: 'hidden', background: 'rgba(127,127,127,0.08)' }} />
            {message ? (
                <p style={{ position: 'absolute', left: 0, right: 0, top: '45%', textAlign: 'center', margin: 0, opacity: 0.7, pointerEvents: 'none' }}>
                    {message}
                </p>
            ) : null}
        </div>
    );
};

export default Twin3D;
