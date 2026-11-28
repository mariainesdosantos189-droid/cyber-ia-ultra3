import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer, useGLTF } from "@react-three/drei";
import { AnimationMixer, Box3, Color, Group, Mesh, MeshStandardMaterial, Vector3 } from "three";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import robotAsset from "@/assets/models/cyber-robot.glb.asset.json";

interface Palette { primary: string; foreground: string; secondary: string }

function Robot({ palette, reduced, onReady }: { palette: Palette; reduced: boolean; onReady: () => void }) {
  const { scene, animations } = useGLTF(robotAsset.url);
  const group = useRef<Group>(null);
  const ready = useRef(false);
  const model = useMemo(() => {
    const object = new Group();
    object.add(clone(scene));
    // Cached source has valid skin bounds; a fresh skeleton clone has no posed bounds yet.
    const box = new Box3().setFromObject(scene);
    const size = box.getSize(new Vector3());
    const center = box.getCenter(new Vector3());
    const scale = 2.8 / Math.max(size.y, 0.01);
    object.scale.setScalar(scale);
    object.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
    object.traverse((child) => {
      if (!(child instanceof Mesh)) return;
      child.castShadow = true;
      const originals = Array.isArray(child.material) ? child.material : [child.material];
      const materials = originals.map((original) => {
        const material = original.clone();
        if (material instanceof MeshStandardMaterial) {
          const lightness = (material.color.r + material.color.g + material.color.b) / 3;
          material.color = new Color(lightness < 0.15 ? palette.secondary : palette.foreground);
          material.metalness = 0.48;
          material.roughness = 0.38;
          if (/eye|screen|glass/i.test(material.name)) {
            material.color = new Color(palette.primary);
            material.emissive = new Color(palette.primary);
            material.emissiveIntensity = 0.65;
          }
        }
        return material;
      });
      child.material = Array.isArray(child.material) ? materials : materials[0] ?? child.material;
    });
    return object;
  }, [scene, palette]);
  const mixer = useMemo(() => new AnimationMixer(model), [model]);
  useEffect(() => {
    const clip = animations.find((animation) => animation.name === "Idle");
    if (clip && !reduced) mixer.clipAction(clip).play();
    return () => { mixer.stopAllAction(); mixer.uncacheRoot(model); model.traverse((child) => { if (child instanceof Mesh) { const materials = Array.isArray(child.material) ? child.material : [child.material]; materials.forEach((material) => material.dispose()); } }); };
  }, [mixer, model, animations, reduced]);
  useFrame((state, delta) => {
    if (!ready.current) { ready.current = true; onReady(); }
    if (reduced) return;
    mixer.update(Math.min(delta, 0.05));
    if (group.current) {
      group.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.5) * 0.18 + state.pointer.x * 0.16;
      group.current.position.y = -1.4 + Math.sin(state.clock.elapsedTime * 1.2) * 0.055;
    }
  });
  return <group ref={group} position={[0, -1.4, 0]}><primitive object={model} /></group>;
}

export function CyberRobot({ className = "" }: { className?: string }) {
  const wrapper = useRef<HTMLDivElement>(null);
  const [palette, setPalette] = useState<Palette | null>(null);
  const [reduced, setReduced] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!wrapper.current) return;
    const style = getComputedStyle(wrapper.current);
    // Browser resolves OKLCH tokens to sRGB before Three reads the palette.
    const resolve = (token: string) => {
      const probe = document.createElement("span");
      probe.style.color = style.getPropertyValue(token);
      wrapper.current?.appendChild(probe);
      const color = getComputedStyle(probe).color;
      const context = document.createElement("canvas").getContext("2d");
      if (!context) { probe.remove(); return color; }
      context.fillStyle = color; context.fillRect(0, 0, 1, 1);
      const pixel = context.getImageData(0, 0, 1, 1).data;
      probe.remove();
      return `rgb(${pixel[0] ?? 0}, ${pixel[1] ?? 0}, ${pixel[2] ?? 0})`;
    };
    setPalette({ primary: resolve("--primary"), foreground: resolve("--foreground"), secondary: resolve("--secondary") });
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(media.matches);
    sync(); media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  return <div ref={wrapper} className={`cyber-robot ${className}`} role="img" aria-label="Robô CYBER AI animado em 3D" data-scene-ready={ready ? "true" : undefined}>
    {palette && <Canvas camera={{ position: [0, 0.1, 6.6], fov: 32 }} dpr={[1, 1.5]} frameloop={reduced ? "demand" : "always"} gl={{ alpha: true, antialias: true }}>
      <ambientLight intensity={1.1} />
      <directionalLight position={[3, 4, 5]} intensity={3} color={palette.foreground} />
      <directionalLight position={[-3, 1, 2]} intensity={2} color={palette.primary} />
      <Environment resolution={64}><Lightformer intensity={2} position={[0, 4, 2]} scale={[8, 8, 1]} color={palette.foreground} /><Lightformer intensity={2} position={[-4, 0, 1]} rotation-y={Math.PI / 2} scale={[4, 6, 1]} color={palette.primary} /></Environment>
      <Suspense fallback={null}><Robot palette={palette} reduced={reduced} onReady={() => setReady(true)} /></Suspense>
    </Canvas>}
  </div>;
}