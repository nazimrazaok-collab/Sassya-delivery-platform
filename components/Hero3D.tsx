"use client";
import { useEffect, useRef, useState } from "react";

/** Three.js rider-through-city hero. Graceful fallback + reduced motion. */
export default function Hero3D() {
  const mount = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let raf = 0; let disposed = false;
    let cleanup = () => {};
    (async () => {
      try {
        const THREE = await import("three");
        const el = mount.current;
        if (!el || disposed) return;
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(el.clientWidth, el.clientHeight);
        el.appendChild(renderer.domElement);
        const scene = new THREE.Scene();
        scene.fog = new THREE.Fog(0x071a12, 18, 46);
        const camera = new THREE.PerspectiveCamera(50, el.clientWidth / el.clientHeight, 0.1, 100);
        camera.position.set(0, 5.2, 13); camera.lookAt(0, 1.4, 0);
        scene.add(new THREE.AmbientLight(0xffffff, 0.75));
        const sun = new THREE.DirectionalLight(0xffe9a8, 1.6);
        sun.position.set(6, 10, 6); scene.add(sun);

        const mat = (c: number) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 });
        // Road
        const road = new THREE.Mesh(new THREE.BoxGeometry(60, 0.15, 5), mat(0x1c2b24));
        road.position.y = -0.08; scene.add(road);
        for (let i = -14; i <= 14; i++) {
          const dash = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.04, 0.18), mat(0xf5d76e));
          dash.position.set(i * 2.1, 0.02, 0); scene.add(dash);
        }
        // City buildings + trees
        const buildings: InstanceType<typeof THREE.Mesh>[] = [];
        for (let i = 0; i < 42; i++) {
          const side = i % 2 === 0 ? -1 : 1;
          const h = 1.6 + ((i * 37) % 10) * 0.55;
          const b = new THREE.Mesh(
            new THREE.BoxGeometry(1.5, h, 1.5),
            mat([0x14532d, 0x166534, 0x0f766e, 0x365314][i % 4]),
          );
          b.position.set(-26 + i * 1.28, h / 2, side * (5.2 + (i % 3)));
          scene.add(b); buildings.push(b);
          const tree = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.6, 8), mat(0x22c55e));
          tree.position.set(-26 + i * 1.28 + 0.7, 0.8, side * 3.6);
          scene.add(tree); buildings.push(tree);
        }
        // Scooter + rider + delivery crate (simple stylised shapes)
        const scooter = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.45, 0.55), mat(0xf59e0b));
        body.position.y = 0.55; scooter.add(body);
        const crate = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.85), mat(0x16a34a));
        crate.position.set(-0.75, 1.25, 0); scooter.add(crate);
        const riderBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.7, 4, 10), mat(0x0ea5e9));
        riderBody.position.set(0.25, 1.35, 0); scooter.add(riderBody);
        const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.34, 20, 16), mat(0xffffff));
        helmet.position.set(0.35, 2.15, 0); scooter.add(helmet);
        const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.18, 20);
        const wheels = [0.75, -0.75].map((x) => {
          const w = new THREE.Mesh(wheelGeo, mat(0x111827));
          w.rotation.x = Math.PI / 2; w.position.set(x, 0.34, 0);
          scooter.add(w); return w;
        });
        scooter.position.set(-9, 0, 0.9); scene.add(scooter);

        const onResize = () => {
          if (!mount.current) return;
          camera.aspect = mount.current.clientWidth / mount.current.clientHeight;
          camera.updateProjectionMatrix();
          renderer.setSize(mount.current.clientWidth, mount.current.clientHeight);
        };
        window.addEventListener("resize", onResize);
        const clock = new THREE.Clock();
        const tick = () => {
          if (disposed) return;
          const t = clock.getElapsedTime();
          if (!reduced) {
            scooter.position.x = -11 + ((t * 3.2) % 24);
            scooter.position.y = Math.abs(Math.sin(t * 9)) * 0.05;
            wheels.forEach((w) => { w.rotation.y -= 0.25; });
            buildings.forEach((b, i) => { b.position.y += Math.sin(t + i) * 0.0006; });
          } else {
            scooter.position.x = 0;
          }
          renderer.render(scene, camera);
          raf = requestAnimationFrame(tick);
        };
        tick();
        cleanup = () => {
          window.removeEventListener("resize", onResize);
          cancelAnimationFrame(raf);
          renderer.dispose();
          el.removeChild(renderer.domElement);
        };
      } catch {
        if (!disposed) setFailed(true);
      }
    })();
    return () => { disposed = true; cancelAnimationFrame(raf); cleanup(); };
  }, []);

  if (failed) {
    return (
      <div className="hero-fallback" role="img" aria-label="Delivery rider in Bengaluru">
        🛵 Fresh deliveries across Bengaluru 🌿
      </div>
    );
  }
  return <div ref={mount} className="hero3d" aria-hidden="true" />;
}
