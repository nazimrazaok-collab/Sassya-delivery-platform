"use client";
import { useEffect, useRef, useState } from "react";
import type * as THREE_NS from "three";

/**
 * Realistic procedural Three.js hero: a human rider on a moving delivery
 * scooter through a Bengaluru street. No external models/textures — every
 * surface is geometry or a canvas-generated texture, so it stays light
 * enough for a mid-range Android phone. Graceful fallback + reduced motion.
 */
export default function Hero3D() {
  const mount = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let raf = 0;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      try {
        const THREE = await import("three");
        const el = mount.current;
        if (!el || disposed) return;

        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
        renderer.setSize(el.clientWidth, el.clientHeight);
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.12;
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        el.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        scene.fog = new THREE.Fog(0xcfe4ef, 20, 52);

        const camera = new THREE.PerspectiveCamera(44, el.clientWidth / Math.max(el.clientHeight, 1), 0.1, 120);
        camera.position.set(3.7, 1.95, 5.9);

        /* ---------------- lighting: late-afternoon Bengaluru sun ---------------- */
        scene.add(new THREE.HemisphereLight(0xbfdcff, 0x5d7a52, 0.95));
        const sun = new THREE.DirectionalLight(0xffe3b3, 2.6);
        sun.position.set(7, 11, 5);
        sun.castShadow = true;
        sun.shadow.mapSize.set(1024, 1024);
        sun.shadow.camera.left = -10; sun.shadow.camera.right = 10;
        sun.shadow.camera.top = 10; sun.shadow.camera.bottom = -6;
        sun.shadow.camera.far = 32;
        sun.shadow.bias = -0.0004;
        scene.add(sun);
        const fill = new THREE.DirectionalLight(0xdceeff, 0.45);
        fill.position.set(-6, 4, 8);
        scene.add(fill);

        /* ---------------- helpers ---------------- */
        type Mat = THREE_NS.MeshStandardMaterial;
        const M = (color: number, roughness = 0.65, metalness = 0, extra: Partial<THREE_NS.MeshStandardMaterialParameters> = {}): Mat =>
          new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

        const add = (parent: THREE_NS.Object3D, mesh: THREE_NS.Mesh, x = 0, y = 0, z = 0, cast = true, receive = false) => {
          mesh.position.set(x, y, z);
          mesh.castShadow = cast;
          mesh.receiveShadow = receive;
          parent.add(mesh);
          return mesh;
        };
        const box = (parent: THREE_NS.Object3D, w: number, h: number, d: number, mat: Mat, x: number, y: number, z: number, cast = true) =>
          add(parent, new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat), x, y, z, cast, true);
        const ball = (parent: THREE_NS.Object3D, r: number, mat: Mat, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
          const m = add(parent, new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), mat), x, y, z);
          m.scale.set(sx, sy, sz);
          return m;
        };
        const cyl = (parent: THREE_NS.Object3D, rTop: number, rBot: number, h: number, mat: Mat, x: number, y: number, z: number, seg = 18) =>
          add(parent, new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), mat), x, y, z);
        /** Capsule stretched between two points — arms, legs, stems, rails. */
        const limb = (parent: THREE_NS.Object3D, a: THREE_NS.Vector3, b: THREE_NS.Vector3, r: number, mat: Mat) => {
          const dir = new THREE.Vector3().subVectors(b, a);
          const len = Math.max(dir.length() - r * 0.6, 0.05);
          const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 14), mat);
          m.position.copy(a).add(b).multiplyScalar(0.5);
          m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
          m.castShadow = true;
          parent.add(m);
          return m;
        };
        const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

        const canvasTex = (w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) => {
          const c = document.createElement("canvas");
          c.width = w; c.height = h;
          const g = c.getContext("2d")!;
          draw(g, w, h);
          const t = new THREE.CanvasTexture(c);
          t.colorSpace = THREE.SRGBColorSpace;
          t.anisotropy = 4;
          return t;
        };

        /* ---------------- sky, clouds ---------------- */
        const skyTex = canvasTex(16, 256, (g, w, h) => {
          const grad = g.createLinearGradient(0, 0, 0, h);
          grad.addColorStop(0, "#5ea9dd"); grad.addColorStop(0.55, "#a8d2ee");
          grad.addColorStop(0.82, "#e8f2e4"); grad.addColorStop(1, "#f7ecd2");
          g.fillStyle = grad; g.fillRect(0, 0, w, h);
        });
        const sky = new THREE.Mesh(
          new THREE.SphereGeometry(60, 24, 14),
          new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }),
        );
        scene.add(sky);

        const cloudMat = M(0xffffff, 1, 0, { transparent: true, opacity: 0.92 });
        const clouds = new THREE.Group();
        for (let i = 0; i < 7; i++) {
          const cloud = new THREE.Group();
          const n = 4 + (i % 3);
          for (let j = 0; j < n; j++) {
            ball(cloud, 0.9 + ((i + j) % 3) * 0.35, cloudMat, j * 1.15 - n * 0.55, ((i * j) % 3) * 0.18, 0, 1.5, 0.55, 0.9).castShadow = false;
          }
          cloud.position.set(-26 + i * 8.5, 9.5 + (i % 3) * 1.6, -20 - (i % 2) * 5);
          clouds.add(cloud);
        }
        scene.add(clouds);

        /* ---------------- ground & road ---------------- */
        const asphaltTex = canvasTex(256, 256, (g, w, h) => {
          g.fillStyle = "#33383d"; g.fillRect(0, 0, w, h);
          for (let i = 0; i < 2600; i++) {
            const v = 38 + Math.floor(Math.random() * 46);
            g.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
            g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
          }
          g.fillStyle = "rgba(0,0,0,0.16)";
          for (let i = 0; i < 7; i++) g.fillRect(Math.random() * w, 0, 3 + Math.random() * 8, h);
        });
        asphaltTex.wrapS = asphaltTex.wrapT = THREE.RepeatWrapping;
        asphaltTex.repeat.set(16, 2);
        const road = new THREE.Mesh(
          new THREE.PlaneGeometry(90, 6.6),
          new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.94 }),
        );
        road.rotation.x = -Math.PI / 2;
        road.receiveShadow = true;
        scene.add(road);

        const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 70), M(0x7d9b6a, 1));
        ground.rotation.x = -Math.PI / 2;
        ground.position.set(0, -0.03, -16);
        ground.receiveShadow = true;
        scene.add(ground);

        // Footpaths (static slabs; kerb stripes scroll in the segments below)
        const concrete = M(0xb9b3a6, 0.95);
        box(scene, 90, 0.14, 1.7, concrete, 0, 0.07, -4.15, false);
        box(scene, 90, 0.14, 1.7, concrete, 0, 0.07, 4.15, false);

        /* ---------------- building facades (canvas textures) ---------------- */
        const facade = (base: string, trim: string, shop: string, shopColor: string) =>
          canvasTex(256, 384, (g, w, h) => {
            g.fillStyle = base; g.fillRect(0, 0, w, h);
            for (let i = 0; i < 900; i++) { // weathering speckle
              g.fillStyle = `rgba(60,50,40,${Math.random() * 0.07})`;
              g.fillRect(Math.random() * w, Math.random() * h, 3, 3);
            }
            const floors = 4, cols = 3;
            for (let f = 0; f < floors; f++) {
              for (let cix = 0; cix < cols; cix++) {
                const x = 24 + cix * 76, y = 26 + f * 72;
                g.fillStyle = trim; g.fillRect(x - 4, y - 4, 52, 56); // frame
                const lit = (f * 3 + cix) % 4 === 0;
                g.fillStyle = lit ? "#ffd98a" : "#2e4a5e";
                g.fillRect(x, y, 44, 48);
                g.fillStyle = "rgba(255,255,255,0.35)";
                g.beginPath(); g.moveTo(x, y + 48); g.lineTo(x + 20, y); g.lineTo(x + 34, y); g.lineTo(x + 14, y + 48); g.fill();
                g.strokeStyle = "rgba(30,30,30,0.55)"; g.lineWidth = 2;
                g.strokeRect(x, y, 44, 48);
                g.beginPath(); g.moveTo(x + 22, y); g.lineTo(x + 22, y + 48); g.stroke();
                if ((f + cix) % 2 === 0) { // balcony rail
                  g.strokeStyle = "#4a4238"; g.lineWidth = 3;
                  g.strokeRect(x - 8, y + 34, 60, 22);
                  for (let r = 0; r < 6; r++) { g.beginPath(); g.moveTo(x - 2 + r * 11, y + 34); g.lineTo(x - 2 + r * 11, y + 56); g.stroke(); }
                }
              }
            }
            // ground-floor shopfront + signboard
            g.fillStyle = shopColor; g.fillRect(0, h - 74, w, 40);
            g.fillStyle = "#ffffff"; g.font = "bold 25px Arial"; g.textAlign = "center";
            g.fillText(shop, w / 2, h - 46);
            g.fillStyle = "#22303a"; g.fillRect(14, h - 32, w - 28, 32);
            g.fillStyle = "rgba(255,214,140,0.85)";
            for (let i = 0; i < 5; i++) g.fillRect(26 + i * 46, h - 27, 34, 22);
          });
        const facades = [
          facade("#e8dcc4", "#b09a72", "FRESH MART", "#1d7a3a"),
          facade("#d9e4ec", "#8aa5b8", "CAFÉ AROMA", "#7a3b1d"),
          facade("#f0d9c8", "#c08a68", "SASSYA HARVESTS", "#14532d"),
          facade("#e4e8d4", "#9aa87c", "MEDICALS", "#155e75"),
        ];
        const roofMat = M(0x6b5a4a, 0.95);

        /* ---------------- street furniture builders ---------------- */
        const trunkMat = M(0x5d4630, 1);
        const leafMats = [M(0x2e7d32, 0.95, 0, { flatShading: true }), M(0x43a047, 0.95, 0, { flatShading: true }), M(0x66bb4a, 0.95, 0, { flatShading: true })];
        const tree = (parent: THREE_NS.Object3D, x: number, z: number, s = 1) => {
          const t = new THREE.Group();
          const trunk = cyl(t, 0.09 * s, 0.14 * s, 1.7 * s, trunkMat, 0, 0.85 * s, 0, 8);
          trunk.rotation.z = 0.05;
          limb(t, V(0, 1.4 * s, 0), V(0.55 * s, 2.1 * s, 0.15 * s), 0.055 * s, trunkMat);
          limb(t, V(0, 1.5 * s, 0), V(-0.5 * s, 2.2 * s, -0.1 * s), 0.05 * s, trunkMat);
          const blobs: Array<[number, number, number, number]> = [
            [0, 2.75, 0, 1.05], [0.75, 2.35, 0.25, 0.75], [-0.75, 2.45, -0.2, 0.8],
            [0.25, 3.25, -0.3, 0.7], [-0.3, 3.15, 0.35, 0.65], [0.05, 2.2, 0.6, 0.6],
          ];
          blobs.forEach(([bx, by, bz, br], i) => {
            const m = add(t, new THREE.Mesh(new THREE.IcosahedronGeometry(br * s, 1), leafMats[i % 3]), bx * s, by * s, bz * s);
            m.scale.y = 0.88;
          });
          t.position.set(x, 0.14, z);
          parent.add(t);
          return t;
        };

        const lampMat = M(0x374151, 0.5, 0.7);
        const streetLight = (parent: THREE_NS.Object3D, x: number, z: number, dir: number) => {
          const g = new THREE.Group();
          cyl(g, 0.05, 0.07, 4.4, lampMat, 0, 2.2, 0, 10);
          limb(g, V(0, 4.35, 0), V(0, 4.55, dir * 1.15), 0.04, lampMat);
          const head = box(g, 0.34, 0.09, 0.62, lampMat, 0, 4.55, dir * 1.3);
          head.rotation.x = dir * 0.06;
          ball(g, 0.11, M(0xfff2c4, 0.3, 0, { emissive: 0xffdf8a, emissiveIntensity: 0.55 }), 0, 4.48, dir * 1.3, 1, 0.55, 2.2).castShadow = false;
          g.position.set(x, 0.14, z);
          parent.add(g);
        };

        const coneMat = M(0xe85d1f, 0.7);
        const cone = (parent: THREE_NS.Object3D, x: number, z: number) => {
          const g = new THREE.Group();
          box(g, 0.42, 0.05, 0.42, coneMat, 0, 0.03, 0);
          cyl(g, 0.045, 0.19, 0.62, coneMat, 0, 0.36, 0, 16);
          cyl(g, 0.105, 0.14, 0.16, M(0xffffff, 0.5), 0, 0.4, 0, 16);
          g.position.set(x, 0, z);
          parent.add(g);
        };

        const wheelSimple = (parent: THREE_NS.Object3D, x: number, y: number, z: number, r: number) => {
          const tyre = add(parent, new THREE.Mesh(new THREE.TorusGeometry(r * 0.72, r * 0.3, 12, 24), M(0x15181c, 0.95)), x, y, z);
          const hub = cyl(parent, r * 0.42, r * 0.42, 0.09, M(0xb8bec6, 0.35, 0.85), x, y, z, 18);
          hub.rotation.x = Math.PI / 2;
          return tyre;
        };

        /** Parked Bengaluru auto-rickshaw: yellow/black, canopy, windshield. */
        const autoRickshaw = (parent: THREE_NS.Object3D, x: number, z: number) => {
          const g = new THREE.Group();
          const yellow = M(0xf2b705, 0.45, 0.15);
          const black = M(0x1c1f24, 0.6, 0.1);
          const bodyM = box(g, 1.9, 0.62, 1.15, yellow, -0.1, 0.62, 0);
          bodyM.scale.set(1, 1, 1);
          ball(g, 0.58, yellow, 0.82, 0.72, 0, 0.75, 0.85, 0.98); // front cowl
          box(g, 1.25, 0.12, 1.2, black, -0.42, 1.62, 0); // canopy roof
          box(g, 0.1, 0.78, 1.16, black, -1.02, 1.2, 0); // canopy back
          [-0.56, 0.56].forEach((zz) => {
            limb(g, V(0.35, 0.95, zz), V(0.22, 1.62, zz), 0.035, black);
            limb(g, V(-0.95, 0.95, zz), V(-0.95, 1.62, zz), 0.035, black);
          });
          const shield = box(g, 0.05, 0.62, 0.95, M(0x9fd4e8, 0.12, 0.4, { transparent: true, opacity: 0.55 }), 0.32, 1.28, 0);
          shield.rotation.z = -0.16;
          box(g, 0.85, 0.16, 1.0, M(0x5b3a24, 0.85), -0.55, 0.92, 0); // bench seat
          ball(g, 0.11, M(0xfff6d8, 0.25, 0, { emissive: 0xffe9a8, emissiveIntensity: 0.7 }), 1.22, 0.82, 0, 0.7, 1, 1);
          wheelSimple(g, 0.95, 0.3, 0, 0.3);
          wheelSimple(g, -0.78, 0.32, 0.56, 0.32);
          wheelSimple(g, -0.78, 0.32, -0.56, 0.32);
          g.position.set(x, 0, z);
          parent.add(g);
        };

        /** Parked hatchback car. */
        const car = (parent: THREE_NS.Object3D, x: number, z: number, color: number) => {
          const g = new THREE.Group();
          const paint = M(color, 0.32, 0.55);
          const lower = box(g, 3.1, 0.62, 1.42, paint, 0, 0.58, 0);
          lower.geometry.translate(0, 0, 0);
          ball(g, 0.72, paint, 1.52, 0.58, 0, 0.55, 0.45, 0.98);
          ball(g, 0.72, paint, -1.52, 0.58, 0, 0.55, 0.45, 0.98);
          const cabin = box(g, 1.7, 0.58, 1.28, M(0x24333f, 0.15, 0.6), -0.12, 1.14, 0);
          cabin.rotation.z = 0.02;
          box(g, 1.78, 0.09, 1.34, paint, -0.12, 1.46, 0);
          [-0.72, 0.72].forEach((zz) => {
            box(g, 0.5, 0.07, 0.04, M(0xd7dde3, 0.3, 0.8), 0.25, 0.82, zz, false);
            box(g, 0.5, 0.07, 0.04, M(0xd7dde3, 0.3, 0.8), -0.75, 0.82, zz, false);
          });
          ball(g, 0.13, M(0xfff3cf, 0.25, 0, { emissive: 0xffedb5, emissiveIntensity: 0.5 }), 1.86, 0.68, 0.48, 0.6, 0.8, 1.3);
          ball(g, 0.13, M(0xfff3cf, 0.25, 0, { emissive: 0xffedb5, emissiveIntensity: 0.5 }), 1.86, 0.68, -0.48, 0.6, 0.8, 1.3);
          [[1.05, 0.72], [1.05, -0.72], [-1.05, 0.72], [-1.05, -0.72]].forEach(([wx, wz]) => wheelSimple(g, wx, 0.34, wz, 0.34));
          g.position.set(x, 0, z);
          parent.add(g);
        };

        /* ---------------- scrolling street segments (seamless loop) ---------------- */
        const SEG = 26;
        const dashMat = M(0xf7f3e2, 0.6);
        const kerbBlack = M(0x2b2f36, 0.85);
        const kerbWhite = M(0xe8e4d8, 0.85);
        const hedgeMat = M(0x2f6b33, 1, 0, { flatShading: true });

        const buildSegment = (variant: number) => {
          const seg = new THREE.Group();
          // lane dashes + edge lines
          for (let i = 0; i < 9; i++) {
            box(seg, 1.5, 0.025, 0.16, dashMat, -SEG / 2 + 1.6 + i * 3, 0.015, -1.15, false);
            box(seg, 1.5, 0.025, 0.16, M(0xf5c542, 0.6), -SEG / 2 + 3.1 + i * 3, 0.015, 2.15, false);
          }
          // black/white kerbs both sides
          for (let i = 0; i < 26; i++) {
            const km = i % 2 === 0 ? kerbBlack : kerbWhite;
            box(seg, 0.98, 0.16, 0.24, km, -SEG / 2 + 0.5 + i, 0.08, -3.32, false);
            box(seg, 0.98, 0.16, 0.24, km, -SEG / 2 + 0.5 + i, 0.08, 3.32, false);
          }
          // far-side buildings with shopfronts
          const heights = variant === 0 ? [6.4, 5.2, 7.2, 5.8, 6.8, 5.4] : [5.6, 7.0, 5.4, 6.6, 5.2, 7.4];
          heights.forEach((h, i) => {
            const wdt = 4.1;
            const x = -SEG / 2 + 2.2 + i * 4.35;
            const face = new THREE.MeshStandardMaterial({ map: facades[(i + variant * 2) % facades.length], roughness: 0.9 });
            const side = M([0xd8cdb4, 0xc4d2dc, 0xe2cdb8, 0xd2dbc2][(i + variant) % 4], 0.95);
            const b = new THREE.Mesh(new THREE.BoxGeometry(wdt, h, 2.6), [side, side, roofMat, roofMat, face, side]);
            b.position.set(x, h / 2, -6.6);
            b.receiveShadow = true;
            seg.add(b);
            box(seg, wdt + 0.25, 0.22, 2.85, roofMat, x, h + 0.1, -6.6, false); // parapet
            if (i % 2 === 0) { // rooftop water tank, very Bengaluru
              cyl(seg, 0.42, 0.42, 0.7, M(0x22262c, 0.8), x + 1.1, h + 0.55, -6.9, 14);
            }
            // shop awning
            const awn = box(seg, 3.4, 0.07, 0.95, M([0x1d7a3a, 0xb45309, 0x14532d, 0x0f766e][(i + variant) % 4], 0.85), x, 1.78, -4.95);
            awn.rotation.x = 0.32;
          });
          // trees, lamps, hedges
          tree(seg, -9.5, -4.3, 1.05); tree(seg, -1.5, -4.35, 0.9); tree(seg, 6.5, -4.3, 1.15);
          tree(seg, -5.5, 4.45, 0.95); tree(seg, 3.5, 4.5, 1.1); tree(seg, 11, 4.45, 0.85);
          streetLight(seg, -11, -3.75, 1); streetLight(seg, 0, -3.75, 1); streetLight(seg, 11, -3.75, 1);
          streetLight(seg, -6, 3.85, -1); streetLight(seg, 7, 3.85, -1);
          for (let i = 0; i < 5; i++) {
            const hedge = add(seg, new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 1), hedgeMat), -10 + i * 5.2 + variant, 0.42, 4.35);
            hedge.scale.set(1.7, 0.75, 0.8);
          }
          // parked vehicles on the far lane + cones near kerb
          if (variant === 0) { autoRickshaw(seg, -6.8, -2.45); car(seg, 5.8, -2.5, 0x9db4c4); }
          else { car(seg, -7.4, -2.5, 0xb85450); autoRickshaw(seg, 6.4, -2.45); }
          cone(seg, -3.2, 2.85); cone(seg, 8.8, 2.85);
          if (variant === 1) { // striped road-work barrier
            const bar = new THREE.Group();
            [-0.85, 0.85].forEach((bx) => limb(bar, V(bx, 0, 0), V(bx * 0.8, 0.85, 0), 0.04, lampMat));
            for (let i = 0; i < 5; i++) box(bar, 0.42, 0.3, 0.06, i % 2 ? kerbWhite : coneMat, -0.84 + i * 0.42, 0.78, 0);
            bar.position.set(1.8, 0, 2.9);
            seg.add(bar);
          }
          return seg;
        };
        const segments = [buildSegment(0), buildSegment(1)];
        segments[0].position.x = 0;
        segments[1].position.x = SEG;
        segments.forEach((s) => scene.add(s));

        /* ================================================================
           SCOOTER + HUMAN RIDER  (facing +X, camera side is +Z)
           ================================================================ */
        const hero = new THREE.Group(); // bobs / leans as one machine
        scene.add(hero);
        const scooter = new THREE.Group();
        hero.add(scooter);

        const paintGreen = M(0x14663c, 0.28, 0.35);   // glossy Sassya green
        const paintCream = M(0xf3ead6, 0.32, 0.2);
        const chrome = M(0xc9d1d9, 0.22, 0.9);
        const blackPlastic = M(0x1d2126, 0.72, 0.05);
        const rubber = M(0x14171b, 0.96);
        const seatMat = M(0x2a2320, 0.88);

        const extrude = (pts: Array<[number, number]>, depth: number, mat: Mat, zOff = 0, bevel = 0.045) => {
          const shape = new THREE.Shape();
          shape.moveTo(pts[0][0], pts[0][1]);
          for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], pts[i][1]);
          shape.closePath();
          const geo = new THREE.ExtrudeGeometry(shape, {
            depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, steps: 1,
          });
          geo.translate(0, 0, -depth / 2 + zOff);
          const m = new THREE.Mesh(geo, mat);
          m.castShadow = true; m.receiveShadow = true;
          scooter.add(m);
          return m;
        };

        // Rear body + side panels (step-through silhouette)
        extrude([[-1.12, 0.52], [-1.16, 0.92], [-0.92, 1.08], [-0.28, 1.06], [0.08, 0.82], [0.34, 0.55], [0.3, 0.42], [-0.7, 0.4]], 0.4, paintGreen);
        extrude([[-1.02, 0.6], [-1.04, 0.88], [-0.84, 0.99], [-0.34, 0.97], [0.02, 0.78], [0.2, 0.6]], 0.05, paintCream, 0.235, 0.02);
        extrude([[-1.02, 0.6], [-1.04, 0.88], [-0.84, 0.99], [-0.34, 0.97], [0.02, 0.78], [0.2, 0.6]], 0.05, paintCream, -0.235, 0.02);
        // Front apron / leg shield sweeping up to the handlebar
        extrude([[0.34, 0.42], [0.52, 0.5], [0.78, 1.02], [0.82, 1.34], [0.62, 1.42], [0.44, 1.05], [0.3, 0.62]], 0.36, paintGreen);
        extrude([[0.5, 0.62], [0.66, 0.72], [0.8, 1.08], [0.8, 1.26], [0.66, 1.3], [0.52, 1.0]], 0.04, paintCream, 0.21, 0.015);
        // Floorboard with rubber mat + centre tunnel
        box(scooter, 0.78, 0.09, 0.52, paintGreen, 0.18, 0.44, 0);
        box(scooter, 0.7, 0.035, 0.44, rubber, 0.18, 0.5, 0);
        for (let i = 0; i < 5; i++) box(scooter, 0.05, 0.02, 0.4, blackPlastic, -0.08 + i * 0.14, 0.525, 0, false);
        // Seat: long dual seat with stitching line
        const seat = add(scooter, new THREE.Mesh(new THREE.CapsuleGeometry(0.21, 0.78, 6, 16), seatMat), -0.42, 1.14, 0);
        seat.rotation.z = Math.PI / 2 - 0.045;
        seat.scale.set(1, 1, 1.28);
        box(scooter, 0.72, 0.025, 0.03, M(0x8a7a66, 0.9), -0.42, 1.31, 0.2, false);
        // Grab rail + rear rack under the delivery box
        limb(scooter, V(-0.92, 1.08, 0.2), V(-1.28, 1.12, 0.2), 0.03, chrome);
        limb(scooter, V(-0.92, 1.08, -0.2), V(-1.28, 1.12, -0.2), 0.03, chrome);
        box(scooter, 0.55, 0.05, 0.55, blackPlastic, -1.22, 1.1, 0);

        // Wheels: tyre, rim, spokes, disc, hub — spin while riding
        const makeWheel = (x: number) => {
          const w = new THREE.Group();
          add(w, new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.088, 14, 32), rubber), 0, 0, 0);
          const rim = cyl(w, 0.21, 0.21, 0.07, M(0x3c434c, 0.35, 0.8), 0, 0, 0, 24);
          rim.rotation.x = Math.PI / 2;
          const disc = cyl(w, 0.13, 0.13, 0.025, chrome, 0, 0, 0.055, 24);
          disc.rotation.x = Math.PI / 2;
          for (let i = 0; i < 5; i++) {
            const spoke = box(w, 0.4, 0.055, 0.045, M(0x59636e, 0.35, 0.8), 0, 0, 0.02, false);
            spoke.rotation.z = (i / 5) * Math.PI;
          }
          const hub = cyl(w, 0.055, 0.055, 0.16, chrome, 0, 0, 0, 14);
          hub.rotation.x = Math.PI / 2;
          w.position.set(x, 0.345, 0);
          scooter.add(w);
          return w;
        };
        const wheelF = makeWheel(0.88);
        const wheelR = makeWheel(-0.88);
        // Mudguards hugging the tyres
        const guard = (x: number, mat: Mat, arc: number, rot: number) => {
          const g = add(scooter, new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.055, 10, 24, arc), mat), x, 0.345, 0);
          g.rotation.z = rot;
          g.scale.z = 1.9;
          return g;
        };
        guard(0.88, paintGreen, 1.9, 0.5);
        guard(-0.88, paintGreen, 2.1, 0.25);
        // Front fork + suspension, swingarm, exhaust
        limb(scooter, V(0.72, 1.18, 0.09), V(0.88, 0.345, 0.09), 0.038, chrome);
        limb(scooter, V(0.72, 1.18, -0.09), V(0.88, 0.345, -0.09), 0.038, chrome);
        limb(scooter, V(-0.25, 0.52, 0.16), V(-0.88, 0.345, 0.16), 0.045, blackPlastic);
        limb(scooter, V(-0.3, 0.42, 0.24), V(-0.95, 0.34, 0.27), 0.05, M(0x8f979f, 0.35, 0.85));
        const muffler = add(scooter, new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.42, 6, 14), chrome), -0.78, 0.36, 0.29);
        muffler.rotation.z = Math.PI / 2 - 0.1;
        ball(scooter, 0.045, blackPlastic, -1.06, 0.39, 0.29, 0.7, 1, 1);

        // Steering column, handlebar, grips, levers, mirrors, console
        limb(scooter, V(0.66, 1.3, 0), V(0.54, 1.62, 0), 0.05, paintGreen);
        const bar = cyl(scooter, 0.028, 0.028, 0.78, chrome, 0.52, 1.64, 0, 12);
        bar.rotation.x = Math.PI / 2;
        [-1, 1].forEach((s) => {
          const grip = cyl(scooter, 0.042, 0.042, 0.17, rubber, 0.52, 1.64, s * 0.36, 12);
          grip.rotation.x = Math.PI / 2;
          limb(scooter, V(0.55, 1.62, s * 0.3), V(0.72, 1.56, s * 0.34), 0.014, chrome); // brake lever
          limb(scooter, V(0.52, 1.66, s * 0.24), V(0.44, 1.94, s * 0.42), 0.016, blackPlastic); // mirror stem
          const mirror = ball(scooter, 0.085, blackPlastic, 0.43, 1.98, s * 0.44, 0.55, 1.05, 1.45);
          mirror.rotation.y = s * 0.25;
          ball(scooter, 0.07, M(0xcfe6f2, 0.08, 0.9), 0.4, 1.98, s * 0.44, 0.3, 0.92, 1.3).castShadow = false;
          // amber indicators
          ball(scooter, 0.045, M(0xf59e0b, 0.35, 0, { emissive: 0xd97706, emissiveIntensity: 0.65 }), 0.8, 1.24, s * 0.24, 1.2, 0.8, 0.8);
          ball(scooter, 0.04, M(0xf59e0b, 0.35, 0, { emissive: 0xd97706, emissiveIntensity: 0.5 }), -1.14, 0.92, s * 0.24, 0.8, 0.8, 1.1);
        });
        const console_ = box(scooter, 0.2, 0.1, 0.3, blackPlastic, 0.56, 1.6, 0);
        console_.rotation.z = -0.35;
        box(scooter, 0.13, 0.02, 0.2, M(0x67e8f9, 0.2, 0, { emissive: 0x22d3ee, emissiveIntensity: 0.8 }), 0.6, 1.645, 0, false).rotation.z = -0.35;
        // Headlamp with chrome ring + warm glow
        const lampRing = cyl(scooter, 0.135, 0.15, 0.1, chrome, 0.78, 1.42, 0, 22);
        lampRing.rotation.z = Math.PI / 2 - 0.18;
        ball(scooter, 0.115, M(0xfff6d8, 0.18, 0, { emissive: 0xffedb0, emissiveIntensity: 1.6 }), 0.84, 1.44, 0, 0.65, 1, 1).castShadow = false;
        const glow = ball(scooter, 0.3, M(0xffedb0, 1, 0, { transparent: true, opacity: 0.16, emissive: 0xffdf8a, emissiveIntensity: 1.2, depthWrite: false }), 0.92, 1.44, 0, 1, 1, 1);
        glow.castShadow = false;
        const headLight = new THREE.PointLight(0xffe9b0, 2.2, 5.5, 1.6);
        headLight.position.set(1.15, 1.42, 0);
        scooter.add(headLight);
        // Tail lamp + number plates (generic KA plate, canvas text)
        box(scooter, 0.06, 0.13, 0.24, M(0xdc2626, 0.3, 0, { emissive: 0xb91c1c, emissiveIntensity: 0.9 }), -1.18, 0.98, 0);
        const plateTex = canvasTex(192, 64, (g, w, h) => {
          g.fillStyle = "#f8fafc"; g.fillRect(0, 0, w, h);
          g.strokeStyle = "#111827"; g.lineWidth = 5; g.strokeRect(3, 3, w - 6, h - 6);
          g.fillStyle = "#111827"; g.font = "bold 34px Arial"; g.textAlign = "center";
          g.fillText("KA 05 SH 2026", w / 2, 44);
        });
        const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.5 });
        const plateR = add(scooter, new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.17, 0.46), plateMat), -1.24, 0.72, 0, false);
        plateR.rotation.z = 0.12;
        const plateF = add(scooter, new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.15, 0.4), plateMat), 0.9, 0.98, 0, false);
        plateF.rotation.z = -0.22;

        // Delivery box with Sassya branding on both sides + lid + reflector
        const brandTex = canvasTex(320, 320, (g, w, h) => {
          g.fillStyle = "#15803d"; g.fillRect(0, 0, w, h);
          g.fillStyle = "#14532d"; g.fillRect(0, 0, w, 26); g.fillRect(0, h - 26, w, 26);
          g.fillStyle = "#ffffff";
          g.beginPath(); g.arc(w / 2, 104, 52, 0, Math.PI * 2); g.fill();
          g.fillStyle = "#16a34a";
          g.beginPath(); // leaf
          g.moveTo(w / 2, 66);
          g.quadraticCurveTo(w / 2 + 38, 92, w / 2 + 6, 138);
          g.quadraticCurveTo(w / 2 - 34, 118, w / 2, 66);
          g.fill();
          g.strokeStyle = "#14532d"; g.lineWidth = 5;
          g.beginPath(); g.moveTo(w / 2 - 4, 140); g.quadraticCurveTo(w / 2 + 6, 104, w / 2 + 2, 70); g.stroke();
          g.fillStyle = "#ffffff"; g.textAlign = "center";
          g.font = "bold 52px Arial"; g.fillText("SASSYA", w / 2, 216);
          g.font = "bold 34px Arial"; g.fillText("HARVESTS", w / 2, 258);
          g.font = "22px Arial"; g.fillStyle = "#bbf7d0";
          g.fillText("Fresh • Fast • Bengaluru", w / 2, 292);
        });
        const brandMat = new THREE.MeshStandardMaterial({ map: brandTex, roughness: 0.55 });
        const boxGreen = M(0x15803d, 0.55);
        const deliveryBox = new THREE.Mesh(
          new THREE.BoxGeometry(0.72, 0.78, 0.78),
          [boxGreen, boxGreen, boxGreen, boxGreen, brandMat, brandMat],
        );
        add(scooter, deliveryBox, -1.24, 1.54, 0);
        box(scooter, 0.78, 0.09, 0.84, M(0x14532d, 0.6), -1.24, 1.97, 0); // lid
        box(scooter, 0.05, 0.1, 0.5, M(0xfacc15, 0.4, 0, { emissive: 0xeab308, emissiveIntensity: 0.35 }), -1.62, 1.3, 0, false);

        /* ---------------- human rider ---------------- */
        const rider = new THREE.Group();
        hero.add(rider);
        const skin = M(0x8a5a3b, 0.62);
        const jacket = M(0x166534, 0.82);
        const jacketDark = M(0x14532d, 0.85);
        const trousers = M(0x27324a, 0.88);
        const shoeMat = M(0xe8e6df, 0.7);
        const gloveMat = M(0x22262c, 0.85);

        // Torso leaning into the ride, with reflective stripe + zipper
        const hips = V(-0.34, 1.32, 0);
        const shoulders = V(-0.02, 1.86, 0);
        const torso = limb(rider, hips, shoulders, 0.265, jacket);
        torso.scale.z = 0.82;
        ball(rider, 0.24, trousers, hips.x, hips.y - 0.04, 0, 1.05, 0.85, 1.05); // pelvis
        const stripe = add(rider, new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.028, 8, 24), M(0xd9f99d, 0.4, 0, { emissive: 0xa3e635, emissiveIntensity: 0.35 })), -0.2, 1.56, 0, false);
        stripe.rotation.x = Math.PI / 2;
        stripe.rotation.y = 0.5;
        stripe.scale.set(1, 0.82, 1);
        limb(rider, V(0.06, 1.82, 0), V(-0.24, 1.36, 0), 0.022, jacketDark); // zipper line
        ball(rider, 0.16, jacket, shoulders.x, shoulders.y + 0.02, 0.24, 1, 0.9, 1); // shoulder pads
        ball(rider, 0.16, jacket, shoulders.x, shoulders.y + 0.02, -0.24, 1, 0.9, 1);
        cyl(rider, 0.085, 0.1, 0.16, skin, 0.06, 1.98, 0, 14); // neck

        // Head: face, nose, ears — under an open-face helmet with visor
        const head = new THREE.Group();
        head.position.set(0.12, 2.16, 0);
        rider.add(head);
        ball(head, 0.185, skin, 0.015, -0.015, 0, 0.94, 1.08, 0.9); // face
        ball(head, 0.045, skin, 0.185, -0.03, 0, 1.15, 0.8, 0.8); // nose
        ball(head, 0.05, skin, -0.02, -0.01, 0.165, 0.7, 1, 0.45); // ears
        ball(head, 0.05, skin, -0.02, -0.01, -0.165, 0.7, 1, 0.45);
        ball(head, 0.028, M(0x1a120c, 0.35), 0.155, 0.035, 0.072, 0.7, 1, 1).castShadow = false; // eyes
        ball(head, 0.028, M(0x1a120c, 0.35), 0.155, 0.035, -0.072, 0.7, 1, 1).castShadow = false;
        const beard = ball(head, 0.15, M(0x241a12, 0.95), 0.07, -0.13, 0, 0.95, 0.72, 0.92);
        beard.castShadow = false;
        const helmetMat = M(0xf59e0b, 0.24, 0.25); // glossy amber helmet
        const shell = ball(head, 0.235, helmetMat, -0.035, 0.075, 0, 1.08, 0.98, 1.02);
        shell.scale.y = 1.0;
        const shellCut = ball(head, 0.21, skin, 0.09, -0.06, 0, 0.9, 0.95, 0.88); // re-expose face
        shellCut.castShadow = false;
        ball(head, 0.045, skin, 0.2, -0.045, 0, 1.1, 0.75, 0.75).castShadow = false; // nose again over cut
        const visor = ball(head, 0.2, M(0x1e293b, 0.12, 0.5, { transparent: true, opacity: 0.62 }), 0.13, 0.1, 0, 0.82, 0.62, 1.04);
        visor.castShadow = false;
        const strap = add(head, new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 8, 24), blackPlastic), 0, -0.1, 0, false);
        strap.rotation.y = Math.PI / 2;
        box(head, 0.3, 0.045, 0.1, M(0xffffff, 0.4), -0.05, 0.27, 0, false); // helmet stripe

        // Arms: shoulder → elbow → glove on the grip (both sides)
        const armGroups: THREE_NS.Group[] = [];
        [1, -1].forEach((s) => {
          const arm = new THREE.Group();
          rider.add(arm);
          armGroups.push(arm);
          const sh = V(-0.02, 1.86, s * 0.27);
          const el = V(0.24, 1.5, s * 0.44);
          const hand = V(0.52, 1.64, s * 0.37);
          limb(arm, sh, el, 0.105, jacket); // upper arm sleeve
          ball(arm, 0.1, jacket, el.x, el.y, el.z); // elbow
          limb(arm, el, hand, 0.082, jacketDark); // forearm
          ball(arm, 0.085, gloveMat, hand.x, hand.y, hand.z, 1.25, 0.85, 1); // glove on grip
          limb(arm, V(0.5, 1.6, s * 0.33), V(0.58, 1.58, s * 0.4), 0.032, gloveMat); // fingers wrap
        });
        // Legs: hip → knee → ankle on floorboard, shoes pointing forward
        [1, -1].forEach((s) => {
          const hip = V(-0.3, 1.26, s * 0.17);
          const knee = V(0.3, 1.04, s * 0.33);
          const ankle = V(0.24, 0.58, s * 0.3);
          limb(rider, hip, knee, 0.135, trousers); // thigh
          ball(rider, 0.125, trousers, knee.x, knee.y, knee.z); // knee
          limb(rider, knee, ankle, 0.1, trousers); // shin
          const shoe = box(rider, 0.34, 0.1, 0.14, shoeMat, 0.36, 0.56, s * 0.3);
          shoe.rotation.z = -0.05;
          box(rider, 0.36, 0.045, 0.15, M(0x374151, 0.85), 0.36, 0.5, s * 0.3, false); // sole
          box(rider, 0.2, 0.05, 0.145, M(0x16a34a, 0.7), 0.4, 0.62, s * 0.3, false); // shoe accent
        });

        hero.position.set(-0.15, 0, 0.55);
        hero.rotation.y = -0.04;

        /* ---------------- sizing / camera framing ---------------- */
        const frame = () => {
          if (!mount.current) return;
          const w = mount.current.clientWidth, h = Math.max(mount.current.clientHeight, 1);
          camera.aspect = w / h;
          camera.fov = camera.aspect < 0.9 ? 56 : camera.aspect < 1.4 ? 48 : 42;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        };
        frame();
        window.addEventListener("resize", frame);

        /* ---------------- animation ---------------- */
        const SPEED = 7.2; // world scroll speed (m/s feel)
        let visible = true;
        let onScreen = true;
        const io = new IntersectionObserver((entries) => { onScreen = entries[0]?.isIntersecting ?? true; }, { threshold: 0.05 });
        io.observe(el);
        const onVis = () => { visible = document.visibilityState === "visible"; };
        document.addEventListener("visibilitychange", onVis);

        const clock = new THREE.Clock();
        let elapsed = 0;
        const renderFrame = (t: number, dt: number) => {
          if (!reduced) {
            elapsed += dt;
            segments.forEach((seg) => {
              seg.position.x -= SPEED * dt;
              if (seg.position.x <= -SEG) seg.position.x += SEG * 2;
            });
            clouds.position.x = -((elapsed * 0.55) % 17);
            const spin = (SPEED / 0.345) * dt;
            wheelF.rotation.z -= spin;
            wheelR.rotation.z -= spin;
            // engine vibration + road bob + gentle lean through the street
            hero.position.y = Math.abs(Math.sin(elapsed * 11)) * 0.022 + Math.sin(elapsed * 23) * 0.006;
            hero.rotation.z = Math.sin(elapsed * 0.9) * 0.018;
            hero.rotation.x = Math.sin(elapsed * 0.65) * 0.022;
            // rider life: breathing, head checks, arm micro-movement
            rider.position.y = Math.sin(elapsed * 2.1) * 0.012;
            torso.scale.x = 1 + Math.sin(elapsed * 2.1) * 0.015;
            head.rotation.y = Math.sin(elapsed * 0.55) * 0.34;
            head.rotation.z = Math.sin(elapsed * 1.7) * 0.03;
            armGroups.forEach((arm, i) => { arm.rotation.z = Math.sin(elapsed * 11 + i * 1.7) * 0.006; });
            glow.scale.setScalar(1 + Math.sin(elapsed * 9) * 0.08);
            // cinematic tracking camera: slow dolly + drift, always on rider
            camera.position.x = 3.65 + Math.sin(elapsed * 0.32) * 0.45;
            camera.position.y = 1.95 + Math.sin(elapsed * 0.45) * 0.14;
            camera.position.z = 5.9 + Math.cos(elapsed * 0.26) * 0.3;
          }
          camera.lookAt(-0.25, 1.18, 0.35);
          renderer.render(scene, camera);
          void t;
        };

        if (reduced) {
          renderFrame(0, 0); // one calm static frame
        } else {
          const tick = () => {
            if (disposed) return;
            raf = requestAnimationFrame(tick);
            const dt = Math.min(clock.getDelta(), 0.05);
            if (!visible || !onScreen) return; // pause offscreen / hidden tab
            renderFrame(clock.elapsedTime, dt);
          };
          tick();
        }

        cleanup = () => {
          window.removeEventListener("resize", frame);
          document.removeEventListener("visibilitychange", onVis);
          io.disconnect();
          cancelAnimationFrame(raf);
          scene.traverse((obj) => {
            const mesh = obj as THREE_NS.Mesh;
            if (mesh.geometry) mesh.geometry.dispose();
            const mat = mesh.material as THREE_NS.Material | THREE_NS.Material[] | undefined;
            if (Array.isArray(mat)) mat.forEach((m) => { (m as THREE_NS.MeshStandardMaterial).map?.dispose(); m.dispose(); });
            else if (mat) { (mat as THREE_NS.MeshStandardMaterial).map?.dispose(); mat.dispose(); }
          });
          renderer.dispose();
          if (renderer.domElement.parentElement === el) el.removeChild(renderer.domElement);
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
