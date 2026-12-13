import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/**
 * Toolpath sent by hass-Duet3D >= 0.3.0 (see toolpath.py for the format).
 */
export type Toolpath = {
    file: string,
    size: number,
    layers: [number, number][],      // [z, first path]
    pathOffsets: Uint32Array,        // file offset of each path
    pathIndexStart: Uint32Array,     // first index (segment buffer) of each path, + total
    positions: Float32Array,         // three.js coordinates
    bounds: number[][],
};

export const parseToolpath = (buffer: ArrayBuffer): Toolpath => {
    const headerLength = new Uint32Array(buffer, 0, 1)[0];
    const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headerLength)));
    let pos = 4 + headerLength;
    const starts = new Uint32Array(buffer, pos, header.paths + 1); pos += 4 * (header.paths + 1);
    const offsets = new Uint32Array(buffer, pos, header.paths); pos += 4 * header.paths;
    const verts = new Uint16Array(buffer, pos, header.vertices * 3);

    // G-code (x, y, z) -> three.js (x, z, -y): Y up, Y of the printer goes "into" the screen
    const [ox, oy, oz] = header.origin;
    const s = header.scale;
    const positions = new Float32Array(header.vertices * 3);
    for (let i = 0; i < header.vertices; i++) {
        positions[3 * i] = ox + verts[3 * i] * s;
        positions[3 * i + 1] = oz + verts[3 * i + 2] * s;
        positions[3 * i + 2] = -(oy + verts[3 * i + 1] * s);
    }

    // one segment per pair of consecutive vertices of a path
    const pathIndexStart = new Uint32Array(header.paths + 1);
    let count = 0;
    for (let p = 0; p < header.paths; p++) {
        pathIndexStart[p] = count;
        count += 2 * Math.max(0, starts[p + 1] - starts[p] - 1);
    }
    pathIndexStart[header.paths] = count;

    return {
        file: header.file,
        size: header.size,
        layers: header.layers,
        pathOffsets: offsets,
        pathIndexStart,
        positions,
        bounds: header.bounds,
        // kept for the index buffer
        ...{ _starts: starts },
    } as Toolpath;
};

const buildIndex = (toolpath: Toolpath): Uint32Array => {
    const starts: Uint32Array = (toolpath as any)._starts;
    const index = new Uint32Array(toolpath.pathIndexStart[toolpath.pathIndexStart.length - 1]);
    let k = 0;
    for (let p = 0; p < starts.length - 1; p++) {
        for (let v = starts[p]; v < starts[p + 1] - 1; v++) {
            index[k++] = v;
            index[k++] = v + 1;
        }
    }
    return index;
};

/** Number of paths already started at this file position (binary search). */
export const pathsPrinted = (toolpath: Toolpath, filePosition: number): number => {
    const offsets = toolpath.pathOffsets;
    let lo = 0, hi = offsets.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (offsets[mid] <= filePosition) lo = mid + 1; else hi = mid;
    }
    return lo;
};

export type Volume = { x: [number, number], y: [number, number], z: [number, number] };

/**
 * three.js scene of the twin: bed, part (printed / current layer / still to
 * print) and the nozzle. Renders only when something changes.
 */
export class TwinScene {
    private renderer: THREE.WebGLRenderer;
    private scene = new THREE.Scene();
    private camera: THREE.PerspectiveCamera;
    private controls: OrbitControls;
    private part = new THREE.Group();
    private ghost?: THREE.LineSegments;
    private printed?: THREE.LineSegments;
    private layer?: THREE.LineSegments;
    private nozzle: THREE.Group;
    private bed = new THREE.Group();
    private toolpath?: Toolpath;
    private target = new THREE.Vector3();
    private frame = 0;
    private disposed = false;

    constructor(private container: HTMLElement, private colors: { printed: string, layer: string, ghost: string, text: string }) {
        this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        container.appendChild(this.renderer.domElement);
        this.renderer.domElement.style.display = 'block';
        this.renderer.domElement.style.touchAction = 'none';

        this.camera = new THREE.PerspectiveCamera(40, 1, 1, 5000);
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.addEventListener('change', () => this.requestRender());

        this.scene.add(new THREE.AmbientLight(0xffffff, 1.2));
        const light = new THREE.DirectionalLight(0xffffff, 1.5);
        light.position.set(1, 2, 1);
        this.scene.add(light);
        this.scene.add(this.bed, this.part);

        // nozzle: hot end block + cone, tip at the origin of the group
        this.nozzle = new THREE.Group();
        const cone = new THREE.Mesh(
            new THREE.ConeGeometry(3, 8, 16),
            new THREE.MeshStandardMaterial({ color: 0xc8a040, metalness: 0.6, roughness: 0.4 })
        );
        cone.rotation.x = Math.PI;
        cone.position.y = 4;
        const block = new THREE.Mesh(
            new THREE.BoxGeometry(12, 8, 12),
            new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 0.3, roughness: 0.6 })
        );
        block.position.y = 12;
        this.nozzle.add(cone, block);
        this.scene.add(this.nozzle);

        this.resize();
    }

    setVolume(volume: Volume) {
        this.bed.clear();
        const [x0, x1] = volume.x, [y0, y1] = volume.y;
        const w = x1 - x0, d = y1 - y0;
        const plate = new THREE.Mesh(
            new THREE.BoxGeometry(w, 2, d),
            new THREE.MeshStandardMaterial({ color: 0x8a8a8a, roughness: 0.9, transparent: true, opacity: 0.35 })
        );
        plate.position.set(x0 + w / 2, -1.05, -(y0 + d / 2));
        const grid = new THREE.GridHelper(Math.max(w, d), Math.round(Math.max(w, d) / 10), 0x888888, 0x666666);
        grid.position.set(x0 + w / 2, 0.01, -(y0 + d / 2));
        (grid.material as THREE.Material).transparent = true;
        (grid.material as THREE.Material).opacity = 0.35;
        this.bed.add(plate, grid);

        const size = Math.max(w, d, volume.z[1] - volume.z[0]);
        this.target.set(x0 + w / 2, 0, -(y0 + d / 2));
        this.camera.position.set(this.target.x + size * 0.9, size * 0.8, this.target.z + size * 1.1);
        this.controls.target.copy(this.target);
        this.camera.far = size * 20;
        this.camera.updateProjectionMatrix();
        this.controls.update();
        this.requestRender();
    }

    setToolpath(toolpath: Toolpath | undefined) {
        this.part.clear();
        [this.ghost, this.printed, this.layer].forEach(o => o && o.geometry.dispose());
        this.ghost = this.printed = this.layer = undefined;
        this.toolpath = toolpath;
        if (!toolpath || toolpath.positions.length === 0) {
            this.requestRender();
            return;
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(toolpath.positions, 3));
        geometry.setIndex(new THREE.BufferAttribute(buildIndex(toolpath), 1));
        geometry.computeBoundingSphere();

        const make = (color: string, opacity: number) => new THREE.LineSegments(
            geometry,
            new THREE.LineBasicMaterial({ color: new THREE.Color(color), transparent: opacity < 1, opacity, depthWrite: opacity >= 1 })
        );
        this.ghost = make(this.colors.ghost, 0.22);
        this.printed = make(this.colors.printed, 1);
        this.layer = make(this.colors.layer, 1);
        this.layer.renderOrder = 2;
        this.part.add(this.ghost, this.printed, this.layer);

        // focus the camera on the part
        const [lo, hi] = toolpath.bounds;
        this.controls.target.set((lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2, -(lo[1] + hi[1]) / 2);
        const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 20);
        const t = this.controls.target;
        this.camera.position.set(t.x + size * 1.0, t.y + size * 0.55, t.z + size * 1.4);
        this.controls.update();
        this.setProgress(0, true);
    }

    /** filePosition: bytes already read by the board. showAll: whole part (no job). */
    setProgress(filePosition: number, showAll = false) {
        const tp = this.toolpath;
        if (!tp || !this.printed || !this.layer || !this.ghost) return;
        const total = tp.pathIndexStart[tp.pathIndexStart.length - 1];
        const paths = showAll ? tp.pathOffsets.length : pathsPrinted(tp, filePosition);
        const printedCount = tp.pathIndexStart[paths];

        // current layer: from the first path of the layer of the last printed path
        let layerStart = 0;
        for (const [, firstPath] of tp.layers) {
            if (firstPath < paths) layerStart = firstPath; else break;
        }
        const layerIndex = tp.pathIndexStart[layerStart];

        // the 3 objects share one geometry: each sets its own range just before drawing
        this.printed.onBeforeRender = () => this.printed!.geometry.setDrawRange(0, showAll ? total : layerIndex);
        this.layer.onBeforeRender = () => this.layer!.geometry.setDrawRange(showAll ? total : layerIndex, showAll ? 0 : printedCount - layerIndex);
        this.ghost.onBeforeRender = () => this.ghost!.geometry.setDrawRange(showAll ? 0 : printedCount, total);
        this.requestRender();
    }

    /** Nozzle tip in G-code coordinates. */
    setNozzle(x?: number, y?: number, z?: number) {
        if (x === undefined || y === undefined || z === undefined) {
            this.nozzle.visible = false;
        } else {
            this.nozzle.visible = true;
            this.nozzleTarget = new THREE.Vector3(x, z, -y);
            if (!this.nozzleSet) {
                this.nozzle.position.copy(this.nozzleTarget);
                this.nozzleSet = true;
            }
        }
        this.requestRender();
    }
    private nozzleTarget?: THREE.Vector3;
    private nozzleSet = false;

    resize() {
        const width = this.container.clientWidth || 300;
        const height = this.container.clientHeight || 300;
        this.renderer.setSize(width, height, false);
        this.renderer.domElement.style.width = '100%';
        this.renderer.domElement.style.height = '100%';
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.requestRender();
    }

    requestRender() {
        if (this.frame || this.disposed) return;
        this.frame = requestAnimationFrame(() => {
            this.frame = 0;
            this.render();
        });
    }

    private render() {
        let again = this.controls.update();
        if (this.nozzleTarget) {
            // glide to the new position (refresh every 5 s while printing)
            const distance = this.nozzle.position.distanceTo(this.nozzleTarget);
            if (distance > 0.05) {
                this.nozzle.position.lerp(this.nozzleTarget, 0.04);
                again = true;
            } else {
                this.nozzle.position.copy(this.nozzleTarget);
            }
        }
        this.renderer.render(this.scene, this.camera);
        if (again) this.requestRender();
    }

    dispose() {
        this.disposed = true;
        if (this.frame) cancelAnimationFrame(this.frame);
        this.setToolpath(undefined);
        this.controls.dispose();
        this.renderer.dispose();
        this.renderer.domElement.remove();
    }
}
