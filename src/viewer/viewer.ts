import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CurvePath,
  CylinderGeometry,
  DirectionalLight,
  EdgesGeometry,
  Euler,
  Group,
  LineBasicMaterial,
  LineCurve3,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Quaternion,
  Raycaster,
  Scene as ThreeScene,
  ShadowMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Texture,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Flow, Part, Scene } from "../core/scene";
import { pointAt, positionsAt } from "../core/steps";
import { models } from "../models";
import type { Arrival, Rig, SceneModel, Timeline } from "../models/types";
import { centreOf, type Direction, type Fit, fitView, type Insets, NO_INSETS, outline, sphereDirections, towards, type XYZ } from "./framing";

/** Opacity of a part that is not in this step but surrounds one that is. */
const GHOST = 0.16;
const DEFAULT_VIEW: Direction = { az: 33, el: 20 };
const FOV = 28;
const AXIS: Record<string, Vector3> = { x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0), z: new Vector3(0, 0, 1) };
const FADE_TO = new Color(0xc3cde2);
const UP = new Vector3(0, 1, 0);
const ZOOM_IN = 0.35;
const ZOOM_OUT = 1.5;

export interface ViewerOptions {
  interactive?: boolean;
  autoRotate?: boolean;
  pixelRatio?: number;
  /** Free pixels to keep around the model. Default: 4.5 % of the stage's shorter side, 14 to 44. */
  margin?: number;
}

interface PartView {
  part: Part;
  mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  edges: LineSegments<BufferGeometry, LineBasicMaterial>;
  fadeUniform: { value: number };
  baseQuat: Quaternion;
  baseScale: Vector3;
  /** The part's own spin axis. */
  axis: Vector3;
  color: Color;
  target: Vector3;
  opacity: number;
  fade: number;
  maxFade: number;
  glow: number;
  driven: boolean;
  /** Faded parts that wrap a highlighted one turn to glass instead of hiding it. */
  wraps: Set<string>;
}

interface FlowView {
  flow: Flow;
  group: Group;
  arrows: Mesh[];
}

/** Soft round floor: solid in the middle, fading to nothing, so it has no edge that a window could cut. */
function floorTexture(): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, "rgba(255,255,255,0.9)");
  grad.addColorStop(0.45, "rgba(255,255,255,0.6)");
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
      return new SphereGeometry(0.5, 40, 24);
    case "cylinder":
      return new CylinderGeometry(0.5, 0.5, 1, 48);
    case "cone":
      return new ConeGeometry(0.5, 1, 48);
  }
}

/** Standard material that can be washed towards a pale blue-grey: how a part steps back without turning into a ghost. */
function partMaterial(color: Color, vertexColors: boolean, metalness: number, roughness: number, fade: { value: number }): MeshStandardMaterial {
  const mat = new MeshStandardMaterial({ color: vertexColors ? 0xffffff : color, vertexColors, roughness, metalness, transparent: true });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFade = fade;
    shader.uniforms.uFadeTo = { value: FADE_TO };
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uFade;\nuniform vec3 uFadeTo;")
      .replace(
        "#include <color_fragment>",
        "#include <color_fragment>\nfloat fadeLum = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );\ndiffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( fadeLum ), uFadeTo, 0.8 ), uFade );",
      );
  };
  mat.customProgramCacheKey = () => "part-fade";
  return mat;
}

const DIRECTIONS = sphereDirections(60);
const FINE_DIRECTIONS = sphereDirections(220);
const NO_FIT: Fit = { distance: 3, shiftX: 0, shiftY: 0 };

export class SceneViewer {
  onSelect: (id: string | null) => void = () => {};
  onHover: (id: string | null, x: number, y: number) => void = () => {};
  /** Called after every drawn frame. */
  onFrame: () => void = () => {};

  private readonly renderer: WebGLRenderer;
  private readonly scene3 = new ThreeScene();
  private readonly camera = new PerspectiveCamera(FOV, 1, 0.05, 30);
  private readonly controls: OrbitControls;
  private readonly root = new ThreeScene();
  private readonly extras = new Group();
  private readonly raycaster = new Raycaster();
  private readonly pointer = new Vector2();
  private readonly resizeObserver: ResizeObserver;
  private readonly visibility: IntersectionObserver;
  private readonly environment: Texture;
  private readonly floor = new Group();
  private readonly key = new DirectionalLight(0xfffaf2, 2.1);
  private readonly calm: boolean;
  private visible = true;
  private parts: PartView[] = [];
  private flows: FlowView[] = [];
  private scene: Scene | null = null;
  private model: SceneModel = {};
  private rig: Rig | null = null;
  private step = 0;
  private selected: string | null = null;
  private highlight: Set<string> | null = null;
  private activeFlows = new Set<string>();
  private time = 0;
  private last = performance.now();
  private down: { x: number; y: number } | null = null;
  private disposed = false;

  // Framing: the outline of the model through all its steps, the point the camera looks at, and how far to stand.
  private points: Float32Array = new Float32Array([0, 0, 0, 0, 1, 0]);
  private spun: Float32Array | null = null;
  private home: Direction = DEFAULT_VIEW;
  private homeFit: Fit = NO_FIT;
  private zoom = 1;
  private radius = 3;
  private size = { w: 1, h: 1 };
  private insets: Insets = NO_INSETS;
  private camAnim: { from: Direction; fromZoom: number; t: number } | null = null;

  constructor(
    private readonly container: HTMLElement,
    private readonly opts: ViewerOptions = {},
  ) {
    this.calm = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(opts.pixelRatio ?? Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.setClearColor(0x000000, 0);
    const canvas = this.renderer.domElement;
    canvas.className = "viewer-canvas";
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "Interactive 3D model");
    container.appendChild(canvas);

    // Light from a small drawn room, baked once: gives metal and rounded shapes something to reflect.
    const room = new RoomEnvironment();
    const pmrem = new PMREMGenerator(this.renderer);
    this.environment = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    room.dispose();
    this.scene3.environment = this.environment;
    this.scene3.environmentIntensity = 0.62;

    this.root.add(this.extras);
    this.scene3.add(this.root);
    this.buildStage();

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09;
    this.controls.minDistance = 0.01;
    this.controls.maxDistance = 200;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.enablePan = false;
    this.controls.enabled = opts.interactive !== false;
    this.controls.autoRotate = !!opts.autoRotate && !this.calm;
    this.controls.autoRotateSpeed = 0.9;
    this.controls.addEventListener("start", () => (this.camAnim = null));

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
    this.look(this.home, 1);
    this.renderer.setAnimationLoop(() => this.frame());
  }

  private buildStage() {
    const key = this.key;
    key.position.set(1.0, 2.5, 1.9);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -1.1;
    key.shadow.camera.right = 1.1;
    key.shadow.camera.top = 1.1;
    key.shadow.camera.bottom = -1.1;
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 6;
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.012;
    key.shadow.radius = 5;
    this.scene3.add(key, key.target);
    const rim = new DirectionalLight(0xcfe0ff, 0.9);
    rim.position.set(-1.8, 1.4, -1.6);
    this.scene3.add(rim);

    const disc = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: floorTexture(), transparent: true, depthWrite: false, toneMapped: false }));
    disc.rotation.x = -Math.PI / 2;
    disc.renderOrder = -2;
    const shadowOnly = new Mesh(new PlaneGeometry(1, 1), new ShadowMaterial({ opacity: 0.2, color: 0x1c2b55 }));
    shadowOnly.rotation.x = -Math.PI / 2;
    shadowOnly.position.y = 0.0005;
    shadowOnly.receiveShadow = true;
    shadowOnly.renderOrder = -1;
    this.floor.add(disc, shadowOnly);
    this.floor.scale.set(3, 1, 3);
    this.scene3.add(this.floor);
  }

  load(scene: Scene) {
    this.clearScene();
    this.scene = scene;
    // Real shapes belong to the bundled scenes; a generated scene that happens to share an id has its own parts.
    const model = models[scene.id];
    this.model = model && Object.keys(model.shapes ?? {}).every((id) => scene.parts.some((p) => p.id === id)) ? model : {};
    this.step = 0;
    this.selected = null;
    for (const part of scene.parts) this.parts.push(this.buildPart(part));
    for (const flow of scene.flows ?? []) this.flows.push(this.buildFlow(flow));
    if (this.model.rig) {
      this.rig = this.model.rig(new Map(this.parts.map((p) => [p.part.id, p.mesh])), this.extras);
      for (const pv of this.parts) pv.driven = this.rig.driven.has(pv.part.id);
      if (this.calm) this.rig.timeline?.setPlaying(false);
    }
    this.findWraps();
    this.traceOutline();
    this.setStep(0, "jump");
    this.home = this.model.view ?? DEFAULT_VIEW;
    this.camAnim = null;
    this.homeFit = NO_FIT;
    this.look(this.home, 1);
  }

  get timeline(): Timeline | null {
    return this.rig?.timeline ?? null;
  }

  /** The part of the stage covered by buttons and bars, in pixels; the model is centred in what is left. */
  setInsets(insets: Insets) {
    const a = this.insets;
    if (a.top === insets.top && a.right === insets.right && a.bottom === insets.bottom && a.left === insets.left) return;
    this.insets = insets;
    this.refit();
  }

  private clearScene() {
    this.rig?.dispose();
    this.rig = null;
    for (const pv of this.parts) {
      pv.mesh.geometry.dispose();
      pv.mesh.material.dispose();
      pv.edges.geometry.dispose();
      pv.edges.material.dispose();
      this.root.remove(pv.mesh);
    }
    for (const fv of this.flows) {
      fv.group.traverse((o) => {
        if (o instanceof Mesh) {
          o.geometry.dispose();
          (o.material as MeshBasicMaterial).dispose();
        }
      });
      this.root.remove(fv.group);
    }
    this.extras.clear();
    this.parts = [];
    this.flows = [];
  }

  private buildPart(part: Part): PartView {
    const shape = this.model.shapes?.[part.id];
    const geom = shape ? shape() : geometryFor(part.shape);
    const finish = this.model.finish?.[part.id];
    const color = new Color(part.color);
    const fadeUniform = { value: 0 };
    const mat = partMaterial(color, geom.hasAttribute("color"), finish?.metalness ?? 0.05, finish?.roughness ?? 0.48, fadeUniform);
    const mesh = new Mesh(geom, mat);
    const baseOpacity = part.opacity ?? 1;
    mat.opacity = baseOpacity;
    mesh.receiveShadow = baseOpacity >= 0.9;
    const baseScale = shape ? new Vector3(1, 1, 1) : new Vector3(...part.size);
    mesh.scale.copy(baseScale);
    const rotation = new Quaternion().setFromEuler(
      new Euler(...((part.rot ?? [0, 0, 0]).map((d) => (d * Math.PI) / 180) as [number, number, number]), "ZYX"),
    );
    // A drawn shape is already turned the right way; the scene file's rotation still says which way its own axes point.
    const baseQuat = shape ? new Quaternion() : rotation;
    const axis = AXIS[part.anim?.axis ?? "y"].clone();
    if (shape) axis.applyQuaternion(rotation);
    mesh.quaternion.copy(baseQuat);
    mesh.position.set(...part.pos);
    mesh.userData.partId = part.id;
    const edges = new LineSegments(new EdgesGeometry(geom, 32), new LineBasicMaterial({ color: 0x16203c, transparent: true, opacity: 0.3, toneMapped: false }));
    edges.renderOrder = 2;
    mesh.add(edges);
    this.root.add(mesh);
    return {
      part,
      mesh,
      edges,
      fadeUniform,
      baseQuat,
      baseScale,
      axis,
      color,
      target: new Vector3(...part.pos),
      opacity: baseOpacity,
      fade: 0,
      maxFade: finish?.fade ?? 1,
      glow: 0,
      driven: false,
      wraps: new Set(),
    };
  }

  /** A path is a thin tube with arrowheads travelling along it: the direction can be read even from a still picture. */
  private buildFlow(flow: Flow): FlowView {
    const color = new Color(flow.color);
    const pts = flow.points.map((p) => new Vector3(...p));
    const path = new CurvePath<Vector3>();
    for (let i = 1; i < pts.length; i++) if (pts[i].distanceTo(pts[i - 1]) > 1e-6) path.add(new LineCurve3(pts[i - 1], pts[i]));
    const g = new Group();
    if (path.curves.length) {
      const line = new Mesh(new TubeGeometry(path, Math.min(160, 16 * path.curves.length), 0.0035, 6), new MeshBasicMaterial({ color, transparent: true, opacity: 0.5, toneMapped: false }));
      line.renderOrder = 3;
      g.add(line);
    }
    const arrows: Mesh[] = [];
    const n = flow.dots ?? 5;
    for (let i = 0; i < n; i++) {
      const arrow = new Mesh(new ConeGeometry(0.0165, 0.045, 18), new MeshBasicMaterial({ color, transparent: true, toneMapped: false }));
      arrow.renderOrder = 4;
      g.add(arrow);
      arrows.push(arrow);
    }
    g.visible = false;
    this.root.add(g);
    return { flow, group: g, arrows };
  }

  /** Which parts wrap which others: a faded casing must not hide the highlighted part inside it. */
  private findWraps() {
    const box = (pv: PartView) => {
      pv.mesh.updateWorldMatrix(true, false);
      pv.mesh.geometry.computeBoundingBox();
      return pv.mesh.geometry.boundingBox!.clone().applyMatrix4(pv.mesh.matrixWorld);
    };
    const boxes = this.parts.map(box);
    this.parts.forEach((outer, i) => {
      // Drawn models are already cut open where it matters.
      if (this.model.shapes?.[outer.part.id]) return;
      this.parts.forEach((inner, j) => {
        if (i !== j && boxes[i].containsPoint(boxes[j].getCenter(new Vector3())) && boxes[i].getSize(new Vector3()).length() > boxes[j].getSize(new Vector3()).length())
          outer.wraps.add(inner.part.id);
      });
    });
  }

  /** Collect the outermost points of every part and path in every step, and of everything a rig sweeps through. */
  private traceOutline() {
    const all: number[] = [];
    const v = new Vector3();
    const m = new Matrix4();
    const local = new Map<PartView, Float32Array>();
    for (const pv of this.parts) local.set(pv, outline(pv.mesh.geometry.getAttribute("position").array as Float32Array, DIRECTIONS));
    const add = (pv: PartView, matrix: Matrix4) => {
      const pts = local.get(pv)!;
      for (let i = 0; i < pts.length; i += 3) {
        v.set(pts[i], pts[i + 1], pts[i + 2]).applyMatrix4(matrix);
        all.push(v.x, v.y, v.z);
      }
    };
    const q = new Quaternion();
    for (let s = 0; s < this.scene!.steps.length; s++) {
      const at = positionsAt(this.scene!, s);
      for (const pv of this.parts) {
        if (pv.driven) continue;
        const pos = v.set(...(at.get(pv.part.id) ?? pv.part.pos)).clone();
        const a = pv.part.anim;
        const spins = a?.type === "spin" ? 8 : 1;
        const swell = a?.type === "pulse" ? 1.1 : 1;
        for (let k = 0; k < spins; k++) {
          q.copy(pv.baseQuat);
          if (spins > 1) q.multiply(new Quaternion().setFromAxisAngle(pv.axis, (k / spins) * Math.PI * 2));
          for (const bob of a?.type === "bob" ? [-0.02, 0.02] : [0]) add(pv, m.compose(new Vector3(pos.x, pos.y + bob, pos.z), q, pv.baseScale.clone().multiplyScalar(swell)));
        }
      }
    }
    const used = new Set(this.scene!.steps.flatMap((s) => s.flows ?? []));
    for (const fv of this.flows) {
      if (!used.has(fv.flow.id)) continue;
      const r = 0.024;
      for (const [x, y, z] of fv.flow.points) all.push(x - r, y, z, x + r, y, z, x, y - r, z, x, y + r, z, x, y, z - r, x, y, z + r);
    }
    if (this.rig) {
      for (let i = 0; i < this.rig.poses; i++) {
        this.rig.pose(i);
        for (const pv of this.parts) {
          if (!pv.driven) continue;
          pv.mesh.updateMatrix();
          add(pv, pv.mesh.matrix);
        }
      }
    }
    this.points = outline(all, FINE_DIRECTIONS);
    const c = centreOf(this.points);
    this.controls.target.set(...c);

    // A model that turns by itself keeps one distance: frame the shape it sweeps out in a full turn.
    this.spun = null;
    if (this.opts.autoRotate) {
      const ring: number[] = [];
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2;
        for (let i = 0; i < this.points.length; i += 3) {
          const x = this.points[i] - c[0];
          const z = this.points[i + 2] - c[2];
          ring.push(c[0] + x * Math.cos(a) + z * Math.sin(a), this.points[i + 1], c[2] - x * Math.sin(a) + z * Math.cos(a));
        }
      }
      this.spun = outline(ring, FINE_DIRECTIONS);
    }

    // The model stands on the floor, whatever height its author gave it; light and shadow follow it.
    let lowest = Infinity;
    let reach = 0;
    for (let i = 0; i < this.points.length; i += 3) {
      lowest = Math.min(lowest, this.points[i + 1]);
      reach = Math.max(reach, Math.hypot(this.points[i] - c[0], this.points[i + 2] - c[2]));
    }
    this.floor.position.set(c[0], lowest - 0.002, c[2]);
    this.floor.scale.set(Math.max(1.6, reach * 4.2), 1, Math.max(1.6, reach * 4.2));
    this.key.target.position.set(...c);
    this.key.position.set(c[0] + 0.75, c[1] + 2.7, c[2] + 1.6);
  }

  setStep(index: number, arrival: Arrival = "glide") {
    if (!this.scene) return;
    this.step = Math.max(0, Math.min(this.scene.steps.length - 1, index));
    const s = this.scene.steps[this.step];
    this.highlight = s.highlight && s.highlight.length ? new Set(s.highlight) : null;
    this.activeFlows = new Set(s.flows ?? []);
    const pos = positionsAt(this.scene, this.step);
    for (const pv of this.parts) {
      const p = pos.get(pv.part.id) ?? pv.part.pos;
      pv.target.set(p[0], p[1], p[2]);
      if (arrival !== "glide" && !pv.driven) pv.mesh.position.copy(pv.target);
    }
    for (const fv of this.flows) fv.group.visible = this.activeFlows.has(fv.flow.id);
    this.rig?.setStep(this.step, this.calm ? "still" : arrival);
    if (arrival !== "glide") this.settle();
  }

  /** Jump visual state (opacity, colour, glow) to its target without easing; used for thumbnails and on load. */
  private settle() {
    for (const pv of this.parts) {
      const t = this.targetLook(pv);
      pv.opacity = t.opacity;
      pv.fade = t.fade;
      pv.glow = t.glow;
    }
  }

  select(id: string | null) {
    this.selected = id;
    this.onSelect(id);
  }

  setSelected(id: string | null) {
    this.selected = id;
  }

  private targetLook(pv: PartView): { opacity: number; fade: number; glow: number } {
    const base = pv.part.opacity ?? 1;
    const id = pv.part.id;
    if (this.selected === id) return { opacity: Math.max(base, 0.75), fade: 0, glow: 0.3 };
    if (!this.highlight) return { opacity: base, fade: 0, glow: 0 };
    if (this.highlight.has(id)) return { opacity: base, fade: 0, glow: 0.1 };
    const hides = base > GHOST && [...this.highlight].some((h) => pv.wraps.has(h));
    return { opacity: hides ? GHOST : base < 1 ? base * 0.7 : 1, fade: 1, glow: 0 };
  }

  // ---------- camera ----------

  resetView() {
    this.camAnim = { from: this.direction(), fromZoom: this.zoom, t: this.calm ? 1 : 0 };
  }

  private direction(): Direction {
    const o = this.camera.position.clone().sub(this.controls.target);
    return { az: (Math.atan2(o.x, o.z) * 180) / Math.PI, el: (Math.asin(Math.max(-1, Math.min(1, o.y / (o.length() || 1)))) * 180) / Math.PI };
  }

  private viewport() {
    const { w, h } = this.size;
    return { width: w, height: h, insets: this.insets, margin: this.opts.margin ?? Math.max(14, Math.min(44, Math.min(w, h) * 0.045)) };
  }

  private get targetXYZ(): XYZ {
    return this.controls.target.toArray() as XYZ;
  }

  private refit() {
    this.homeFit = fitView(this.points, this.targetXYZ, this.home, FOV, this.viewport());
    this.look(this.direction(), this.zoom);
  }

  /** Put the camera in a direction, as close as the whole model allows (times the visitor's zoom). */
  private look(dir: Direction, zoom: number) {
    const vp = this.viewport();
    const target = this.targetXYZ;
    if (this.spun) this.homeFit = fitView(this.spun, target, { az: 0, el: dir.el }, FOV, vp);
    else if (this.homeFit === NO_FIT) this.homeFit = fitView(this.points, target, this.home, FOV, vp);
    const fit = this.spun ? this.homeFit : fitView(this.points, target, dir, FOV, vp);
    // Stay at the starting distance while the visitor turns the model; step back only where it would be cut off.
    const distance = Math.max(fit.distance, this.homeFit.distance) * zoom;
    this.zoom = zoom;
    this.radius = distance;
    this.camera.position.set(...towards(dir)).multiplyScalar(distance).add(this.controls.target);
    this.camera.lookAt(this.controls.target);
    this.camera.near = Math.max(0.01, distance - 2);
    this.camera.far = distance + 4;
    const midX = (vp.insets.left - vp.insets.right) / 2;
    const midY = (vp.insets.bottom - vp.insets.top) / 2;
    const shiftX = midX + (fit.shiftX - midX) / zoom;
    const shiftY = midY + (fit.shiftY - midY) / zoom;
    this.camera.setViewOffset(this.size.w, this.size.h, -shiftX, shiftY, this.size.w, this.size.h);
  }

  private updateCamera(dt: number) {
    if (this.camAnim) {
      const a = this.camAnim;
      a.t = Math.min(1, a.t + dt / 0.7);
      const e = 1 - Math.pow(1 - a.t, 3);
      const turn = ((((this.home.az - a.from.az) % 360) + 540) % 360) - 180;
      this.look({ az: a.from.az + turn * e, el: a.from.el + (this.home.el - a.from.el) * e }, a.fromZoom + (1 - a.fromZoom) * e);
      if (a.t >= 1) this.camAnim = null;
      return;
    }
    // The controls turn and dolly the camera freely; read back what the visitor asked for and re-frame.
    this.controls.update();
    const r = this.camera.position.distanceTo(this.controls.target);
    this.look(this.direction(), Math.max(ZOOM_IN, Math.min(ZOOM_OUT, (this.zoom * r) / this.radius)));
  }

  private resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    if (w === this.size.w && h === this.size.h) return;
    this.size = { w, h };
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.camera.aspect = w / h;
    this.refit();
  }

  private pickAt(clientX: number, clientY: number): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    this.camera.updateMatrixWorld();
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
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (!this.visible) return;
    this.updateCamera(dt);
    this.update(dt);
    this.renderer.render(this.scene3, this.camera);
    this.onFrame();
  }

  private update(dt: number) {
    if (!this.calm) this.time += dt;
    const t = this.time;
    const k = 1 - Math.exp(-dt * 9);
    this.rig?.update(dt);
    for (const pv of this.parts) {
      const { part, mesh, edges } = pv;
      const mat = mesh.material;
      const want = this.targetLook(pv);
      pv.opacity += (want.opacity - pv.opacity) * k;
      pv.fade += (want.fade - pv.fade) * k;
      pv.glow += (want.glow - pv.glow) * k;
      const solid = pv.opacity > 0.97;
      // A rig may tint, thin out or light up a part it drives (the gas in the cylinder).
      const { alpha = 1, glow = 0, tint = pv.color } = mesh.userData as { alpha?: number; glow?: number; tint?: Color };
      mat.opacity = pv.opacity * alpha;
      mat.depthWrite = solid;
      // Solid parts first, glass after them.
      mesh.renderOrder = solid ? 0 : 1;
      mesh.castShadow = pv.opacity > 0.7;
      pv.fadeUniform.value = pv.fade * pv.maxFade;
      mat.emissive.copy(tint).multiplyScalar(pv.glow + glow);
      const chosen = this.selected === part.id;
      edges.material.opacity = chosen ? 0.9 : (0.34 - 0.16 * pv.fade) * (0.4 + 0.6 * pv.opacity);
      edges.material.color.setHex(chosen ? 0x2a54ff : 0x16203c);
      if (pv.driven) continue;

      mesh.position.lerp(pv.target, k);
      const a = part.anim;
      mesh.quaternion.copy(pv.baseQuat);
      mesh.scale.copy(pv.baseScale);
      if (a) {
        const phase = 2 * Math.PI * a.speed * t;
        if (a.type === "spin") mesh.quaternion.multiply(this.spare.setFromAxisAngle(pv.axis, phase));
        else if (a.type === "pulse") mesh.scale.multiplyScalar(1 + 0.1 * Math.sin(phase));
        else mesh.position.y = pv.target.y + 0.02 * Math.sin(phase);
      }
    }
    for (const fv of this.flows) {
      if (!fv.group.visible) continue;
      const n = fv.arrows.length;
      for (let i = 0; i < n; i++) {
        const at = (t * fv.flow.speed + (i + 0.5) / n) % 1;
        const p = pointAt(fv.flow.points, at);
        const q = pointAt(fv.flow.points, Math.min(at + 0.004, 0.99999));
        const arrow = fv.arrows[i];
        arrow.position.set(p[0], p[1], p[2]);
        this.along.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
        if (this.along.lengthSq() > 1e-12) arrow.quaternion.setFromUnitVectors(UP, this.along.normalize());
        // Grow in at the start and shrink away at the end instead of popping.
        arrow.scale.setScalar(Math.max(0.001, Math.min(1, at * 14, (1 - at) * 14)));
      }
    }
  }

  private readonly spare = new Quaternion();
  private readonly along = new Vector3();

  /** One picture of a step on a transparent background. */
  snapshot(step: number): string {
    this.setStep(step, "still");
    this.resize();
    this.updateCamera(0);
    this.update(0);
    this.renderer.render(this.scene3, this.camera);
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

  /** Free pixels between everything drawn right now (every vertex, not the outline) and the sides of the stage. */
  measure(): { left: number; right: number; top: number; bottom: number } {
    this.scene3.updateMatrixWorld(true);
    this.camera.updateMatrixWorld();
    const v = new Vector3();
    const s = { left: Infinity, right: Infinity, top: Infinity, bottom: Infinity };
    const add = (mesh: Mesh) => {
      const p = mesh.geometry.getAttribute("position");
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld).project(this.camera);
        s.left = Math.min(s.left, ((v.x + 1) / 2) * this.size.w);
        s.right = Math.min(s.right, ((1 - v.x) / 2) * this.size.w);
        s.top = Math.min(s.top, ((1 - v.y) / 2) * this.size.h);
        s.bottom = Math.min(s.bottom, ((v.y + 1) / 2) * this.size.h);
      }
    };
    for (const pv of this.parts) add(pv.mesh);
    for (const fv of this.flows) if (fv.group.visible) for (const c of fv.group.children) add(c as Mesh);
    return { left: Math.round(s.left), right: Math.round(s.right), top: Math.round(s.top), bottom: Math.round(s.bottom) };
  }

  debug() {
    const round = (n: number) => Math.round(n * 1000) / 1000;
    return {
      camera: this.camera.position.toArray().map(round),
      zoom: round(this.zoom),
      scene: this.scene?.id ?? null,
      step: this.step,
      selected: this.selected,
      parts: this.parts.length,
      activeFlows: [...this.activeFlows],
      highlighted: this.highlight ? [...this.highlight] : [],
      opacities: Object.fromEntries(this.parts.map((p) => [p.part.id, Math.round(p.opacity * 100) / 100])),
      faded: this.parts.filter((p) => p.fade > 0.9).map((p) => p.part.id),
      positions: Object.fromEntries(this.parts.map((p) => [p.part.id, p.mesh.position.toArray().map(round)])),
      canvas: [this.renderer.domElement.width, this.renderer.domElement.height],
      insets: this.insets,
      free: this.measure(),
      machine: this.rig?.timeline ? { at: round(this.rig.timeline.position()), playing: this.rig.timeline.playing(), status: this.rig.timeline.status() } : null,
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
    };
  }

  dispose() {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.visibility.disconnect();
    this.clearScene();
    this.environment.dispose();
    this.controls.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
