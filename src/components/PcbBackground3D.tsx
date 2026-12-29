import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

interface PcbBackground3DProps {
  active: boolean;
}

function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

/**
 * Generates a subtle matte-black PCB silkscreen texture with orthogonal & 45° traces,
 * vias, and the technical marking "HUB TECHGENIE · REV 1.0 · 2026".
 */
function createBoardTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Matte black substrate base
  ctx.fillStyle = '#050507';
  ctx.fillRect(0, 0, size, size);

  // Micro-grid texture for soldermask realism
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.025)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= size; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Orthogonal & 45-degree PCB routing traces (subtle metallic graphite)
  ctx.strokeStyle = 'rgba(180, 190, 205, 0.14)';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawTrace = (pts: [number, number][]) => {
    ctx.beginPath();
    pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
    // Via pads at ends
    const [sx, sy] = pts[0];
    const [ex, ey] = pts[pts.length - 1];
    for (const [vx, vy] of [
      [sx, sy],
      [ex, ey],
    ]) {
      ctx.beginPath();
      ctx.fillStyle = 'rgba(215, 222, 232, 0.22)';
      ctx.arc(vx, vy, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.fillStyle = '#050507';
      ctx.arc(vx, vy, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  // Fan-out buses from center IC
  for (let i = -5; i <= 5; i++) {
    const offset = i * 16;
    drawTrace([
      [512 + offset, 430],
      [512 + offset, 330 - Math.abs(i) * 14],
      [512 + offset * 2.1, 230 - Math.abs(i) * 12],
      [512 + offset * 2.1, 110],
    ]);
    drawTrace([
      [512 + offset, 594],
      [512 + offset, 694 + Math.abs(i) * 14],
      [512 + offset * 2.1, 794 + Math.abs(i) * 12],
      [512 + offset * 2.1, 914],
    ]);
    drawTrace([
      [430, 512 + offset],
      [330 - Math.abs(i) * 14, 512 + offset],
      [230 - Math.abs(i) * 12, 512 + offset * 2.0],
      [100, 512 + offset * 2.0],
    ]);
    drawTrace([
      [594, 512 + offset],
      [694 + Math.abs(i) * 14, 512 + offset],
      [794 + Math.abs(i) * 12, 512 + offset * 2.0],
      [924, 512 + offset * 2.0],
    ]);
  }

  // Subtle corner mounting holes silkscreen
  for (const [cx, cy] of [
    [68, 68],
    [size - 68, 68],
    [68, size - 68],
    [size - 68, size - 68],
  ]) {
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 3;
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.fillStyle = '#010102';
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.fill();
  }

  // Technical silkscreen markings
  ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
  ctx.font = '600 18px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('HUB TECHGENIE · REV 1.0 · 2026', 110, 956);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
  ctx.font = '500 14px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('U1  TG-01 MAIN MCU', 110, 128);
  ctx.fillText('J1  SYS BUS 3V3', 730, 128);
  ctx.fillText('D1  OLED 128x32', 730, 956);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/**
 * Generates a metallic/height bump map for PCB traces & pads so specular light catches edges.
 */
function createRoughnessTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#a0a0a0'; // matte soldermask base
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = '#383838'; // shinier metallic traces under light sweep
  ctx.lineWidth = 2;
  for (let i = -5; i <= 5; i++) {
    const o = i * 8;
    ctx.beginPath();
    ctx.moveTo(256 + o, 215);
    ctx.lineTo(256 + o, 55);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(256 + o, 297);
    ctx.lineTo(256 + o, 457);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(215, 256 + o);
    ctx.lineTo(55, 256 + o);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(297, 256 + o);
    ctx.lineTo(457, 256 + o);
    ctx.stroke();
  }

  return new THREE.CanvasTexture(canvas);
}

/**
 * Creates the etched silkscreen texture for the central QFP IC (TECHGENIE / TG-01 + logo-mark).
 */
function createChipTopTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const drawBase = () => {
    ctx.fillStyle = '#0c0c0f';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 4;
    ctx.strokeRect(22, 22, size - 44, size - 44);

    // Pin-1 orientation dimple
    ctx.beginPath();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.arc(64, 64, 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.textAlign = 'center';
    ctx.font = '800 42px system-ui, -apple-system, sans-serif';
    ctx.fillText('TECHGENIE', size / 2, 345);

    ctx.fillStyle = 'rgba(180, 188, 198, 0.6)';
    ctx.font = '600 24px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('TG-01 · REV 1.0', size / 2, 388);
  };

  drawBase();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;

  // Progressively draw official Hub TechGenie logo-mark onto the IC center
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    drawBase();
    ctx.globalAlpha = 0.85;
    ctx.drawImage(img, size / 2 - 84, 96, 168, 168);
    ctx.globalAlpha = 1;
    texture.needsUpdate = true;
  };
  img.src = '/assets/brand/logo-mark.png';

  return texture;
}

/**
 * Tiny monochrome OLED module texture ("HUB TECHGENIE OS").
 */
function createOledTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#030304';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 248, 88);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 18px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('HUB TECHGENIE', 22, 42);
  ctx.fillStyle = 'rgba(200, 200, 208, 0.72)';
  ctx.font = '500 13px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('OS · READY 2026', 22, 68);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Realistic Three.js WebGL 3D PCB Motherboard Background for Hub TechGenie.
 * - Matte-black #050507 board with procedural QFP IC, metallic leads, SMD capacitors,
 *   resistors, pin headers, OLED display, and subtle monochrome specular wave sweep.
 * - Damped pointer parallax & gentle scroll tilt.
 * - Automatic clean fallback when WebGL is unavailable or prefers-reduced-motion is set.
 * - Full GPU resource disposal on unmount.
 */
export const PcbBackground3D: React.FC<PcbBackground3DProps> = ({ active }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);

  useEffect(() => {
    if (!active) return;
    if (!isWebGLAvailable()) {
      setFallback(true);
      return;
    }

    const container = containerRef.current;
    if (!container) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isLowPower = window.innerWidth < 480;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isLowPower,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setFallback(true);
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isLowPower ? 1.25 : 1.75));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      40,
      window.innerWidth / window.innerHeight,
      0.1,
      60
    );
    camera.position.set(0, 6.2, 8.8);
    camera.lookAt(0, 0, 0);

    // Track disposable resources
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [];

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    };
    const trackMat = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };
    const trackTex = <T extends THREE.Texture>(t: T): T => {
      textures.push(t);
      return t;
    };

    const boardGroup = new THREE.Group();
    boardGroup.rotation.x = 0.08;
    boardGroup.rotation.y = -0.14;
    scene.add(boardGroup);

    // 1. Matte black PCB substrate
    const boardTex = trackTex(createBoardTexture());
    const roughTex = trackTex(createRoughnessTexture());
    const boardGeo = trackGeo(new THREE.BoxGeometry(11.5, 0.16, 11.5));
    const boardSideMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x0b0b0e, roughness: 0.78, metalness: 0.25 })
    );
    const boardTopMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: boardTex,
        roughnessMap: roughTex,
        roughness: 0.62,
        metalness: 0.45,
      })
    );
    const boardMesh = new THREE.Mesh(boardGeo, [
      boardSideMat,
      boardSideMat,
      boardTopMat,
      boardSideMat,
      boardSideMat,
      boardSideMat,
    ]);
    boardGroup.add(boardMesh);

    // 2. Central QFP Processor IC (TECHGENIE / TG-01)
    const chipTopTex = trackTex(createChipTopTexture());
    const chipBodyMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x101014, roughness: 0.42, metalness: 0.25 })
    );
    const chipTopMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: chipTopTex,
        roughness: 0.36,
        metalness: 0.35,
      })
    );
    const chipGeo = trackGeo(new THREE.BoxGeometry(2.15, 0.26, 2.15));
    const chipMesh = new THREE.Mesh(chipGeo, [
      chipBodyMat,
      chipBodyMat,
      chipTopMat,
      chipBodyMat,
      chipBodyMat,
      chipBodyMat,
    ]);
    chipMesh.position.set(0, 0.21, 0);
    boardGroup.add(chipMesh);

    // Metallic QFP gull-wing pins around all 4 sides
    const pinGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.08, 0.24));
    const metalMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xcbd2db, roughness: 0.24, metalness: 0.92 })
    );
    const pinsPerSide = 12;
    const pinSpan = 1.85;
    for (let i = 0; i < pinsPerSide; i++) {
      const p = -pinSpan / 2 + (i * pinSpan) / (pinsPerSide - 1);
      // North & South
      const pinN = new THREE.Mesh(pinGeo, metalMat);
      pinN.position.set(p, 0.12, -1.18);
      boardGroup.add(pinN);

      const pinS = new THREE.Mesh(pinGeo, metalMat);
      pinS.position.set(p, 0.12, 1.18);
      boardGroup.add(pinS);

      // West & East
      const pinW = new THREE.Mesh(pinGeo, metalMat);
      pinW.rotation.y = Math.PI / 2;
      pinW.position.set(-1.18, 0.12, p);
      boardGroup.add(pinW);

      const pinE = new THREE.Mesh(pinGeo, metalMat);
      pinE.rotation.y = Math.PI / 2;
      pinE.position.set(1.18, 0.12, p);
      boardGroup.add(pinE);
    }

    // 3. Procedural SMD components (capacitors, resistors, auxiliary ICs, headers)
    const darkPkgMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x16161b, roughness: 0.48, metalness: 0.3 })
    );
    const capBodyMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x1f2128, roughness: 0.32, metalness: 0.72 })
    );

    const smdResGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.09, 0.14));
    const smdCapGeo = trackGeo(new THREE.CylinderGeometry(0.22, 0.22, 0.44, 16));
    const auxIcGeo = trackGeo(new THREE.BoxGeometry(0.88, 0.18, 0.56));
    const headerGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.24, 2.2));
    const headerPinGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.42, 0.05));

    // Auxiliary micro-ICs
    for (const [x, z, rot] of [
      [-3.1, -1.9, 0],
      [3.1, -2.0, Math.PI / 2],
      [-2.9, 2.3, Math.PI / 2],
      [3.0, 2.1, 0],
    ] as [number, number, number][]) {
      const ic = new THREE.Mesh(auxIcGeo, darkPkgMat);
      ic.position.set(x, 0.17, z);
      ic.rotation.y = rot;
      boardGroup.add(ic);
    }

    // Cylindrical electrolytic capacitors (monochrome metallic graphite)
    for (const [x, z] of [
      [-2.0, -3.2],
      [-1.35, -3.2],
      [1.8, 3.0],
      [2.45, 3.0],
      [-3.9, 0.5],
      [3.9, -0.4],
    ] as [number, number][]) {
      const cap = new THREE.Mesh(smdCapGeo, capBodyMat);
      cap.position.set(x, 0.3, z);
      boardGroup.add(cap);
      const capTop = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.17, 0.17, 0.02, 16)),
        metalMat
      );
      capTop.position.set(x, 0.525, z);
      boardGroup.add(capTop);
    }

    // SMD resistors ring around center IC
    for (let i = 0; i < 20; i++) {
      const angle = (i / 20) * Math.PI * 2;
      const dist = 2.05 + (i % 3) * 0.42;
      const res = new THREE.Mesh(smdResGeo, darkPkgMat);
      res.position.set(Math.cos(angle) * dist, 0.125, Math.sin(angle) * dist);
      res.rotation.y = Math.round(angle / (Math.PI / 2)) * (Math.PI / 2);
      boardGroup.add(res);
    }

    // Pin headers on left/right edges
    for (const x of [-4.75, 4.75]) {
      const base = new THREE.Mesh(headerGeo, darkPkgMat);
      base.position.set(x, 0.2, 0);
      boardGroup.add(base);
      for (let i = -4; i <= 4; i++) {
        const pin = new THREE.Mesh(headerPinGeo, metalMat);
        pin.position.set(x, 0.34, i * 0.22);
        boardGroup.add(pin);
      }
    }

    // 4. Tiny monochrome OLED display module ("HUB TECHGENIE OS")
    const oledTex = trackTex(createOledTexture());
    const oledMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: oledTex,
        emissiveMap: oledTex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.42,
        roughness: 0.2,
        metalness: 0.1,
      })
    );
    const oledFrame = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(2.1, 0.12, 0.85)),
      darkPkgMat
    );
    oledFrame.position.set(2.4, 0.14, 3.85);
    boardGroup.add(oledFrame);

    const oledScreen = new THREE.Mesh(
      trackGeo(new THREE.PlaneGeometry(1.9, 0.7)),
      oledMat
    );
    oledScreen.rotation.x = -Math.PI / 2;
    oledScreen.position.set(2.4, 0.206, 3.85);
    boardGroup.add(oledScreen);

    // Lighting — restrained monochrome specular sweep (zero neon colors)
    const ambient = new THREE.AmbientLight(0xd8dde6, 0.55);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(4, 9, 5);
    scene.add(keyLight);

    // Animated wave / specular sweeping light gliding over the PCB traces
    const sweepLight = new THREE.PointLight(0xffffff, 4.2, 14, 1.6);
    sweepLight.position.set(-5, 1.8, -2);
    scene.add(sweepLight);

    const secondarySweep = new THREE.PointLight(0xbec8da, 2.2, 11, 1.8);
    secondarySweep.position.set(5, 1.6, 2.5);
    scene.add(secondarySweep);

    // Pointer parallax & scroll tilt state (damped lerp)
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;
    let scrollProgress = 0;
    let rafId = 0;
    const startTime = performance.now();

    const onPointerMove = (e: PointerEvent) => {
      targetX = (e.clientX / window.innerWidth - 0.5) * 2;
      targetY = (e.clientY / window.innerHeight - 0.5) * 2;
    };

    const onScroll = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      scrollProgress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    };

    const onResize = () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };

    const renderFrame = (now: number) => {
      const t = (now - startTime) * 0.001;

      if (!reduceMotion) {
        currentX += (targetX - currentX) * 0.04;
        currentY += (targetY - currentY) * 0.04;

        boardGroup.rotation.y = -0.14 + currentX * 0.09 + Math.sin(t * 0.22) * 0.025;
        boardGroup.rotation.x = 0.08 + currentY * 0.055 + scrollProgress * 0.18;
        boardGroup.position.y = Math.sin(t * 0.45) * 0.05 - scrollProgress * 0.3;

        // Smooth undulating specular wave across the board
        sweepLight.position.x = Math.sin(t * 0.42) * 6.2;
        sweepLight.position.z = Math.cos(t * 0.31) * 4.5;
        sweepLight.intensity = 3.8 + Math.sin(t * 0.9) * 0.7;

        secondarySweep.position.x = -Math.sin(t * 0.29) * 5.8;
        secondarySweep.position.z = -Math.cos(t * 0.24) * 4.2;
      }

      renderer.render(scene, camera);
    };

    const loop = (now: number) => {
      if (!document.hidden) {
        renderFrame(now);
      }
      if (!reduceMotion) {
        rafId = requestAnimationFrame(loop);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);

    onScroll();
    renderFrame(performance.now());
    if (!reduceMotion) {
      rafId = requestAnimationFrame(loop);
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);

      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [active]);

  if (fallback || !active) return null;

  return (
    <>
      <div
        ref={containerRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-95 transition-opacity duration-700 ease-koda-out"
      />
      {/* Subtle dark vignette veil ensuring crisp WCAG contrast over 3D reflections */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1]"
        style={{
          background:
            'radial-gradient(ellipse 85% 75% at 50% 45%, rgba(0,0,0,0.34) 0%, rgba(0,0,0,0.74) 70%, rgba(0,0,0,0.9) 100%)',
        }}
      />
    </>
  );
};
