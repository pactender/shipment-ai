"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Interactive Three.js 3D Layered Manga-Cover Poster Stage.
 * Renders our custom Ambassador cutout in real 3D multi-plane depth over a
 * GLSL halftone dot poster shader, diagonal ink slashes, oversized tilted
 * chartbook prop, comic offset silhouette, and floating stitched charms.
 * Pointer parallax creates a tactile collector's manga-cover tilt effect.
 * Strictly flat brand palette (ink, paper, navy, blue, purple, teal — no amber).
 */
export function MangaCoverStage3D({ className = "" }: { className?: string }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = mq.matches;
    let disposed = false;
    let raf = 0;
    let cleanup: (() => void) | null = null;

    async function init() {
      try {
        const THREE = await import("three");
        if (disposed || !container) return;

        const width = Math.max(container.clientWidth, 280);
        const height = Math.max(container.clientHeight, 340);

        const renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(width, height);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.domElement.style.display = "block";
        renderer.domElement.style.width = "100%";
        renderer.domElement.style.height = "100%";
        container.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
        camera.position.set(0, 0, 5.2);

        const stage = new THREE.Group();
        scene.add(stage);

        // 1) Custom GLSL Halftone Screenprint Poster Backdrop
        const halftoneUniforms = {
          uTime: { value: 0 },
          uBg: { value: new THREE.Color("#24235a") },
          uDot: { value: new THREE.Color("#3bb0c4") },
          uSlash: { value: new THREE.Color("#8a3db8") },
          uPaper: { value: new THREE.Color("#f6f3ea") },
        };
        const halftoneMat = new THREE.ShaderMaterial({
          uniforms: halftoneUniforms,
          vertexShader: /* glsl */ `
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: /* glsl */ `
            uniform float uTime;
            uniform vec3 uBg;
            uniform vec3 uDot;
            uniform vec3 uSlash;
            uniform vec3 uPaper;
            varying vec2 vUv;
            void main() {
              // Bold diagonal manga-cover split
              float diag = vUv.x * 0.72 + vUv.y * 0.38;
              vec3 base = diag < 0.48 ? uSlash : uBg;
              // Crisp cream corner flash band
              float stripe = smoothstep(0.478, 0.481, diag) - smoothstep(0.494, 0.497, diag);
              base = mix(base, uPaper, stripe);
              // Rotated Ben-Day halftone dot screen
              vec2 p = vUv * vec2(26.0, 32.0);
              float ang = 0.42;
              vec2 rp = vec2(p.x * cos(ang) - p.y * sin(ang), p.x * sin(ang) + p.y * cos(ang));
              vec2 cell = fract(rp + vec2(uTime * 0.08, 0.0)) - 0.5;
              float r = mix(0.24, 0.08, smoothstep(0.0, 1.0, vUv.y));
              float dotMask = 1.0 - smoothstep(r - 0.03, r + 0.03, length(cell));
              vec3 col = mix(base, diag < 0.48 ? uBg : uDot, dotMask * 0.24);
              gl_FragColor = vec4(col, 1.0);
            }
          `,
        });
        const bgPlane = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 6.2), halftoneMat);
        bgPlane.position.set(0, 0, -1.6);
        stage.add(bgPlane);

        // 2) Oversized tilted comic chartbook prop behind character (homage to manga cover framing)
        const bookCanvas = document.createElement("canvas");
        bookCanvas.width = 512;
        bookCanvas.height = 640;
        const bctx = bookCanvas.getContext("2d")!;
        bctx.fillStyle = "#171426";
        bctx.fillRect(0, 0, 512, 640);
        // Thick stitched navy cover
        bctx.fillStyle = "#24235a";
        bctx.fillRect(28, 28, 456, 584);
        bctx.strokeStyle = "#f6f3ea";
        bctx.lineWidth = 6;
        bctx.strokeRect(28, 28, 456, 584);
        // Stitched dashed frame
        bctx.setLineDash([14, 10]);
        bctx.strokeStyle = "#3bb0c4";
        bctx.lineWidth = 4;
        bctx.strokeRect(56, 56, 400, 528);
        bctx.setLineDash([]);
        // Graphic compass star on cover
        bctx.translate(256, 320);
        bctx.strokeStyle = "#f6f3ea";
        bctx.lineWidth = 5;
        bctx.beginPath();
        bctx.arc(0, 0, 128, 0, Math.PI * 2);
        bctx.stroke();
        bctx.fillStyle = "#3bb0c4";
        bctx.beginPath();
        bctx.moveTo(0, -108); bctx.lineTo(24, -22); bctx.lineTo(0, 0); bctx.lineTo(-24, -22);
        bctx.closePath(); bctx.fill();
        bctx.fillStyle = "#8a3db8";
        bctx.beginPath();
        bctx.moveTo(108, 0); bctx.lineTo(22, 24); bctx.lineTo(0, 0); bctx.lineTo(22, -24);
        bctx.closePath(); bctx.fill();
        bctx.fillStyle = "#f6f3ea";
        bctx.beginPath();
        bctx.moveTo(0, 108); bctx.lineTo(24, 22); bctx.lineTo(0, 0); bctx.lineTo(-24, 22);
        bctx.closePath(); bctx.fill();
        bctx.beginPath();
        bctx.moveTo(-108, 0); bctx.lineTo(-22, 24); bctx.lineTo(0, 0); bctx.lineTo(-22, -24);
        bctx.closePath(); bctx.fill();
        const bookTex = new THREE.CanvasTexture(bookCanvas);
        bookTex.colorSpace = THREE.SRGBColorSpace;
        const bookMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(2.15, 2.68),
          new THREE.MeshBasicMaterial({ map: bookTex, transparent: true }),
        );
        bookMesh.position.set(0.75, 0.25, -0.78);
        bookMesh.rotation.z = -0.22;
        stage.add(bookMesh);

        // 3) Graphic diagonal ink speed band behind character
        const slashGeo = new THREE.PlaneGeometry(3.8, 0.28);
        const slashMesh = new THREE.Mesh(slashGeo, new THREE.MeshBasicMaterial({ color: "#3bb0c4" }));
        slashMesh.position.set(-0.25, -0.75, -0.52);
        slashMesh.rotation.z = 0.24;
        stage.add(slashMesh);

        const slashMesh2 = new THREE.Mesh(
          new THREE.PlaneGeometry(3.4, 0.10),
          new THREE.MeshBasicMaterial({ color: "#f6f3ea" }),
        );
        slashMesh2.position.set(-0.1, -0.58, -0.48);
        slashMesh2.rotation.z = 0.24;
        stage.add(slashMesh2);

        // 4) Load transparent manga Ambassador cutout texture
        const texLoader = new THREE.TextureLoader();
        const ambTex = await texLoader.loadAsync("/assets/ambassador.png");
        if (disposed) {
          ambTex.dispose();
          renderer.dispose();
          return;
        }
        ambTex.colorSpace = THREE.SRGBColorSpace;
        ambTex.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

        const imgAspect = ambTex.image.width / ambTex.image.height; // ~0.417
        const charH = 3.12;
        const charW = charH * imgAspect;

        // Bold solid comic offset silhouette behind him (prints off the poster!)
        const shadowMat = new THREE.ShaderMaterial({
          uniforms: {
            uMap: { value: ambTex },
            uColor: { value: new THREE.Color("#171426") },
          },
          transparent: true,
          vertexShader: /* glsl */ `
            varying vec2 vUv;
            void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
          `,
          fragmentShader: /* glsl */ `
            uniform sampler2D uMap;
            uniform vec3 uColor;
            varying vec2 vUv;
            void main() {
              float a = texture2D(uMap, vUv).a;
              if (a < 0.15) discard;
              gl_FragColor = vec4(uColor, 0.92 * a);
            }
          `,
        });
        const charShadow = new THREE.Mesh(new THREE.PlaneGeometry(charW, charH), shadowMat);
        charShadow.position.set(-0.08, -0.09, -0.06);
        stage.add(charShadow);

        // Foreground crisp character plane
        const charMesh = new THREE.Mesh(
          new THREE.PlaneGeometry(charW, charH),
          new THREE.MeshBasicMaterial({ map: ambTex, transparent: true, alphaTest: 0.05 }),
        );
        charMesh.position.set(-0.18, -0.05, 0.08);
        stage.add(charMesh);

        // 5) Floating crisp geometric paper/teal/purple charms & seasonal motes in foreground 3D depth
        const charmGroup = new THREE.Group();
        stage.add(charmGroup);

        const diamondShape = new THREE.Shape();
        diamondShape.moveTo(0, 0.16);
        diamondShape.lineTo(0.09, 0);
        diamondShape.lineTo(0, -0.16);
        diamondShape.lineTo(-0.09, 0);
        diamondShape.closePath();
        const diamondGeo = new THREE.ShapeGeometry(diamondShape);

        const charmSpecs = [
          { x: -1.18, y: 0.92, z: 0.52, s: 1.0, col: "#3bb0c4", speed: 1.1 },
          { x: -1.32, y: -0.22, z: 0.42, s: 0.72, col: "#f6f3ea", speed: 0.9 },
          { x: 1.08, y: -0.84, z: 0.62, s: 0.9, col: "#8a3db8", speed: 1.3 },
          { x: 1.15, y: 1.02, z: 0.48, s: 0.65, col: "#f6f3ea", speed: 1.0 },
          { x: -0.86, y: -1.12, z: 0.72, s: 0.55, col: "#3f7ee8", speed: 1.45 },
        ];
        const charms = charmSpecs.map((spec, idx) => {
          const m = new THREE.Mesh(diamondGeo, new THREE.MeshBasicMaterial({ color: spec.col, side: THREE.DoubleSide }));
          m.position.set(spec.x, spec.y, spec.z);
          m.scale.setScalar(spec.s);
          m.userData = { baseY: spec.y, speed: spec.speed, phase: idx * 1.4 };
          charmGroup.add(m);
          return m;
        });

        // Subtle crisp compass ring floating upper-left
        const ringMesh = new THREE.Mesh(
          new THREE.RingGeometry(0.24, 0.275, 32),
          new THREE.MeshBasicMaterial({ color: "#f6f3ea", side: THREE.DoubleSide }),
        );
        ringMesh.position.set(-1.12, 0.92, 0.36);
        stage.add(ringMesh);

        // Adapt subtle ink shadow color across Light/Dark themes (true dark obsidian in dark mode)
        function syncTheme() {
          const isDark = document.documentElement.classList.contains("dark");
          halftoneUniforms.uBg.value.set(isDark ? "#111018" : "#24235a");
          halftoneUniforms.uSlash.value.set(isDark ? "#331e4a" : "#8a3db8");
          shadowMat.uniforms.uColor.value.set(isDark ? "#050408" : "#171426");
        }
        syncTheme();
        const themeObs = new MutationObserver(syncTheme);
        themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

        // Smooth mouse-coupled 3D parallax
        let targetX = 0;
        let targetY = 0;
        let curX = 0;
        let curY = 0;

        const onMove = (e: PointerEvent) => {
          const rect = container.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) return;
          targetX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
          targetY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
        };
        const onLeave = () => {
          targetX = 0;
          targetY = 0;
        };
        container.addEventListener("pointermove", onMove, { passive: true });
        container.addEventListener("pointerleave", onLeave, { passive: true });

        const ro = new ResizeObserver(() => {
          if (!container || disposed) return;
          const w = Math.max(container.clientWidth, 1);
          const h = Math.max(container.clientHeight, 1);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        });
        ro.observe(container);

        const clock = new THREE.Clock();
        const animate = () => {
          if (disposed) return;
          const t = clock.getElapsedTime();
          curX += (targetX - curX) * 0.07;
          curY += (targetY - curY) * 0.07;

          halftoneUniforms.uTime.value = reduced ? 0 : t;

          // Subtle collector's card 3D tilt
          stage.rotation.y = curX * 0.19;
          stage.rotation.x = curY * 0.11;

          if (!reduced) {
            charMesh.position.y = -0.05 + Math.sin(t * 1.45) * 0.032;
            charShadow.position.y = -0.09 + Math.sin(t * 1.45) * 0.032;
            bookMesh.rotation.z = -0.22 + Math.sin(t * 0.7) * 0.025;
            ringMesh.rotation.z = t * 0.25;
            for (const c of charms) {
              const { baseY, speed, phase } = c.userData;
              c.position.y = baseY + Math.sin(t * speed + phase) * 0.08;
              c.rotation.z = t * 0.65 * (phase % 2 === 0 ? 1 : -1);
            }
          }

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

        renderer.render(scene, camera);
        setReady(true);
        if (!reduced) raf = window.requestAnimationFrame(animate);

        cleanup = () => {
          window.cancelAnimationFrame(raf);
          ro.disconnect();
          themeObs.disconnect();
          document.removeEventListener("visibilitychange", onVis);
          container.removeEventListener("pointermove", onMove);
          container.removeEventListener("pointerleave", onLeave);
          ambTex.dispose();
          bookTex.dispose();
          diamondGeo.dispose();
          halftoneMat.dispose();
          shadowMat.dispose();
          renderer.dispose();
          if (renderer.domElement.parentElement === container) {
            container.removeChild(renderer.domElement);
          }
        };
      } catch {
        if (!disposed) setFailed(true);
      }
    }

    void init();
    return () => {
      disposed = true;
      if (cleanup) cleanup();
    };
  }, []);

  return (
    <div
      className={`relative rounded-2xl border-2 overflow-hidden select-none manga-shadow ${className}`}
      style={{
        borderColor: "var(--ink-frame)",
        backgroundColor: "#14131c",
        transform: failed ? `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)` : undefined,
      }}
      onPointerMove={(e) => {
        if (!failed) return;
        const r = e.currentTarget.getBoundingClientRect();
        setTilt({
          rx: -((e.clientY - r.top) / r.height - 0.5) * 6,
          ry: ((e.clientX - r.left) / r.width - 0.5) * 8,
        });
      }}
      onPointerLeave={() => setTilt({ rx: 0, ry: 0 })}
      aria-label="Shipment AI manga cover showcase"
    >
      <div
        ref={containerRef}
        className="w-full h-full transition-opacity duration-300"
        style={{ opacity: ready && !failed ? 1 : 0 }}
      />

      {/* Crisp instant 2D manga poster fallback */}
      {(!ready || failed) ? (
        <div
          className="absolute inset-0 flex items-center justify-center overflow-hidden pointer-events-none"
          style={{ backgroundColor: "#111018" }}
        >
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{
              backgroundColor: "#331e4a",
              clipPath: "polygon(0 0, 52% 0, 30% 100%, 0 100%)",
            }}
          />
          <img
            src="/assets/ambassador.png"
            alt="Shipment AI brand ambassador"
            className="relative z-10 h-[92%] w-auto object-contain"
          />
        </div>
      ) : null}

      {/* Minimal manga volume corner stamp (tiny, clean, authentic) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-3 left-3 px-2.5 py-0.5 rounded-md border-2 font-display text-sm tracking-wider"
        style={{
          backgroundColor: "#f6f3ea",
          color: "#171426",
          borderColor: "#171426",
          boxShadow: "2px 2px 0 #171426",
        }}
      >
        VOL. 01
      </div>
    </div>
  );
}
