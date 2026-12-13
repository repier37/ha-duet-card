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

/**
 * Walls of the part: each path becomes a vertical ribbon one layer high, lit
 * like plastic. Index ranges stay in path order (progress = draw range).
 */
const buildWalls = (toolpath: Toolpath) => {
    const starts: Uint32Array = (toolpath as any)._starts;
    const src = toolpath.positions;
    const vertices = src.length / 3;
    const position = new Float32Array(vertices * 4 * 3);
    const normal = new Float32Array(vertices * 4 * 3);
    const index = new Uint32Array(toolpath.pathIndexStart[toolpath.pathIndexStart.length - 1] * 6);
    const pathIndexStart = new Uint32Array(toolpath.pathIndexStart.length);

    // layer height of each path (first layer: its own z)
    const layerHeight = new Float32Array(starts.length - 1);
    let prevZ = 0;
    toolpath.layers.forEach(([z, first], i) => {
        const next = i + 1 < toolpath.layers.length ? toolpath.layers[i + 1][1] : starts.length - 1;
        const h = Math.max(0.05, Math.min(1, z - prevZ));
        for (let p = first; p < next; p++) layerHeight[p] = h;
        prevZ = z;
    });

    // keep the walls (closed loops: perimeters, holes), not the infill;
    // a layer without any closed loop (vase mode...) keeps everything
    const closed = new Uint8Array(starts.length - 1);
    const layerHasLoop = new Uint8Array(toolpath.layers.length);
    const layerOf = new Uint32Array(starts.length - 1);
    toolpath.layers.forEach(([, first], i) => {
        const next = i + 1 < toolpath.layers.length ? toolpath.layers[i + 1][1] : starts.length - 1;
        for (let p = first; p < next; p++) {
            layerOf[p] = i;
            const a = starts[p], b = starts[p + 1] - 1;
            if (b - a >= 3 && Math.hypot(src[3 * a] - src[3 * b], src[3 * a + 2] - src[3 * b + 2]) < 1) {
                closed[p] = 1;
                layerHasLoop[i] = 1;
            }
        }
        // only the outer skin: drop loops lying inside another loop of the layer
        // (inner perimeters), so the part reads as one clean volume
        const boxes: [number, number, number, number, number][] = [];
        for (let p = first; p < next; p++) {
            if (!closed[p]) continue;
            let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
            for (let v = starts[p]; v < starts[p + 1]; v++) {
                const x = src[3 * v], z = src[3 * v + 2];
                if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
            }
            boxes.push([p, x0, x1, z0, z1]);
        }
        for (const [p, x0, x1, z0, z1] of boxes) {
            const inside = boxes.some(([q, a0, a1, c0, c1]) => q !== p
                && a0 <= x0 + 0.01 && a1 >= x1 - 0.01 && c0 <= z0 + 0.01 && c1 >= z1 - 0.01
                && (a1 - a0) * (c1 - c0) > (x1 - x0) * (z1 - z0));
            if (inside) closed[p] = 2; // inner loop: used for nothing
        }
    });

    let k = 0;
    const LEDGE = 1.2; // mm: flat band on top of each wall, closes the terraces
    for (let p = 0; p < starts.length - 1; p++) {
        pathIndexStart[p] = k;
        if (closed[p] !== 1 && layerHasLoop[layerOf[p]]) continue;
        const h = layerHeight[p] || 0.2;
        const v0 = starts[p], v1 = starts[p + 1];

        // outward side of the loop: normals point away from its centre
        let cx = 0, cz = 0;
        for (let v = v0; v < v1; v++) { cx += src[3 * v]; cz += src[3 * v + 2]; }
        cx /= (v1 - v0); cz /= (v1 - v0);
        let sign = 0;
        const normals: number[] = [];
        for (let v = v0; v < v1; v++) {
            const a = v > v0 ? v - 1 : v, b = v < v1 - 1 ? v + 1 : v;
            let nx = -(src[3 * b + 2] - src[3 * a + 2]), nz = src[3 * b] - src[3 * a];
            const len = Math.hypot(nx, nz) || 1;
            nx /= len; nz /= len;
            normals.push(nx, nz);
            sign += nx * (src[3 * v] - cx) + nz * (src[3 * v + 2] - cz);
        }
        const out = sign >= 0 ? 1 : -1;
        const ledge = closed[p] === 1 ? LEDGE : 0;

        for (let v = v0; v < v1; v++) {
            const x = src[3 * v], y = src[3 * v + 1], z = src[3 * v + 2];
            const nx = out * normals[2 * (v - v0)], nz = out * normals[2 * (v - v0) + 1];
            const bottom = 4 * v, top = bottom + 1, flat = bottom + 2, inner = bottom + 3;
            // wall: a bit taller than the layer, no cracks between layers
            position.set([x, y - h * 1.8, z], 3 * bottom);
            position.set([x, y, z], 3 * top);
            normal.set([nx, 0, nz], 3 * bottom);
            normal.set([nx, 0, nz], 3 * top);
            // ledge: flat band going inwards
            position.set([x, y, z], 3 * flat);
            position.set([x - nx * ledge, y, z - nz * ledge], 3 * inner);
            // same shading as the wall: closes the gaps without drawing layer lines
            normal.set([nx, 0, nz], 3 * flat);
            normal.set([nx, 0, nz], 3 * inner);
            if (v < v1 - 1) {
                const nb = bottom + 4, nt = top + 4, nf = flat + 4, ni = inner + 4;
                index.set([bottom, top, nb, top, nt, nb], k);
                k += 6;
                if (ledge) {
                    index.set([flat, inner, nf, inner, ni, nf], k);
                    k += 6;
                }
            }
        }
    }
    pathIndexStart[starts.length - 1] = k;
    return { position, normal, index: index.subarray(0, k), pathIndexStart, closed };
};

/**
 * Flat top of the part at a layer: the outer closed loops of that layer
 * (loops inside another loop are holes or inner perimeters).
 */
const buildCap = (toolpath: Toolpath, closed: Uint8Array, layer: number): THREE.BufferGeometry | undefined => {
    const starts: Uint32Array = (toolpath as any)._starts;
    const src = toolpath.positions;
    const [z, first] = toolpath.layers[layer];
    const next = layer + 1 < toolpath.layers.length ? toolpath.layers[layer + 1][1] : starts.length - 1;
    const loops: { pts: THREE.Vector2[], box: THREE.Box2 }[] = [];
    for (let p = first; p < next; p++) {
        if (closed[p] !== 1) continue;
        const pts: THREE.Vector2[] = [];
        for (let v = starts[p]; v < starts[p + 1]; v++) pts.push(new THREE.Vector2(src[3 * v], -src[3 * v + 2]));
        loops.push({ pts, box: new THREE.Box2().setFromPoints(pts) });
    }
    if (!loops.length) return undefined;
    const area = (b: THREE.Box2) => (b.max.x - b.min.x) * (b.max.y - b.min.y);
    loops.sort((a, b) => area(b.box) - area(a.box));
    const outers: typeof loops = [];
    const shapes: THREE.Shape[] = [];
    for (const loop of loops) {
        const parent = outers.find(o => o.box.containsBox(loop.box));
        if (!parent) {
            outers.push(loop);
            shapes.push(new THREE.Shape(loop.pts));
        }
    }
    const geometry = new THREE.ShapeGeometry(shapes);
    geometry.rotateX(-Math.PI / 2);
    geometry.translate(0, z + 0.01, 0);
    return geometry;
};

/** Textured print sheet (fine grain), drawn once in a canvas. */
const sheetTexture = (color: string) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9000; i++) {
        ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
        ctx.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 1.5);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
};

/** Soft round shadow under the part. */
const contactShadow = () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(0,0,0,0.35)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(canvas);
};

const roundedRect = (w: number, d: number, r: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2 + r, -d / 2);
    shape.lineTo(w / 2 - r, -d / 2);
    shape.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + r);
    shape.lineTo(w / 2, d / 2 - r);
    shape.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2);
    shape.lineTo(-w / 2 + r, d / 2);
    shape.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r);
    shape.lineTo(-w / 2, -d / 2 + r);
    shape.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + r, -d / 2);
    return shape;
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
    private ghost?: THREE.Mesh;
    private printed?: THREE.Mesh;
    private layer?: THREE.Mesh;
    private walls?: { pathIndexStart: Uint32Array, closed: Uint8Array };
    private cap?: THREE.Mesh;
    private capLayer = -1;
    private shadow?: THREE.Mesh;
    private nozzle: THREE.Group;
    private bed = new THREE.Group();
    private toolpath?: Toolpath;
    private target = new THREE.Vector3();
    private frame = 0;
    private disposed = false;

    constructor(private container: HTMLElement, private colors: { filament: string, bed: string }) {
        this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        container.appendChild(this.renderer.domElement);
        this.renderer.domElement.style.display = 'block';
        this.renderer.domElement.style.touchAction = 'none';

        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.camera = new THREE.PerspectiveCamera(32, 1, 1, 5000);
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.addEventListener('change', () => this.requestRender());

        // soft workshop light: sky from above, warm bounce from the sheet
        this.scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7350, 2.2));
        const key = new THREE.DirectionalLight(0xffffff, 1.6);
        key.position.set(-1, 2, 1.5);
        const rim = new THREE.DirectionalLight(0xffffff, 0.6);
        rim.position.set(1.5, 1, -1);
        this.scene.add(key, rim);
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
        // print sheet: rounded spring steel plate with a fine texture
        const texture = sheetTexture(this.colors.bed);
        texture.repeat.set(w / 60, d / 60);
        const plate = new THREE.Mesh(
            new THREE.ExtrudeGeometry(roundedRect(w + 10, d + 10, 8), { depth: 2, bevelEnabled: true, bevelSize: 0.8, bevelThickness: 0.8, bevelSegments: 2 }),
            new THREE.MeshStandardMaterial({ map: texture, roughness: 0.75, metalness: 0.25 })
        );
        plate.rotation.x = -Math.PI / 2;
        plate.position.set(x0 + w / 2, -2.8, -(y0 + d / 2));
        this.bed.add(plate);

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
        [this.ghost, this.printed, this.layer, this.shadow, this.cap].forEach(o => o && o.geometry.dispose());
        this.ghost = this.printed = this.layer = this.shadow = this.cap = undefined;
        this.capLayer = -1;
        this.walls = undefined;
        this.toolpath = toolpath;
        if (!toolpath || toolpath.positions.length === 0) {
            this.requestRender();
            return;
        }
        const walls = buildWalls(toolpath);
        this.walls = walls;
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(walls.position, 3));
        geometry.setAttribute('normal', new THREE.BufferAttribute(walls.normal, 3));
        geometry.setIndex(new THREE.BufferAttribute(walls.index, 1));
        geometry.computeBoundingSphere();

        const filament = new THREE.Color(this.colors.filament);
        const make = (material: THREE.Material) => new THREE.Mesh(geometry, material);
        // printed: opaque plastic
        this.printed = make(new THREE.MeshStandardMaterial({ color: filament, roughness: 0.55, metalness: 0, side: THREE.DoubleSide }));
        // layer being printed: same plastic, slightly glowing (still hot)
        this.layer = make(new THREE.MeshStandardMaterial({ color: filament, emissive: new THREE.Color(0xff7a2a), emissiveIntensity: 0.35, roughness: 0.5, side: THREE.DoubleSide }));
        // still to print: the theoretical volume, as frosted glass
        this.ghost = make(new THREE.MeshStandardMaterial({ color: filament, transparent: true, opacity: 0.14, roughness: 1, side: THREE.DoubleSide, depthWrite: false }));
        this.ghost.renderOrder = 3;
        this.part.add(this.printed, this.layer, this.ghost);

        // soft shadow under the part
        const [lo0, hi0] = toolpath.bounds;
        const sw = (hi0[0] - lo0[0]) * 1.5 + 10, sd = (hi0[1] - lo0[1]) * 1.5 + 10;
        this.shadow = new THREE.Mesh(
            new THREE.PlaneGeometry(sw, sd),
            new THREE.MeshBasicMaterial({ map: contactShadow(), transparent: true, depthWrite: false })
        );
        this.shadow.rotation.x = -Math.PI / 2;
        this.shadow.position.set((lo0[0] + hi0[0]) / 2, 0.05, -(lo0[1] + hi0[1]) / 2);
        this.part.add(this.shadow);

        // focus the camera on the part
        const [lo, hi] = toolpath.bounds;
        this.controls.target.set((lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2, -(lo[1] + hi[1]) / 2);
        const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 20);
        const t = this.controls.target;
        this.camera.position.set(t.x + size * 1.1, t.y + size * 0.8, t.z + size * 1.6);
        this.controls.update();
        this.setProgress(0, true);
    }

    /** filePosition: bytes already read by the board. showAll: whole part (no job). */
    setProgress(filePosition: number, showAll = false) {
        const tp = this.toolpath;
        if (!tp || !this.walls || !this.printed || !this.layer || !this.ghost) return;
        const starts = this.walls.pathIndexStart;
        const total = starts[starts.length - 1];
        const paths = showAll ? tp.pathOffsets.length : pathsPrinted(tp, filePosition);
        const printedCount = starts[paths];

        // current layer: from the first path of the layer of the last printed path
        let layerStart = 0, layerNumber = 0;
        tp.layers.forEach(([, firstPath], i) => {
            if (firstPath < paths) { layerStart = firstPath; layerNumber = i; }
        });
        // solid top on the last completed layer, so the part reads as a volume
        const capOn = showAll ? tp.layers.length - 1 : layerNumber - 1;
        if (capOn !== this.capLayer) {
            if (this.cap) { this.part.remove(this.cap); this.cap.geometry.dispose(); this.cap = undefined; }
            const geometry = capOn >= 0 ? buildCap(tp, this.walls.closed, capOn) : undefined;
            if (geometry) {
                this.cap = new THREE.Mesh(geometry, this.printed.material as THREE.Material);
                this.part.add(this.cap);
            }
            this.capLayer = capOn;
        }
        const layerIndex = starts[layerStart];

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
