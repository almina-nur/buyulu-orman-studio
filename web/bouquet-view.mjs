import { buildBouquet, dot, unit } from "./bouquet-mesh.mjs";

const LIGHT = unit([-.52, .66, .88]);
const INITIAL = { yaw: -.12, pitch: .12 };
const STARS = Array.from({ length: 44 }, (_, index) => ({
  x: ((index * 97 + 41) % 997) / 997,
  y: .06 + ((index * 181 + 19) % 991) / 991 * .77,
  size: .45 + (index % 4) * .28,
}));

export class BouquetView {
  constructor(canvas) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
    this.geometry = null;
    this.drag = null;
    this.animation = null;
    this.angles = { ...INITIAL };
    if (!this.context) return;

    this.resizeObserver = new ResizeObserver(() => this.redraw());
    this.resizeObserver.observe(canvas);
    canvas.addEventListener("pointerdown", (event) => {
      if (!this.geometry || !event.isPrimary || event.button !== 0) return;
      this.drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
      canvas.setPointerCapture(event.pointerId);
      canvas.classList.add("dragging");
    });
    canvas.addEventListener("pointermove", (event) => {
      if (this.drag?.id !== event.pointerId) return;
      this.rotate((event.clientX - this.drag.x) * .013, (event.clientY - this.drag.y) * .011);
      this.drag = { id: event.pointerId, x: event.clientX, y: event.clientY };
    });
    for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
      canvas.addEventListener(name, (event) => {
        if (this.drag?.id !== event.pointerId) return;
        this.drag = null;
        canvas.classList.remove("dragging");
      });
    }

    const directions = {
      ArrowLeft: [-.20, 0], ArrowRight: [.20, 0],
      ArrowUp: [0, .16], ArrowDown: [0, -.16],
    };
    canvas.addEventListener("keydown", (event) => {
      if (!Object.hasOwn(directions, event.key) && event.key !== "Home") return;
      event.preventDefault();
      if (event.key === "Home") this.reset();
      else this.rotate(...directions[event.key]);
    });
  }

  show(flowers) {
    if (!this.context) return false;
    this.geometry = buildBouquet(flowers);
    this.reset();
    return true;
  }

  hide() {
    this.geometry = null;
    this.drag = null;
    this.canvas.classList.remove("dragging");
    if (this.animation !== null) cancelAnimationFrame(this.animation);
    this.animation = null;
  }

  rotate(yaw, pitch = 0) {
    this.angles.yaw = (this.angles.yaw + yaw) % (Math.PI * 2);
    this.angles.pitch = Math.max(-.65, Math.min(.78, this.angles.pitch + pitch));
    this.redraw();
  }

  reset() {
    this.angles = { ...INITIAL };
    this.redraw();
  }

  redraw() {
    if (!this.geometry || this.animation !== null) return;
    this.animation = requestAnimationFrame(() => {
      this.animation = null;
      this.draw();
    });
  }

  paintBackdrop(w, h) {
    const ctx = this.context;
    const gradient = ctx.createRadialGradient(w * .5, h * .40, 2, w * .5, h * .45, Math.max(w, h) * .66);
    gradient.addColorStop(0, "#385552");
    gradient.addColorStop(.55, "#213633");
    gradient.addColorStop(1, "#101c1d");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);
    for (let index = 0; index < STARS.length; index += 1) {
      const star = STARS[index];
      ctx.beginPath();
      ctx.arc(w * star.x, h * star.y, star.size, 0, Math.PI * 2);
      ctx.fillStyle = index % 3 ? "#c7dfa274" : "#f2e8bd8b";
      ctx.fill();
    }
    const floor = ctx.createRadialGradient(w * .5, h * .85, 2, w * .5, h * .85, w * .32);
    floor.addColorStop(0, "#080e10c6");
    floor.addColorStop(1, "#080e1000");
    ctx.save();
    ctx.translate(0, h * .85);
    ctx.scale(1, .22);
    ctx.translate(0, -h * .85);
    ctx.fillStyle = floor;
    ctx.fillRect(0, h * .85 - w * .34, w, w * .68);
    ctx.restore();
  }

  draw() {
    if (!this.geometry) return;
    const canvas = this.canvas;
    const ctx = this.context;
    const { width: w, height: h } = canvas.getBoundingClientRect();
    if (!w || !h) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const pixelWidth = Math.round(w * ratio);
    const pixelHeight = Math.round(h * ratio);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.paintBackdrop(w, h);

    const { yaw, pitch } = this.angles;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cx = Math.cos(pitch), sx = Math.sin(pitch);
    const rotate = ([x, y, z]) => {
      const depth = -x * sy + z * cy;
      return [x * cy + z * sy, y * cx - depth * sx, y * sx + depth * cx];
    };
    const magnification = Math.min(w * .92 / (2 * this.geometry.extent), h * .84 / 4.28);
    const cameraDistance = 7.8;
    const project = ([x, y, z]) => {
      const [vx, vy, vz] = rotate([x, y - 1.84, z]);
      const perspective = magnification * cameraDistance / (cameraDistance - vz);
      return { x: w * .5 + vx * perspective, y: h * .53 - vy * perspective, z: vz, perspective };
    };

    for (const aura of this.geometry.auras) {
      const p = project(aura.center);
      const radius = aura.radius * p.perspective;
      const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius);
      glow.addColorStop(0, aura.color + "a8");
      glow.addColorStop(.40, aura.color + "65");
      glow.addColorStop(1, aura.color + "00");
      ctx.globalAlpha = aura.opacity * .76;
      ctx.fillStyle = glow;
      ctx.fillRect(p.x - radius, p.y - radius, radius * 2, radius * 2);
    }
    ctx.globalAlpha = 1;

    // Ortak ağ köşeleri kare başına bir kez izdüşürülür. Yüzler uzaktan yakına çizilir.
    const points = new Map();
    const renderable = this.geometry.faces.map((face) => {
      const vertices = face.vertices.map((vertex) => {
        if (!points.has(vertex)) points.set(vertex, project(vertex));
        return points.get(vertex);
      });
      const depth = vertices.reduce((sum, vertex) => sum + vertex.z, 0) / vertices.length;
      return { face, vertices, depth };
    }).sort((a, b) => a.depth - b.depth);
    ctx.lineWidth = .5;
    for (const { face, vertices } of renderable) {
      const light = .70 + .33 * Math.abs(dot(rotate(face.normal), LIGHT));
      ctx.beginPath();
      ctx.moveTo(vertices[0].x, vertices[0].y);
      for (const vertex of vertices.slice(1)) ctx.lineTo(vertex.x, vertex.y);
      ctx.closePath();
      const color = face.color.map((value) => Math.min(255, Math.round(value * light))).join(",");
      ctx.fillStyle = "rgb(" + color + ")";
      ctx.strokeStyle = ctx.fillStyle;
      ctx.fill();
      ctx.stroke();
    }
  }
}
