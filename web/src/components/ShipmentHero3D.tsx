"use client";

import { useEffect, useRef, useState } from "react";

interface ShipmentHero3DProps {
  variant?: "vessel" | "monolith";
  className?: string;
}

/**
 * Real-time interactive 3D viewport powered by Three.js + Blender 5.3 exported GLBs.
 * - Loads /models/shipment-vessel.glb (385 KB) or /models/token-monolith.glb (107 KB)
 * - Independently animates gimbal ruler rings, vessel buoyancy, glowing core, and wake shards
 * - Supports drag-to-orbit (scroll-safe: zoom disabled) and subtle pointer parallax
 * - Adapts studio rim lighting automatically across Light (#f6f3ea) and Dark (#171426) themes
 * - Falls back seamlessly to transparent Blender 5.3 studio PNGs during load, without WebGL, or under prefers-reduced-motion
 */
export function ShipmentHero3D({ variant = "vessel", className = "" }: ShipmentHero3DProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [dark, setDark] = useState(false);
  const [ready, setReady] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);

  const glbUrl = variant === "vessel" ? "/models/shipment-vessel.glb" : "/models/token-monolith.glb";
  const fallbackSrc =
    variant === "vessel"
      ? dark
        ? "/assets/vessel-hero-dark.png"
        : "/assets/vessel-hero-light.png"
      : "/assets/token-hero-dark.png";

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
    const obs = new MutationObserver(() => {
      setDark(document.documentElement.classList.contains("dark"));
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = mq.matches;

    let disposed = false;
    let raf = 0;
    let cleanupFn: (() => void) | null = null;

    async function init() {
      try {
        const [THREE, { GLTFLoader }, { OrbitControls }] = await Promise.all([
          import("three"),
          import("three/examples/jsm/loaders/GLTFLoader.js"),
          import("three/examples/jsm/controls/OrbitControls.js"),
        ]);
        if (disposed || !container) return;

        const width = Math.max(container.clientWidth, 280);
        const height = Math.max(container.clientHeight, 220);

        const renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height);
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.15;
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.domElement.style.display = "block";
        renderer.domElement.style.width = "100%";
        renderer.domElement.style.height = "100%";
        renderer.domElement.style.cursor = "grab";
        renderer.domElement.setAttribute("aria-label", variant === "vessel" ? "Interactive 3D Shipment AI vessel" : "Interactive 3D token monolith");
        container.appendChild(renderer.domElement);

        const scene = new THREE.Scene();

        const camera = new THREE.PerspectiveCamera(
          variant === "vessel" ? 36 : 38,
          width / height,
          0.1,
          100,
        );
        if (variant === "vessel") {
          camera.position.set(7.35, 3.1, 7.05);
        } else {
          camera.position.set(3.9, 1.35, 4.95);
        }

        const controls = new OrbitControls(camera, renderer.domElement);
        controls.enableZoom = false;
        controls.enablePan = false;
        controls.enableDamping = true;
        controls.dampingFactor = 0.06;
        controls.autoRotate = !reduced;
        controls.autoRotateSpeed = variant === "vessel" ? 0.45 : 0.75;
        controls.target.set(0, variant === "vessel" ? 0.85 : -0.18, 0);
        controls.update();

        // Studio 4-point rig synced to brand palette (zero amber)
        const ambient = new THREE.AmbientLight(0xf6f3ea, 0.85);
        scene.add(ambient);

        const hemi = new THREE.HemisphereLight(0xf6f3ea, 0x24235a, 0.9);
        scene.add(hemi);

        const rimTeal = new THREE.DirectionalLight(0x3bb0c4, 3.2);
        rimTeal.position.set(-5.5, 4.0, -3.5);
        scene.add(rimTeal);

        const rimPurple = new THREE.DirectionalLight(0xb67ce0, 2.6);
        rimPurple.position.set(5.2, 2.4, -3.0);
        scene.add(rimPurple);

        const keyLight = new THREE.DirectionalLight(0xf6f3ea, 2.4);
        keyLight.position.set(4.0, 5.5, 4.8);
        scene.add(keyLight);

        const blueFill = new THREE.DirectionalLight(0x6fa3f2, 1.1);
        blueFill.position.set(-3.5, -1.5, 3.8);
        scene.add(blueFill);

        function applyThemeLighting(isDark: boolean) {
          if (isDark) {
            ambient.intensity = 0.55;
            hemi.intensity = 0.75;
            keyLight.intensity = 2.0;
            rimTeal.intensity = 3.6;
            rimPurple.intensity = 3.0;
            blueFill.intensity = 1.4;
            renderer.toneMappingExposure = 1.22;
          } else {
            ambient.intensity = 1.1;
            hemi.intensity = 1.15;
            keyLight.intensity = 2.8;
            rimTeal.intensity = 2.6;
            rimPurple.intensity = 2.1;
            blueFill.intensity = 1.2;
            renderer.toneMappingExposure = 1.12;
          }
        }
        applyThemeLighting(document.documentElement.classList.contains("dark"));

        const themeObs = new MutationObserver(() => {
          applyThemeLighting(document.documentElement.classList.contains("dark"));
          if (reduced) renderer.render(scene, camera);
        });
        themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

        const loader = new GLTFLoader();
        const gltf = await loader.loadAsync(glbUrl);
        if (disposed) {
          renderer.dispose();
          return;
        }

        const root = gltf.scene;
        // Center vertically & slightly scale monolith
        if (variant === "monolith") {
          root.scale.setScalar(1.02);
        }
        scene.add(root);

        // Find named Blender sub-groups for independent live motion
        const gimbalOuter = root.getObjectByName("Gimbal_Outer");
        const gimbalInner = root.getObjectByName("Gimbal_Inner");
        const vesselBody = root.getObjectByName("Vessel_Body");
        const coreGroup = root.getObjectByName("Core_Group");
        const wakeShards = root.getObjectByName("Wake_Shards");
        const baseVesselY = vesselBody?.position.y ?? 0;
        const baseRootY = root.position.y;
        const baseOuterRotZ = gimbalOuter?.rotation.z ?? 0;
        const baseInnerRotZ = gimbalInner?.rotation.z ?? 0;

        // Subtle pointer-coupled tilt
        let pointerX = 0;
        let pointerY = 0;
        let smoothX = 0;
        let smoothY = 0;

        const onPointerMove = (e: PointerEvent) => {
          const rect = container.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) return;
          pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
          pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
        };
        const onPointerDown = () => {
          renderer.domElement.style.cursor = "grabbing";
        };
        const onPointerUp = () => {
          renderer.domElement.style.cursor = "grab";
        };
        container.addEventListener("pointermove", onPointerMove, { passive: true });
        renderer.domElement.addEventListener("pointerdown", onPointerDown);
        window.addEventListener("pointerup", onPointerUp);

        const ro = new ResizeObserver(() => {
          if (!container || disposed) return;
          const w = Math.max(container.clientWidth, 1);
          const h = Math.max(container.clientHeight, 1);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
          if (reduced) renderer.render(scene, camera);
        });
        ro.observe(container);

        const onReducedChange = (e: MediaQueryListEvent) => {
          reduced = e.matches;
          controls.autoRotate = !reduced;
          if (!reduced) {
            window.cancelAnimationFrame(raf);
            raf = window.requestAnimationFrame(animate);
          }
        };
        mq.addEventListener("change", onReducedChange);

        const clock = new THREE.Clock();
        const animate = () => {
          if (disposed) return;
          const t = clock.getElapsedTime();

          smoothX += (pointerX - smoothX) * 0.04;
          smoothY += (pointerY - smoothY) * 0.04;

          if (!reduced) {
            if (variant === "vessel") {
              if (vesselBody) {
                vesselBody.position.y = baseVesselY + Math.sin(t * 0.9) * 0.075;
                vesselBody.rotation.z = Math.sin(t * 0.65) * 0.025 + smoothX * 0.03;
                vesselBody.rotation.x = Math.cos(t * 0.55) * 0.018 + smoothY * 0.025;
              }
              if (gimbalOuter) {
                gimbalOuter.rotation.z = baseOuterRotZ + t * 0.08;
              }
              if (gimbalInner) {
                gimbalInner.rotation.z = baseInnerRotZ - t * 0.14;
              }
              if (coreGroup) {
                coreGroup.rotation.y = t * 0.45;
              }
              if (wakeShards) {
                wakeShards.position.y = Math.sin(t * 1.15 + 0.8) * 0.06;
              }
            } else {
              root.position.y = baseRootY + Math.sin(t * 0.9) * 0.08;
              root.rotation.x = smoothY * 0.08;
            }
          }

          controls.update();
          renderer.render(scene, camera);

          if (!reduced && !document.hidden) {
            raf = window.requestAnimationFrame(animate);
          }
        };

        const onVis = () => {
          if (!document.hidden && !reduced && !disposed) {
            window.cancelAnimationFrame(raf);
            raf = window.requestAnimationFrame(animate);
          }
        };
        document.addEventListener("visibilitychange", onVis);

        // Render first frame immediately before revealing
        renderer.render(scene, camera);
        setReady(true);
        if (!reduced) raf = window.requestAnimationFrame(animate);

        cleanupFn = () => {
          window.cancelAnimationFrame(raf);
          ro.disconnect();
          themeObs.disconnect();
          mq.removeEventListener("change", onReducedChange);
          document.removeEventListener("visibilitychange", onVis);
          container.removeEventListener("pointermove", onPointerMove);
          renderer.domElement.removeEventListener("pointerdown", onPointerDown);
          window.removeEventListener("pointerup", onPointerUp);
          controls.dispose();
          root.traverse((obj) => {
            if ("geometry" in obj && obj.geometry && typeof (obj.geometry as { dispose?: () => void }).dispose === "function") {
              (obj.geometry as { dispose: () => void }).dispose();
            }
            if ("material" in obj && obj.material) {
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              for (const m of mats) {
                if (m && typeof (m as { dispose?: () => void }).dispose === "function") {
                  (m as { dispose: () => void }).dispose();
                }
              }
            }
          });
          renderer.dispose();
          if (renderer.domElement.parentElement === container) {
            container.removeChild(renderer.domElement);
          }
        };
      } catch {
        if (!disposed) setWebglFailed(true);
      }
    }

    void init();

    return () => {
      disposed = true;
      if (cleanupFn) cleanupFn();
    };
  }, [glbUrl, variant]);

  return (
    <div
      className={`relative border select-none overflow-hidden ${className}`}
      style={{
        borderColor: "var(--rule)",
        backgroundColor: "var(--surface-rail)",
      }}
    >
      {/* Crisp architectural corner registration marks */}
      <span aria-hidden="true" className="pointer-events-none absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 z-10" style={{ borderColor: "var(--data-teal-bar)" }} />
      <span aria-hidden="true" className="pointer-events-none absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 z-10" style={{ borderColor: "var(--rule-strong)" }} />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 z-10" style={{ borderColor: "var(--rule-strong)" }} />
      <span aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 z-10" style={{ borderColor: "var(--data-purple-bar)" }} />

      {/* Live WebGL container */}
      <div
        ref={containerRef}
        className="w-full h-full transition-opacity duration-300"
        style={{ opacity: ready && !webglFailed ? 1 : 0 }}
      />

      {/* Instant transparent Blender 5.3 studio render fallback */}
      {(!ready || webglFailed) ? (
        <div className="absolute inset-0 flex items-center justify-center p-4 pointer-events-none">
          <img
            src={fallbackSrc}
            alt={variant === "vessel" ? "Shipment AI 3D research vessel" : "Shipment AI 3D token monolith"}
            className="w-full h-full object-contain"
          />
        </div>
      ) : null}

      {/* Minimal calibrated spec readout */}
      <div
        className="pointer-events-none absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 font-mono-data text-[9.5px] uppercase tracking-[0.12em] whitespace-nowrap"
        style={{ color: "var(--fg-muted)" }}
      >
        <span>{variant === "vessel" ? "VESSEL-01 · GLB" : "LATTICE-3×3"}</span>
        <span style={{ color: "var(--data-teal-text)" }}>
          {webglFailed ? "STATIC" : variant === "vessel" ? "DRAG TO ORBIT" : "ORBIT"}
        </span>
      </div>
    </div>
  );
}
