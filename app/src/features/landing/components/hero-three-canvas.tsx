import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { useTheme } from "@/lib/theme-context";

/**
 * Ambient 3D Three.js architectural ledger constellation behind the landing hero.
 * Degrades cleanly in reduced-motion or headless/non-WebGL environments (e.g. JSDOM).
 */
export const HeroThreeCanvas: React.FC = () => {
  const hostRef = useRef<HTMLDivElement>(null);
  const { resolvedTheme } = useTheme();
  const themeRef = useRef(resolvedTheme);
  const materialsRef = useRef<{
    primaryRing?: THREE.MeshBasicMaterial;
    secondaryRing?: THREE.MeshBasicMaterial;
    outerRing?: THREE.MeshBasicMaterial;
    coreWire?: THREE.MeshBasicMaterial;
    particles?: THREE.PointsMaterial;
  }>({});

  themeRef.current = resolvedTheme;

  useEffect(() => {
    const isDark = resolvedTheme === "dark";
    const mats = materialsRef.current;
    if (mats.primaryRing) {
      mats.primaryRing.color.setHex(isDark ? 0xf0b90b : 0xb58900);
      mats.primaryRing.opacity = isDark ? 0.42 : 0.34;
    }
    if (mats.secondaryRing) {
      mats.secondaryRing.color.setHex(isDark ? 0x34d399 : 0x059669);
      mats.secondaryRing.opacity = isDark ? 0.24 : 0.22;
    }
    if (mats.outerRing) {
      mats.outerRing.color.setHex(isDark ? 0x9ca3af : 0x6b7280);
      mats.outerRing.opacity = isDark ? 0.18 : 0.18;
    }
    if (mats.coreWire) {
      mats.coreWire.color.setHex(isDark ? 0xf5c52b : 0x8a6508);
      mats.coreWire.opacity = isDark ? 0.28 : 0.22;
    }
    if (mats.particles) {
      mats.particles.color.setHex(isDark ? 0xf0b90b : 0xa16207);
      mats.particles.opacity = isDark ? 0.48 : 0.32;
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
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.15, 7.2);

    const isDarkInit = themeRef.current === "dark";
    const rig = new THREE.Group();
    rig.position.set(1.9, 0.05, 0);
    scene.add(rig);

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];

    // Primary orbital gold ring
    const ringGeo1 = new THREE.TorusGeometry(2.05, 0.018, 16, 120);
    const ringMat1 = new THREE.MeshBasicMaterial({
      color: isDarkInit ? 0xf0b90b : 0xb58900,
      transparent: true,
      opacity: isDarkInit ? 0.42 : 0.34,
    });
    const ring1 = new THREE.Mesh(ringGeo1, ringMat1);
    ring1.rotation.set(Math.PI * 0.32, Math.PI * 0.12, 0);
    rig.add(ring1);
    geometries.push(ringGeo1);
    materials.push(ringMat1);

    // Secondary tilted emerald ring
    const ringGeo2 = new THREE.TorusGeometry(1.52, 0.014, 16, 100);
    const ringMat2 = new THREE.MeshBasicMaterial({
      color: isDarkInit ? 0x34d399 : 0x059669,
      transparent: true,
      opacity: isDarkInit ? 0.24 : 0.22,
    });
    const ring2 = new THREE.Mesh(ringGeo2, ringMat2);
    ring2.rotation.set(-Math.PI * 0.25, Math.PI * 0.4, 0.3);
    rig.add(ring2);
    geometries.push(ringGeo2);
    materials.push(ringMat2);

    // Outer architectural orbit
    const ringGeo3 = new THREE.TorusGeometry(2.68, 0.01, 12, 128);
    const ringMat3 = new THREE.MeshBasicMaterial({
      color: isDarkInit ? 0x9ca3af : 0x6b7280,
      transparent: true,
      opacity: isDarkInit ? 0.18 : 0.18,
    });
    const ring3 = new THREE.Mesh(ringGeo3, ringMat3);
    ring3.rotation.set(Math.PI * 0.48, -Math.PI * 0.18, 0.2);
    rig.add(ring3);
    geometries.push(ringGeo3);
    materials.push(ringMat3);

    // Inner faceted ledger polyhedron
    const coreGeo = new THREE.IcosahedronGeometry(0.95, 1);
    const coreMat = new THREE.MeshBasicMaterial({
      color: isDarkInit ? 0xf5c52b : 0x8a6508,
      wireframe: true,
      transparent: true,
      opacity: isDarkInit ? 0.28 : 0.22,
    });
    const core = new THREE.Mesh(coreGeo, coreMat);
    rig.add(core);
    geometries.push(coreGeo);
    materials.push(coreMat);

    // Ambient orbital ledger nodes
    const particleCount = 180;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const r = 1.8 + Math.random() * 2.9;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta) * 0.72;
      positions[i * 3 + 2] = r * Math.cos(phi);
    }
    const ptsGeo = new THREE.BufferGeometry();
    ptsGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const ptsMat = new THREE.PointsMaterial({
      color: isDarkInit ? 0xf0b90b : 0xa16207,
      size: 0.036,
      transparent: true,
      opacity: isDarkInit ? 0.48 : 0.32,
      sizeAttenuation: true,
    });
    const particles = new THREE.Points(ptsGeo, ptsMat);
    rig.add(particles);
    geometries.push(ptsGeo);
    materials.push(ptsMat);

    materialsRef.current = {
      primaryRing: ringMat1,
      secondaryRing: ringMat2,
      outerRing: ringMat3,
      coreWire: coreMat,
      particles: ptsMat,
    };

    // Subtle pointer parallax
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;

    const onPointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      const ny = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
      targetX = nx * 0.25;
      targetY = ny * 0.18;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    const updateLayout = (w: number, h: number) => {
      const safeW = Math.max(w, 1);
      const safeH = Math.max(h, 1);
      camera.aspect = safeW / safeH;
      camera.updateProjectionMatrix();
      renderer.setSize(safeW, safeH, false);
      rig.position.x = safeW < 768 ? 0.35 : 1.9;
      rig.scale.setScalar(safeW < 768 ? 0.72 : 1);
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
    let prevTime = performance.now();

    const renderFrame = (now: number) => {
      const delta = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;

      currentX += (targetX - currentX) * Math.min(1, delta * 4);
      currentY += (targetY - currentY) * Math.min(1, delta * 4);

      ring1.rotation.z += delta * 0.16;
      ring2.rotation.x -= delta * 0.12;
      ring3.rotation.y += delta * 0.08;
      core.rotation.y += delta * 0.18;
      core.rotation.x += delta * 0.07;
      particles.rotation.y -= delta * 0.045;

      rig.rotation.y = currentX;
      rig.rotation.x = -currentY;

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
      className="pointer-events-none absolute inset-0 overflow-hidden"
    >
      <div
        className="absolute -right-24 -top-24 h-[480px] w-[480px] rounded-full opacity-25 blur-3xl dark:opacity-20"
        style={{
          background:
            "radial-gradient(circle, rgba(240,185,11,0.34) 0%, rgba(16,185,129,0.08) 52%, transparent 74%)",
        }}
      />
    </div>
  );
};
