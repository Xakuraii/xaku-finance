import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { useTheme } from "@/lib/theme-context";

/**
 * Ambient 3D financial growth bars, golden trend arc, and minted coin sculpture
 * rendered behind the landing hero with safe WebGL/reduced-motion fallbacks.
 */
export const HeroThreeCanvas: React.FC = () => {
  const hostRef = useRef<HTMLDivElement>(null);
  const { resolvedTheme } = useTheme();
  const themeRef = useRef(resolvedTheme);
  const sceneRefs = useRef<{
    barMats: THREE.MeshStandardMaterial[];
    barEdgeMats: THREE.LineBasicMaterial[];
    trendMat?: THREE.MeshStandardMaterial;
    coinMat?: THREE.MeshStandardMaterial;
    rimMat?: THREE.MeshStandardMaterial;
    coreRingMat?: THREE.MeshBasicMaterial;
    gridMat?: THREE.LineBasicMaterial;
    particlesMat?: THREE.PointsMaterial;
  }>({ barMats: [], barEdgeMats: [] });

  themeRef.current = resolvedTheme;

  useEffect(() => {
    const isDark = resolvedTheme === "dark";
    const refs = sceneRefs.current;

    refs.barMats.forEach((mat, idx) => {
      const isPeak = idx >= refs.barMats.length - 2;
      if (isPeak) {
        mat.color.setHex(isDark ? 0xf0b90b : 0xb58900);
        mat.emissive.setHex(isDark ? 0x6b5000 : 0x4b3800);
        mat.opacity = isDark ? 0.88 : 0.72;
      } else {
        mat.color.setHex(isDark ? 0x10b981 : 0x059669);
        mat.emissive.setHex(isDark ? 0x064e3b : 0x042f2e);
        mat.opacity = isDark ? 0.62 : 0.48;
      }
    });

    refs.barEdgeMats.forEach((mat, idx) => {
      const isPeak = idx >= refs.barEdgeMats.length - 2;
      mat.color.setHex(isPeak ? (isDark ? 0xfde68a : 0x92400e) : isDark ? 0x34d399 : 0x047857);
      mat.opacity = isDark ? 0.52 : 0.42;
    });

    if (refs.trendMat) {
      refs.trendMat.color.setHex(isDark ? 0xf5c52b : 0xa16207);
      refs.trendMat.emissive.setHex(isDark ? 0x854d0e : 0x422006);
      refs.trendMat.opacity = isDark ? 0.92 : 0.78;
    }
    if (refs.coinMat) {
      refs.coinMat.color.setHex(isDark ? 0xf0b90b : 0xeab308);
      refs.coinMat.emissive.setHex(isDark ? 0x713f12 : 0x78350f);
      refs.coinMat.emissiveIntensity = isDark ? 0.4 : 0.3;
      refs.coinMat.metalness = isDark ? 0.78 : 0.48;
      refs.coinMat.roughness = isDark ? 0.22 : 0.28;
    }
    if (refs.rimMat) {
      refs.rimMat.color.setHex(isDark ? 0xfef08a : 0xfde047);
      refs.rimMat.emissive.setHex(isDark ? 0xa16207 : 0x854d0e);
      refs.rimMat.emissiveIntensity = isDark ? 0.45 : 0.35;
      refs.rimMat.metalness = isDark ? 0.85 : 0.52;
      refs.rimMat.roughness = isDark ? 0.2 : 0.24;
    }
    if (refs.coreRingMat) {
      refs.coreRingMat.color.setHex(isDark ? 0xf0b90b : 0x8a6508);
      refs.coreRingMat.opacity = isDark ? 0.3 : 0.24;
    }
    if (refs.gridMat) {
      refs.gridMat.color.setHex(isDark ? 0x6b7280 : 0x9ca3af);
      refs.gridMat.opacity = isDark ? 0.2 : 0.22;
    }
    if (refs.particlesMat) {
      refs.particlesMat.color.setHex(isDark ? 0xf0b90b : 0xa16207);
      refs.particlesMat.opacity = isDark ? 0.5 : 0.34;
    }
  }, [resolvedTheme]);

  useEffect(() => {
    const container = hostRef.current;
    if (!container || typeof window === "undefined") return;

    const hasWebGL = (() => {
      try {
        const probe = document.createElement("canvas");
        return Boolean(
          window.WebGLRenderingContext &&
            (probe.getContext("webgl2") || probe.getContext("webgl"))
        );
      } catch {
        return false;
      }
    })();

    if (!hasWebGL) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 100);
    camera.position.set(0.2, 1.55, 7.6);
    camera.lookAt(0, 1.05, 0);

    const ambientLight = new THREE.AmbientLight(0xffffff, 1.2);
    const keyLight = new THREE.DirectionalLight(0xfff4d4, 2.2);
    keyLight.position.set(4.5, 6.5, 5.2);
    const rimLight = new THREE.DirectionalLight(0x34d399, 1.15);
    rimLight.position.set(-4.0, 2.5, -3.5);
    scene.add(ambientLight, keyLight, rimLight);

    const isDarkInit = themeRef.current === "dark";
    const rig = new THREE.Group();
    rig.position.set(0, -0.45, 0);
    rig.rotation.y = -0.32;
    scene.add(rig);

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];

    // Subtle financial ledger base platform ring + radial grid lines
    const baseRingGeo = new THREE.RingGeometry(2.05, 2.08, 72);
    baseRingGeo.rotateX(-Math.PI / 2);
    const coreRingMat = new THREE.MeshBasicMaterial({
      color: isDarkInit ? 0xf0b90b : 0x8a6508,
      transparent: true,
      opacity: isDarkInit ? 0.3 : 0.24,
      side: THREE.DoubleSide,
    });
    const baseRing = new THREE.Mesh(baseRingGeo, coreRingMat);
    baseRing.position.y = -0.02;
    rig.add(baseRing);
    geometries.push(baseRingGeo);
    materials.push(coreRingMat);

    // Subtle wireframe floor axes
    const gridPts: number[] = [];
    for (let i = -2; i <= 2; i++) {
      gridPts.push(-2.0, 0, i * 0.55, 2.0, 0, i * 0.55);
    }
    const gridGeo = new THREE.BufferGeometry();
    gridGeo.setAttribute("position", new THREE.Float32BufferAttribute(gridPts, 3));
    const gridMat = new THREE.LineBasicMaterial({
      color: isDarkInit ? 0x6b7280 : 0x9ca3af,
      transparent: true,
      opacity: isDarkInit ? 0.2 : 0.22,
    });
    rig.add(new THREE.LineSegments(gridGeo, gridMat));
    geometries.push(gridGeo);
    materials.push(gridMat);

    // 6 Ascending Financial Growth Bars
    const barHeights = [0.75, 1.18, 0.96, 1.56, 1.98, 2.48];
    const barMeshes: THREE.Mesh[] = [];
    const barMats: THREE.MeshStandardMaterial[] = [];
    const barEdgeMats: THREE.LineBasicMaterial[] = [];
    const peakVectors: THREE.Vector3[] = [];

    barHeights.forEach((h, idx) => {
      const x = (idx - 2.5) * 0.56;
      const z = Math.sin(idx * 0.45) * 0.12;
      const isPeak = idx >= barHeights.length - 2;

      const geo = new THREE.BoxGeometry(0.34, h, 0.34);
      geo.translate(0, h / 2, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: isPeak ? (isDarkInit ? 0xf0b90b : 0xb58900) : isDarkInit ? 0x10b981 : 0x059669,
        emissive: isPeak ? (isDarkInit ? 0x6b5000 : 0x4b3800) : isDarkInit ? 0x064e3b : 0x042f2e,
        emissiveIntensity: 0.45,
        metalness: 0.48,
        roughness: 0.34,
        transparent: true,
        opacity: isPeak ? (isDarkInit ? 0.88 : 0.72) : isDarkInit ? 0.62 : 0.48,
      });

      const bar = new THREE.Mesh(geo, mat);
      bar.position.set(x, 0, z);

      const edgesGeo = new THREE.EdgesGeometry(geo);
      const edgesMat = new THREE.LineBasicMaterial({
        color: isPeak ? (isDarkInit ? 0xfde68a : 0x92400e) : isDarkInit ? 0x34d399 : 0x047857,
        transparent: true,
        opacity: isDarkInit ? 0.52 : 0.42,
      });
      bar.add(new THREE.LineSegments(edgesGeo, edgesMat));

      rig.add(bar);
      barMeshes.push(bar);
      barMats.push(mat);
      barEdgeMats.push(edgesMat);
      geometries.push(geo, edgesGeo);
      materials.push(mat, edgesMat);

      peakVectors.push(new THREE.Vector3(x, h + 0.24, z + 0.22));
    });

    // Smooth Ascending Financial Trend Curve Tube
    const curve = new THREE.CatmullRomCurve3(peakVectors);
    const tubeGeo = new THREE.TubeGeometry(curve, 64, 0.036, 12, false);
    const trendMat = new THREE.MeshStandardMaterial({
      color: isDarkInit ? 0xf5c52b : 0xa16207,
      emissive: isDarkInit ? 0x854d0e : 0x422006,
      emissiveIntensity: 0.55,
      metalness: 0.68,
      roughness: 0.25,
      transparent: true,
      opacity: isDarkInit ? 0.92 : 0.78,
    });
    const trendMesh = new THREE.Mesh(tubeGeo, trendMat);
    rig.add(trendMesh);
    geometries.push(tubeGeo);
    materials.push(trendMat);

    // Levitating Minted 3D Gold Coin above highest bar
    const coinGroup = new THREE.Group();
    coinGroup.position.set(1.36, 3.06, 0.14);
    rig.add(coinGroup);

    const coinDiscGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.08, 40);
    coinDiscGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshStandardMaterial({
      color: isDarkInit ? 0xf0b90b : 0xeab308,
      emissive: isDarkInit ? 0x713f12 : 0x78350f,
      emissiveIntensity: isDarkInit ? 0.4 : 0.3,
      metalness: isDarkInit ? 0.78 : 0.48,
      roughness: isDarkInit ? 0.22 : 0.28,
    });
    coinGroup.add(new THREE.Mesh(coinDiscGeo, coinMat));
    geometries.push(coinDiscGeo);
    materials.push(coinMat);

    const coinRimGeo = new THREE.TorusGeometry(0.41, 0.035, 16, 48);
    const rimMat = new THREE.MeshStandardMaterial({
      color: isDarkInit ? 0xfef08a : 0xfde047,
      emissive: isDarkInit ? 0xa16207 : 0x854d0e,
      emissiveIntensity: isDarkInit ? 0.45 : 0.35,
      metalness: isDarkInit ? 0.85 : 0.52,
      roughness: isDarkInit ? 0.2 : 0.24,
    });
    coinGroup.add(new THREE.Mesh(coinRimGeo, rimMat));
    geometries.push(coinRimGeo);
    materials.push(rimMat);

    // Inner hexagonal currency emblem stamped on both coin faces
    const emblemGeo = new THREE.RingGeometry(0.16, 0.21, 6);
    const emblemFront = new THREE.Mesh(emblemGeo, rimMat);
    emblemFront.position.z = 0.043;
    const emblemBack = new THREE.Mesh(emblemGeo, rimMat);
    emblemBack.position.z = -0.043;
    emblemBack.rotation.y = Math.PI;
    coinGroup.add(emblemFront, emblemBack);
    geometries.push(emblemGeo);

    // Ambient rising golden currency nodes
    const particleCount = 140;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const r = 1.4 + Math.random() * 2.4;
      const theta = Math.random() * Math.PI * 2;
      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = Math.random() * 3.8;
      positions[i * 3 + 2] = Math.sin(theta) * r * 0.75;
    }
    const ptsGeo = new THREE.BufferGeometry();
    ptsGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const particlesMat = new THREE.PointsMaterial({
      color: isDarkInit ? 0xf0b90b : 0xa16207,
      size: 0.036,
      transparent: true,
      opacity: isDarkInit ? 0.5 : 0.34,
      sizeAttenuation: true,
    });
    const particles = new THREE.Points(ptsGeo, particlesMat);
    rig.add(particles);
    geometries.push(ptsGeo);
    materials.push(particlesMat);

    sceneRefs.current = {
      barMats,
      barEdgeMats,
      trendMat,
      coinMat,
      rimMat,
      coreRingMat,
      gridMat,
      particlesMat,
    };

    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;

    const onPointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      const ny = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
      targetX = nx * 0.22;
      targetY = ny * 0.14;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const updateLayout = (w: number, h: number) => {
      const safeW = Math.max(w, 1);
      const safeH = Math.max(h, 1);
      camera.aspect = safeW / safeH;
      camera.updateProjectionMatrix();
      renderer.setSize(safeW, safeH, false);
      camera.lookAt(0, 1.1, 0);
      rig.position.set(0, -0.45, 0);
      rig.scale.setScalar(safeW < 380 ? 0.78 : safeW < 520 ? 0.9 : 1.0);
    };
    updateLayout(width, height);

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver((entries) => {
            for (const entry of entries) {
              updateLayout(entry.contentRect.width, entry.contentRect.height);
            }
          })
        : null;
    observer?.observe(container);

    const reducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let rafId = 0;
    let elapsed = 0;
    let prevTime = performance.now();

    const renderFrame = (now: number) => {
      const delta = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;
      elapsed += delta;

      currentX += (targetX - currentX) * Math.min(1, delta * 4);
      currentY += (targetY - currentY) * Math.min(1, delta * 4);

      // Continuous financial sculpture animation loop
      coinGroup.rotation.y = elapsed * 0.72;
      coinGroup.position.y = 3.02 + Math.sin(elapsed * 1.65) * 0.11;

      barMeshes.forEach((bar, idx) => {
        bar.scale.y = 1 + Math.sin(elapsed * 1.4 - idx * 0.55) * 0.045;
      });

      particles.rotation.y = elapsed * 0.05;
      rig.rotation.y = -0.34 + currentX;
      rig.rotation.x = -currentY * 0.45;

      renderer.render(scene, camera);

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    if (reducedMotion) {
      renderer.render(scene, camera);
    } else {
      rafId = window.requestAnimationFrame(renderFrame);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("pointermove", onPointerMove);
      observer?.disconnect();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none relative h-full w-full overflow-hidden"
    >
      <div
        className="absolute inset-0 m-auto h-[340px] w-[340px] rounded-full opacity-30 blur-3xl dark:opacity-25"
        style={{
          background:
            "radial-gradient(circle, rgba(240,185,11,0.32) 0%, rgba(16,185,129,0.12) 48%, transparent 74%)",
        }}
      />
    </div>
  );
};
