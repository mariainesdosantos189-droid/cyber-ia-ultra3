import { useEffect, useRef } from "react";

interface BrainPoint {
  x: number;
  y: number;
  z: number;
  gold: boolean;
}

export function CyberBrainCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const cx = cv.getContext("2d");
    if (!cx) return;

    const N = 520;
    const points: BrainPoint[] = [];
    for (let i = 0; i < N; i++) {
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      const side = i % 2 ? 1 : -1;
      const x = r * Math.cos(a) * 0.78 + side * 0.28;
      const y = u * 0.72;
      const z = r * Math.sin(a) * 1.05;
      const f = 1 + 0.12 * Math.sin(x * 9) * Math.sin(z * 8);
      points.push({ x: x * f, y: y * f, z: z * f, gold: Math.random() < 0.18 });
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = 0;
    let height = 0;

    const resize = () => {
      const rect = cv.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      cv.width = width * dpr;
      cv.height = height * dpr;
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let t = 0;
    let rafId = 0;

    const draw = () => {
      t += 0.006;
      cx.clearRect(0, 0, width, height);
      const cos = Math.cos(t);
      const sin = Math.sin(t);
      const sc = Math.min(width, height) * 0.42;
      const projected: [number, number, number, boolean][] = [];

      for (let i = 0; i < N; i++) {
        const p = points[i];
        if (!p) continue;
        const rx = p.x * cos - p.z * sin;
        const rz = p.x * sin + p.z * cos;
        const k = 1 / (1.9 - rz * 0.5);
        projected.push([width / 2 + rx * sc * k * 1.5, height / 2 + p.y * sc * k * 1.5, rz, p.gold]);
      }

      cx.lineWidth = 0.6;
      for (let i = 0; i < projected.length; i += 2) {
        const pi = projected[i];
        if (!pi) continue;
        const limit = Math.min(i + 14, projected.length);
        for (let j = i + 1; j < limit; j++) {
          const pj = projected[j];
          if (!pj) continue;
          const dx = pi[0] - pj[0];
          const dy = pi[1] - pj[1];
          const distSq = dx * dx + dy * dy;
          if (distSq < 1700) {
            cx.strokeStyle = `rgba(138,92,255,${0.35 - distSq / 5200})`;
            cx.beginPath();
            cx.moveTo(pi[0], pi[1]);
            cx.lineTo(pj[0], pj[1]);
            cx.stroke();
          }
        }
      }

      for (let i = 0; i < projected.length; i++) {
        const q = projected[i];
        if (!q) continue;
        const alpha = 0.35 + (0.5 * (q[2] + 1)) / 2;
        cx.fillStyle = q[3] ? `rgba(230,185,87,${alpha})` : `rgba(39,211,255,${alpha})`;
        cx.beginPath();
        cx.arc(q[0], q[1], q[3] ? 2.4 : 1.5, 0, Math.PI * 2);
        cx.fill();
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      window.removeEventListener("resize", resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-label="Cérebro digital 3D animado"
      role="img"
      className="pointer-events-none absolute -right-[8vw] top-1/2 h-[min(70vw,680px)] w-[min(70vw,680px)] -translate-y-1/2 opacity-40 md:opacity-95"
    />
  );
}