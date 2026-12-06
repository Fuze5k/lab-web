import {
  AmbientLight,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  EdgesGeometry,
  Euler,
  Group,
  HemisphereLight,
  Line,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Raycaster,
  Scene as ThreeScene,
  ShadowMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { Flow, Part, Scene } from "../core/scene";
import { pointAt, positionsAt } from "../core/steps";

const DIM = 0.14;
const AXIS: Record<string, Vector3> = { x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0), z: new Vector3(0, 0, 1) };

export interface ViewerOptions {
  interactive?: boolean;
  autoRotate?: boolean;
  pixelRatio?: number;
  /** Multiplies the framing distance: below 1 zooms in, above 1 leaves more margin. */
  fit?: number;
}

interface PartView {
  part: Part;
  mesh: Mesh;
  mat: MeshStandardMaterial;
  edges: LineSegments;
  edgeMat: LineBasicMaterial;
  baseQuat: Quaternion;
  baseScale: Vector3;
  target: Vector3;
  opacity: number;
  glow: number;
  pick: number;
}

interface FlowView {
  flow: Flow;
  group: Group;
  dots: Mesh[];
  halos: Mesh[];
  line: Line;
}

/** Soft round floor: white in the middle, fading to nothing, so no hard edge is ever cropped by the frame. */
function floorTexture(): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, "rgba(255,255,255,0.95)");
  grad.addColorStop(0.55, "rgba(255,255,255,0.75)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function geometryFor(shape: Part["shape"]): BufferGeometry {
  switch (shape) {
    case "box":
      return new BoxGeometry(1, 1, 1);
    case "sphere":
      return new SphereGeometry(0.5, 32, 20);
    case "cylinder":
      return new CylinderGeometry(0.5, 0.5, 1, 40);
    case "cone":
      return new ConeGeometry(0.5, 1, 40);
  }
}

export class SceneViewer {
  onSelect: (id: string | null) => void = () => {};
  onHover: (id: string | null, x: number, y: number) => void = () => {};

  private readonly renderer: WebGLRenderer;
  private readonly scene3 = new ThreeScene();
  private readonly camera = new PerspectiveCamera(36, 1, 0.05, 30);
  private readonly controls: OrbitControls;
  private readonly root = new ThreeScene();
  private readonly raycaster = new Raycaster();
  private readonly pointer = new Vector2();
  private readonly resizeObserver: ResizeObserver;
  private readonly visibility: IntersectionObserver;
  private visible = true;
  private parts: PartView[] = [];
  private flows: FlowView[] = [];
  private scene: Scene | null = null;
  private step = 0;
  private selected: string | null = null;
  private highlight: Set<string> | null = null;
  private activeFlows = new Set<string>();
  private clockStart = performance.now();
  private last = performance.now();
  private camAnim: { from: Vector3; fromTarget: Vector3; to: Vector3; toTarget: Vector3; t: number } | null = null;
  private down: { x: number; y: number } | null = null;
  private disposed = false;
  private userMoved = false;
  private framedFor = 0;

  private readonly fit: number;

  constructor(private readonly container: HTMLElement, opts: ViewerOptions = {}) {
    this.fit = opts.fit ?? 1;
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(opts.pixelRatio ?? Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.setClearColor(0x000000, 0);
    const canvas = this.renderer.domElement;
    canvas.className = "viewer-canvas";
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "Interactive 3D model");
    container.appendChild(canvas);

    this.scene3.add(this.root);
    this.buildStage();

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.minDistance = 0.9;
    this.controls.maxDistance = 4.2;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.enablePan = false;
    this.controls.enabled = opts.interactive !== false;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    this.controls.autoRotate = !!opts.autoRotate && !reduced;
    this.controls.autoRotateSpeed = 0.9;
    this.controls.addEventListener("start", () => (this.userMoved = true));

    if (opts.interactive !== false) {
      canvas.addEventListener("pointerdown", this.onPointerDown);
      canvas.addEventListener("pointerup", this.onPointerUp);
      canvas.addEventListener("pointermove", this.onPointerMove);
      canvas.addEventListener("pointerleave", () => this.onHover(null, 0, 0));
    } else {
      canvas.style.pointerEvents = "none";
    }

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.visibility = new IntersectionObserver((e) => {
      this.visible = e[e.length - 1]?.isIntersecting ?? true;
    });
    this.visibility.observe(container);
    this.resize();
    this.placeCamera(false);
    this.renderer.setAnimationLoop(() => this.frame());
  }

  private buildStage() {
    this.scene3.add(new HemisphereLight(0xffffff, 0xaab6cc, 1.25));
    this.scene3.add(new AmbientLight(0xffffff, 0.35));
    const key = new DirectionalLight(0xffffff, 2.4);
    key.position.set(1.3, 2.4, 1.7);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -1.3;
    key.shadow.camera.right = 1.3;
    key.shadow.camera.top = 1.3;
    key.shadow.camera.bottom = -1.3;
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 6;
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.01;
    this.scene3.add(key);
    const fill = new DirectionalLight(0xdbe6ff, 0.7);
    fill.position.set(-1.6, 1.0, -1.2);
    this.scene3.add(fill);

    const floor = new Mesh(new PlaneGeometry(2.6, 2.6), new MeshBasicMaterial({ map: floorTexture(), transparent: true, depthWrite: false }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.056;
    floor.renderOrder = -1;
    this.scene3.add(floor);
    const shadowOnly = new Mesh(new PlaneGeometry(2.6, 2.6), new ShadowMaterial({ opacity: 0.14 }));
    shadowOnly.rotation.x = -Math.PI / 2;
    shadowOnly.position.y = -0.055;
    shadowOnly.receiveShadow = true;
    this.scene3.add(shadowOnly);
  }

  load(scene: Scene) {
    this.clearScene();
    this.scene = scene;
    this.step = 0;
    this.selected = null;
    for (const part of scene.parts) this.parts.push(this.buildPart(part));
    for (const flow of scene.flows ?? []) this.flows.push(this.buildFlow(flow));
    this.setStep(0, true);
    this.placeCamera(false);
  }

  private clearScene() {
    for (const pv of this.parts) {
      pv.mesh.geometry.dispose();
      pv.mat.dispose();
      pv.edges.geometry.dispose();
      pv.edgeMat.dispose();
    }
    for (const fv of this.flows) {
      fv.line.geometry.dispose();
      (fv.line.material as LineBasicMaterial).dispose();
      for (const d of [...fv.dots, ...fv.halos]) {
        d.geometry.dispose();
        (d.material as MeshBasicMaterial).dispose();
      }
    }
    this.root.clear();
    this.parts = [];
    this.flows = [];
  }

  private buildPart(part: Part): PartView {
    const geom = geometryFor(part.shape);
    const mat = new MeshStandardMaterial({
      color: new Color(part.color),
      roughness: 0.5,
      metalness: 0.06,
      transparent: true,
      opacity: part.opacity ?? 1,
    });
    const mesh = new Mesh(geom, mat);
    const baseOpacity = part.opacity ?? 1;
    mesh.castShadow = baseOpacity >= 0.9;
    mesh.receiveShadow = baseOpacity >= 0.9;
    const baseScale = new Vector3(...part.size);
    mesh.scale.copy(baseScale);
    const baseQuat = new Quaternion().setFromEuler(
      new Euler(...(part.rot ?? [0, 0, 0]).map((d) => (d * Math.PI) / 180) as [number, number, number], "ZYX"),
    );
    mesh.quaternion.copy(baseQuat);
    mesh.position.set(...part.pos);
    mesh.userData.partId = part.id;
    const edgeMat = new LineBasicMaterial({ color: 0x1b2540, transparent: true, opacity: 0.3 });
    const edges = new LineSegments(new EdgesGeometry(geom, 28), edgeMat);
    mesh.add(edges);
    this.root.add(mesh);
    return {
      part,
      mesh,
      mat,
      edges,
      edgeMat,
      baseQuat,
      baseScale,
      target: new Vector3(...part.pos),
      opacity: baseOpacity,
      glow: 0,
      pick: 0,
    };
  }

  private buildFlow(flow: Flow): FlowView {
    const color = new Color(flow.color);
    const lineGeom = new BufferGeometry().setFromPoints(flow.points.map((p) => new Vector3(...p)));
    const line = new Line(lineGeom, new LineBasicMaterial({ color, transparent: true, opacity: 0.45 }));
    const g = new Group();
    g.add(line);
    const dots: Mesh[] = [];
    const halos: Mesh[] = [];
    const n = flow.dots ?? 5;
    for (let i = 0; i < n; i++) {
      const dot = new Mesh(new SphereGeometry(0.014, 14, 10), new MeshBasicMaterial({ color }));
      const halo = new Mesh(new SphereGeometry(0.03, 14, 10), new MeshBasicMaterial({ color, transparent: true, opacity: 0.25, depthWrite: false }));
      dot.renderOrder = 5;
      halo.renderOrder = 4;
      g.add(dot, halo);
      dots.push(dot);
      halos.push(halo);
    }
    g.visible = false;
    this.root.add(g);
    return { flow, group: g, dots, halos, line };
  }

  setStep(index: number, instant = false) {
    if (!this.scene) return;
    this.step = Math.max(0, Math.min(this.scene.steps.length - 1, index));
    const s = this.scene.steps[this.step];
    this.highlight = s.highlight && s.highlight.length ? new Set(s.highlight) : null;
    this.activeFlows = new Set(s.flows ?? []);
    const pos = positionsAt(this.scene, this.step);
    for (const pv of this.parts) {
      const p = pos.get(pv.part.id) ?? pv.part.pos;
      pv.target.set(p[0], p[1], p[2]);
      if (instant) pv.mesh.position.copy(pv.target);
    }
    for (const fv of this.flows) fv.group.visible = this.activeFlows.has(fv.flow.id);
    if (instant) this.settle();
  }

  /** Jump visual state (opacity, glow) to its target without easing; used for thumbnails and screenshots. */
  private settle() {
    for (const pv of this.parts) {
      pv.opacity = this.targetOpacity(pv);
      pv.glow = this.targetGlow(pv);
      pv.pick = pv.part.id === this.selected ? 1 : 0;
    }
  }

  select(id: string | null) {
    this.selected = id;
    this.onSelect(id);
  }

  setSelected(id: string | null) {
    this.selected = id;
  }

  private targetOpacity(pv: PartView): number {
    const base = pv.part.opacity ?? 1;
    if (this.selected === pv.part.id) return base;
    if (this.highlight && !this.highlight.has(pv.part.id)) return Math.min(base, DIM);
    return base;
  }

  private targetGlow(pv: PartView): number {
    if (this.selected === pv.part.id) return 0.5;
    if (this.highlight && this.highlight.has(pv.part.id)) return 0.28;
    return 0;
  }

  resetView() {
    this.userMoved = false;
    this.placeCamera(true);
  }

  private fitDistance(): number {
    const aspect = this.camera.aspect || 1;
    const t = Math.tan((this.camera.fov * Math.PI) / 360);
    const dv = 0.62 / t;
    const dh = 0.76 / (t * aspect);
    return Math.max(dv, dh, 1.5) * this.fit;
  }

  private placeCamera(animated: boolean) {
    this.framedFor = this.camera.aspect;
    const target = new Vector3(0, 0.43, 0);
    const d = this.fitDistance();
    const az = (35 * Math.PI) / 180;
    const el = (22 * Math.PI) / 180;
    const to = new Vector3(Math.sin(az) * Math.cos(el) * d, target.y + Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d);
    if (animated) {
      this.camAnim = { from: this.camera.position.clone(), fromTarget: this.controls.target.clone(), to, toTarget: target, t: 0 };
    } else {
      this.camera.position.copy(to);
      this.controls.target.copy(target);
      this.controls.update();
    }
  }

  private resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // The container may be laid out after the viewer is created, or resized (rotation, window): until the
    // visitor takes the camera, keep the model framed for the real aspect ratio.
    if (!this.userMoved && !this.camAnim && Math.abs(this.camera.aspect - this.framedFor) > 0.01) this.placeCamera(false);
  }

  private pickAt(clientX: number, clientY: number): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(
      this.parts.map((p) => p.mesh),
      false,
    );
    // Faint casings must not swallow clicks meant for the parts inside them.
    const solid = hits.find((h) => (this.parts.find((p) => p.mesh === h.object)?.part.opacity ?? 1) >= 0.5);
    const hit = solid ?? hits[0];
    return hit ? (hit.object.userData.partId as string) : null;
  }

  private onPointerDown = (e: PointerEvent) => {
    this.down = { x: e.clientX, y: e.clientY };
  };

  private onPointerUp = (e: PointerEvent) => {
    const d = this.down;
    this.down = null;
    if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) return;
    const id = this.pickAt(e.clientX, e.clientY);
    this.select(id === this.selected ? null : id);
  };

  private onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === "touch" || e.buttons) {
      this.onHover(null, 0, 0);
      return;
    }
    const id = this.pickAt(e.clientX, e.clientY);
    this.renderer.domElement.style.cursor = id ? "pointer" : "grab";
    const rect = this.container.getBoundingClientRect();
    this.onHover(id, e.clientX - rect.left, e.clientY - rect.top);
  };

  private frame() {
    if (this.disposed || !this.visible) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.update((now - this.clockStart) / 1000, dt);
    this.controls.update();
    this.renderer.render(this.scene3, this.camera);
  }

  private update(t: number, dt: number) {
    const k = 1 - Math.exp(-dt * 9);
    const glowPulse = 0.85 + 0.15 * Math.sin(t * 3.2);
    if (this.camAnim) {
      const a = this.camAnim;
      a.t = Math.min(1, a.t + dt / 0.7);
      const e = 1 - Math.pow(1 - a.t, 3);
      this.camera.position.lerpVectors(a.from, a.to, e);
      this.controls.target.lerpVectors(a.fromTarget, a.toTarget, e);
      if (a.t >= 1) this.camAnim = null;
    }
    for (const pv of this.parts) {
      const { part, mesh } = pv;
      pv.opacity += (this.targetOpacity(pv) - pv.opacity) * k;
      pv.glow += (this.targetGlow(pv) - pv.glow) * k;
      mesh.position.lerp(pv.target, k);
      pv.mat.opacity = pv.opacity;
      pv.mat.depthWrite = pv.opacity > 0.97;
      mesh.castShadow = pv.opacity > 0.7 && (part.opacity ?? 1) >= 0.9;
      pv.mat.emissive.copy(pv.mat.color).multiplyScalar(pv.glow * glowPulse);
      pv.edgeMat.opacity = 0.32 * Math.min(1, pv.opacity + (this.selected === part.id ? 1 : 0));
      pv.edgeMat.color.setHex(this.selected === part.id ? 0x2a54ff : 0x1b2540);

      const a = part.anim;
      mesh.quaternion.copy(pv.baseQuat);
      mesh.scale.copy(pv.baseScale);
      if (a) {
        const phase = 2 * Math.PI * a.speed * t;
        if (a.type === "spin") {
          const q = new Quaternion().setFromAxisAngle(AXIS[a.axis ?? "y"], phase);
          mesh.quaternion.multiply(q);
        } else if (a.type === "pulse") {
          mesh.scale.multiplyScalar(1 + 0.1 * Math.sin(phase));
        } else {
          mesh.position.y += 0.02 * Math.sin(phase);
        }
      }
    }
    for (const fv of this.flows) {
      if (!fv.group.visible) continue;
      const n = fv.dots.length;
      for (let i = 0; i < n; i++) {
        const p = pointAt(fv.flow.points, t * fv.flow.speed + i / n);
        fv.dots[i].position.set(p[0], p[1], p[2]);
        fv.halos[i].position.set(p[0], p[1], p[2]);
      }
    }
  }

  renderNow() {
    this.resize();
    this.update((performance.now() - this.clockStart) / 1000, 0);
    this.renderer.render(this.scene3, this.camera);
  }

  snapshot(): string {
    this.renderNow();
    return this.renderer.domElement.toDataURL("image/png");
  }

  /** Client-pixel position of a part's centre (used by the automated browser check to click real parts). */
  screenOf(id: string): { x: number; y: number } | null {
    const pv = this.parts.find((p) => p.part.id === id);
    if (!pv) return null;
    const v = pv.mesh.position.clone().project(this.camera);
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  debug() {
    return {
      camera: this.camera.position.toArray().map((n) => Math.round(n * 1000) / 1000),
      scene: this.scene?.id ?? null,
      step: this.step,
      selected: this.selected,
      parts: this.parts.length,
      activeFlows: [...this.activeFlows],
      highlighted: this.highlight ? [...this.highlight] : [],
      opacities: Object.fromEntries(this.parts.map((p) => [p.part.id, Math.round(p.opacity * 100) / 100])),
      positions: Object.fromEntries(this.parts.map((p) => [p.part.id, p.mesh.position.toArray().map((n) => Math.round(n * 1000) / 1000)])),
      canvas: [this.renderer.domElement.width, this.renderer.domElement.height],
    };
  }

  dispose() {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.visibility.disconnect();
    this.clearScene();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
