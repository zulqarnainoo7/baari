import {
  AmbientLight,
  CanvasTexture,
  CircleGeometry,
  Color,
  DirectionalLight,
  Group,
  LatheGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  Vector2,
  WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const RADIUS = 1;
const GAP = 2.45;
const HOP_MS = 620;
/** Each token starts a little after the one in front, the way people in a line move up. */
const DELAY_MS = 70;
const TILT = 0.32;

const COLORS = { waiting: '#f3b223', now: '#d8432c', mine: '#fbf7ea' };
const INK = '#10261f';

export interface TokenScene {
  show(numbers: number[]): void;
  destroy(): void;
}

interface Token {
  group: Group;
  enamel: MeshPhysicalMaterial;
  from: number;
  to: number;
  startsAt: number;
}

/** A coin shape: flat faces with a raised, rounded rim. */
function discShape(): LatheGeometry {
  const half = 0.13;
  const outline = [
    [0, half],
    [0.86, half],
    [0.89, half + 0.045],
    [0.96, half + 0.045],
    [RADIUS, half],
    [RADIUS, -half],
    [0.96, -half - 0.045],
    [0, -half],
  ];
  const shape = new LatheGeometry(
    outline.map(([x, y]) => new Vector2(x, y)),
    72,
  );
  return shape.rotateX(Math.PI / 2);
}

function paintNumber(number: number): CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = INK;
  pen.textAlign = 'center';
  pen.textBaseline = 'alphabetic';
  pen.font = "800 270px 'Archivo Variable', sans-serif";
  pen.fillText(String(number), size / 2, size / 2 + 112);
  pen.beginPath();
  pen.arc(size / 2, 66, 22, 0, Math.PI * 2);
  pen.fill();
  pen.strokeStyle = INK;
  pen.lineWidth = 7;
  pen.beginPath();
  pen.arc(size / 2, size / 2, size / 2 - 8, 0, Math.PI * 2);
  pen.stroke();
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Fast start, soft landing. */
const ease = (t: number) => 1 - (1 - t) ** 3;

export function createTokenScene(canvas: HTMLCanvasElement, mine: number): TokenScene {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const scene = new Scene();
  const room = new PMREMGenerator(renderer);
  scene.environment = room.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.3;
  scene.add(new AmbientLight('#ffffff', 0.9));
  const sun = new DirectionalLight('#fff4dc', 1.75);
  sun.position.set(-5, 7, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 1024);
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 8, bottom: -8 });
  sun.shadow.radius = 5;
  scene.add(sun);

  const wall = new Mesh(new PlaneGeometry(80, 20), new ShadowMaterial({ opacity: 0.16 }));
  wall.position.z = -0.7;
  wall.receiveShadow = true;
  scene.add(wall);

  const camera = new PerspectiveCamera(13, 1, 0.1, 100);
  const shape = discShape();
  const face = new CircleGeometry(0.84, 48);
  const tokens = new Map<number, Token>();
  const wantsStillness = matchMedia('(prefers-reduced-motion: reduce)');
  const isDark = matchMedia('(prefers-color-scheme: dark)');

  let firstX = 0;
  let endX = 0;
  let line: number[] = [];
  let frame = 0;
  let isVisible = true;
  const pointer = { x: 0, target: 0 };

  function createToken(number: number, x: number): Token {
    const enamel = new MeshPhysicalMaterial({
      color: number === mine ? COLORS.mine : COLORS.waiting,
      roughness: 0.38,
      clearcoat: 1,
      clearcoatRoughness: 0.12,
    });
    const disc = new Mesh(shape, enamel);
    disc.castShadow = true;
    const print = new Mesh(
      face,
      // Not lit: a reflection on the ink would make the number hard to read.
      new MeshBasicMaterial({ map: paintNumber(number), transparent: true }),
    );
    print.position.z = 0.14;
    const group = new Group().add(disc, print);
    group.position.set(x, RADIUS, 0);
    scene.add(group);
    return { group, enamel, from: x, to: x, startsAt: 0 };
  }

  function removeToken(number: number, token: Token): void {
    scene.remove(token.group);
    token.group.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      const material = part.material as MeshBasicMaterial | MeshPhysicalMaterial;
      material.map?.dispose();
      material.dispose();
    });
    tokens.delete(number);
  }

  /** Draws only while something moves, so an open page does not drain the battery. */
  function draw(time: number): void {
    frame = 0;
    let isMoving = false;

    for (const [number, token] of tokens) {
      const t = Math.min(1, Math.max(0, (time - token.startsAt) / HOP_MS));
      const isHopping = token.from !== token.to;
      if (isHopping && t < 1) isMoving = true;
      const step = ease(t);
      token.group.position.x = token.from + (token.to - token.from) * step;
      token.group.position.y = RADIUS + (isHopping ? Math.sin(Math.PI * t) * 0.55 : 0);
      token.group.rotation.z = isHopping ? Math.PI * 2 * step : 0;
      if (t === 1) {
        token.from = token.to;
        if (!line.includes(number)) removeToken(number, token);
      }
    }

    const distance = pointer.target - pointer.x;
    if (Math.abs(distance) > 0.002) {
      pointer.x += distance * 0.12;
      isMoving = true;
    }
    for (const { group } of tokens.values()) group.rotation.y = pointer.x * TILT;

    renderer.render(scene, camera);
    if (isMoving) requestDraw();
  }

  function requestDraw(): void {
    if (!frame && isVisible) frame = requestAnimationFrame(draw);
  }

  function resize(): void {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // The height always shows the same slice, so tokens stand exactly on the painted line.
    const visibleHeight = 3.3;
    const cameraZ = visibleHeight / 2 / Math.tan((camera.fov * Math.PI) / 360);
    camera.position.set(0, visibleHeight / 2, cameraZ);
    camera.updateProjectionMatrix();
    const halfWidth = (visibleHeight * camera.aspect) / 2;
    const margin = Math.max(20, (width - 1120) / 2 + 20) * (visibleHeight / height);
    firstX = -halfWidth + margin + RADIUS;
    endX = halfWidth + RADIUS;
    line.forEach((number, i) => {
      const token = tokens.get(number);
      if (token) token.from = token.to = firstX + i * GAP;
    });
    requestDraw();
  }

  function show(numbers: number[]): void {
    const isFirst = tokens.size === 0;
    const isStill = isFirst || wantsStillness.matches;
    const time = performance.now();
    const before = line;
    line = numbers;

    for (const [i, number] of [
      ...before,
      ...numbers.filter((n) => !before.includes(n)),
    ].entries()) {
      const index = numbers.indexOf(number);
      const goal = index === -1 ? firstX - GAP * 2.2 : firstX + index * GAP;
      let token = tokens.get(number);
      if (!token) {
        token = createToken(number, isStill ? goal : Math.max(goal + GAP, endX));
        tokens.set(number, token);
      }
      const isCurrent = index === 0;
      const color = isCurrent ? COLORS.now : number === mine ? COLORS.mine : COLORS.waiting;
      token.enamel.color = new Color(color);
      token.from = isStill ? goal : token.group.position.x;
      token.to = goal;
      token.startsAt = isStill ? 0 : time + i * DELAY_MS;
    }
    requestDraw();
  }

  function applyTheme(): void {
    (wall.material as ShadowMaterial).opacity = isDark.matches ? 0.4 : 0.16;
    requestDraw();
  }

  function followPointer(event: PointerEvent): void {
    if (event.pointerType !== 'mouse' || wantsStillness.matches) return;
    pointer.target = (event.clientX / innerWidth) * 2 - 1;
    requestDraw();
  }

  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  const visibility = new IntersectionObserver(([entry]) => {
    isVisible = entry?.isIntersecting ?? true;
    if (isVisible) requestDraw();
  });
  visibility.observe(canvas);
  addEventListener('pointermove', followPointer, { passive: true });
  isDark.addEventListener('change', applyTheme);
  applyTheme();
  resize();

  return {
    show,
    destroy() {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      visibility.disconnect();
      removeEventListener('pointermove', followPointer);
      isDark.removeEventListener('change', applyTheme);
      for (const [number, token] of [...tokens]) removeToken(number, token);
      shape.dispose();
      face.dispose();
      room.dispose();
      renderer.dispose();
    },
  };
}
