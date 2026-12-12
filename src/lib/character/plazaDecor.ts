/**
 * Ibu kota Sanctuary Plaza: alun-alun marmer oktagonal, Air Mancur Kristal Astral, lentera kristal,
 * kios pasar beratap kain, tungku tempa Blacksmith, portico kuil Hall of Memories dengan spanduk KINFOLK,
 * serta flora (semak berbunga, batu berlumut, kelopak melayang). Dipanggil buildPlaza (plaza.ts).
 *
 * Ringan: hampir semua InstancedMesh; lampu titik hanya beberapa (dimatikan di kualitas rendah).
 */
import * as THREE from "three";

export interface DecorCtx {
  root: THREE.Group;
  heightAt: (x: number, z: number) => number;
  block: (x: number, z: number, r: number) => void;
  low: boolean;
  canvasTexture: (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => THREE.CanvasTexture;
  disposables: { dispose(): void }[];
  updaters: ((dt: number, t: number) => void)[];
  /** Tata letak dari plaza.ts. */
  plaza: { x: number; z: number; r: number };
  hall: { x: number; z: number };
  market: { x: number; z: number };
  forge: { x: number; z: number };
  /** Jalan setapak (koordinat dunia) — flora dijauhkan dari jalan. */
  paths: [number, number][][];
}

/** Pembangkit acak tetap (tata letak selalu sama). */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildPlazaDecor(ctx: DecorCtx) {
  const { root, heightAt, block, low, disposables, updaters } = ctx;
  const P = ctx.plaza;
  const rr = rng(4471);
  const own = <T extends { dispose(): void }>(x: T) => {
    disposables.push(x);
    return x;
  };
  const instanced = (geo: THREE.BufferGeometry, mat: THREE.Material, list: THREE.Matrix4[], shadow = true) => {
    if (!list.length) return null;
    own(geo);
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((x, i) => m.setMatrixAt(i, x));
    m.castShadow = shadow;
    m.receiveShadow = true;
    root.add(m);
    return m;
  };
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, ry = 0, parent: THREE.Object3D = root) => {
    own(geo);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const M = (x: number, y: number, z: number, ry = 0, sx = 1, sy = 1, sz = 1) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz));
  const ground = heightAt(P.x, P.z);
  const distToPaths = (x: number, z: number) => {
    let best = Infinity;
    for (const line of ctx.paths) {
      for (let i = 0; i < line.length - 1; i++) {
        const [ax, az] = line[i];
        const [bx, bz] = line[i + 1];
        const abx = bx - ax;
        const abz = bz - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * abx + (z - az) * abz) / (abx * abx + abz * abz || 1)));
        best = Math.min(best, Math.hypot(x - (ax + abx * t), z - (az + abz * t)));
      }
    }
    return best;
  };

  // ---------------------------------------------------------------- Material bersama
  const marble = own(new THREE.MeshStandardMaterial({ color: "#e6e0d4", roughness: 0.42, metalness: 0.05 }));
  const stoneWarm = own(new THREE.MeshStandardMaterial({ color: "#c9bda6", roughness: 0.75 }));
  const stoneDark = own(new THREE.MeshStandardMaterial({ color: "#8f8676", roughness: 0.85 }));
  const goldMat = own(new THREE.MeshStandardMaterial({ color: "#d9a93a", roughness: 0.32, metalness: 0.85 }));
  const wood = own(new THREE.MeshStandardMaterial({ color: "#6e4a2c", roughness: 0.85 }));
  const woodDark = own(new THREE.MeshStandardMaterial({ color: "#4a3120", roughness: 0.9 }));
  const iron = own(new THREE.MeshStandardMaterial({ color: "#5c4a36", roughness: 0.4, metalness: 0.8 }));
  const steel = own(new THREE.MeshStandardMaterial({ color: "#c9d1db", roughness: 0.25, metalness: 0.95 }));
  const crystalWarm = own(new THREE.MeshStandardMaterial({ color: "#fff1c2", emissive: "#ffc061", emissiveIntensity: 2.4, roughness: 0.15, toneMapped: false }));
  const crystalBlue = own(new THREE.MeshStandardMaterial({ color: "#c7f0ff", emissive: "#38bdf8", emissiveIntensity: 2.2, roughness: 0.1, transparent: true, opacity: 0.92, toneMapped: false }));

  // ---------------------------------------------------------------- 1. Alun-alun marmer oktagonal (lantai berpola)
  {
    const tex = own(
      ctx.canvasTexture(1024, 1024, (g) => {
        const c = 512;
        g.fillStyle = "#cfc6b6";
        g.fillRect(0, 0, 1024, 1024);
        // Cobblestone acak (batu bulat bervariasi) sebagai dasar.
        const r = rng(91);
        for (let i = 0; i < 2600; i++) {
          const x = r() * 1024;
          const y = r() * 1024;
          const s = 9 + r() * 14;
          const v = 168 + Math.floor(r() * 50);
          g.fillStyle = `rgb(${v},${v - 6},${v - 16})`;
          g.beginPath();
          g.ellipse(x, y, s, s * (0.7 + r() * 0.3), r() * 3, 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = "rgba(70,60,48,0.35)";
          g.lineWidth = 1.5;
          g.stroke();
        }
        // Cincin marmer konsentris + jari-jari (pola mandala) + bintang 8 sudut di tengah.
        const ring = (rad: number, w: number, col: string) => {
          g.strokeStyle = col;
          g.lineWidth = w;
          g.beginPath();
          g.arc(c, c, rad, 0, Math.PI * 2);
          g.stroke();
        };
        g.fillStyle = "rgba(236,230,218,0.92)";
        g.beginPath();
        g.arc(c, c, 330, 0, Math.PI * 2);
        g.fill();
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          g.strokeStyle = k % 2 ? "rgba(150,128,96,0.55)" : "rgba(196,156,74,0.75)";
          g.lineWidth = k % 2 ? 4 : 7;
          g.beginPath();
          g.moveTo(c + Math.cos(a) * 120, c + Math.sin(a) * 120);
          g.lineTo(c + Math.cos(a) * 330, c + Math.sin(a) * 330);
          g.stroke();
        }
        ring(330, 14, "rgba(196,156,74,0.9)");
        ring(300, 5, "rgba(120,100,76,0.6)");
        ring(200, 9, "rgba(196,156,74,0.85)");
        ring(120, 6, "rgba(120,100,76,0.6)");
        // Bintang 8 sudut.
        g.fillStyle = "rgba(60,90,150,0.45)";
        g.beginPath();
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          const rad = k % 2 ? 60 : 118;
          g.lineTo(c + Math.cos(a) * rad, c + Math.sin(a) * rad);
        }
        g.closePath();
        g.fill();
        // Bingkai oktagon luar (trotoar berukir).
        g.strokeStyle = "rgba(110,92,70,0.9)";
        g.lineWidth = 22;
        g.beginPath();
        for (let k = 0; k <= 8; k++) {
          const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
          g.lineTo(c + Math.cos(a) * 492, c + Math.sin(a) * 492);
        }
        g.stroke();
      }),
    );
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const floorMat = own(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62, metalness: 0.02 }));
    const R = P.r + 0.9;
    // Oktagon (8 sisi) diputar supaya sisi menghadap jalan utama.
    // Di atas lantai batu kota (level dataran ±0,12 m di atas pusat yang cekung).
    const floor = mesh(new THREE.CircleGeometry(R, 8).rotateX(-Math.PI / 2).rotateY(Math.PI / 8), floorMat, P.x, ground + 0.03, P.z);
    floor.castShadow = false;
    // Trotoar batu berukir di tepi oktagon (blok rendah, terputus di 4 jalan utama).
    const curbs: THREE.Matrix4[] = [];
    const caps: THREE.Matrix4[] = [];
    for (let k = 0; k < 8; k++) {
      const a0 = (k / 8) * Math.PI * 2 + Math.PI / 8;
      const a1 = ((k + 1) / 8) * Math.PI * 2 + Math.PI / 8;
      const ax = Math.cos(a0) * R;
      const az = Math.sin(a0) * R;
      const bx = Math.cos(a1) * R;
      const bz = Math.sin(a1) * R;
      const n = 7;
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const x = P.x + ax + (bx - ax) * t;
        const z = P.z + az + (bz - az) * t;
        // Celah di jalan masuk (arah sumbu utama & tenggara).
        const ang = Math.atan2(z - P.z, x - P.x);
        const gapDirs = [0, Math.PI / 2, Math.PI, -Math.PI / 2, Math.atan2(12, 13)];
        if (gapDirs.some((g) => Math.abs(Math.atan2(Math.sin(ang - g), Math.cos(ang - g))) < 0.16)) continue;
        const yaw = Math.atan2(bx - ax, bz - az);
        curbs.push(M(x, heightAt(x, z) + 0.12, z, yaw, 0.45, 0.28, Math.hypot(bx - ax, bz - az) / n - 0.08));
        if (i === 0) caps.push(M(P.x + ax, heightAt(P.x + ax, P.z + az) + 0.3, P.z + az, yaw, 0.7, 0.62, 0.7));
      }
    }
    instanced(new THREE.BoxGeometry(1, 1, 1), stoneWarm, curbs);
    instanced(new THREE.BoxGeometry(1, 1, 1), stoneDark, caps);
  }

  // ---------------------------------------------------------------- 2. Air Mancur Kristal Astral (pusat alun-alun)
  {
    const g = new THREE.Group();
    g.position.set(P.x, ground, P.z);
    root.add(g);
    const tier = (rad: number, h: number, y: number, mat: THREE.Material) => mesh(new THREE.CylinderGeometry(rad, rad * 1.04, h, 40, 1, true), mat, 0, y + h / 2, 0, 0, g);
    // Kolam bawah (dinding + bibir), mangkuk tengah, mangkuk atas, pilar & kristal.
    tier(3.4, 0.7, 0, marble);
    mesh(new THREE.TorusGeometry(3.4, 0.16, 8, 48).rotateX(Math.PI / 2), goldMat, 0, 0.72, 0, 0, g);
    mesh(new THREE.CylinderGeometry(3.38, 3.38, 0.1, 40), stoneDark, 0, 0.12, 0, 0, g);
    mesh(new THREE.CylinderGeometry(0.55, 0.8, 1.5, 12), marble, 0, 0.75 + 0.1, 0, 0, g);
    mesh(new THREE.CylinderGeometry(1.75, 0.6, 0.45, 32), marble, 0, 1.65, 0, 0, g);
    mesh(new THREE.TorusGeometry(1.75, 0.08, 6, 40).rotateX(Math.PI / 2), goldMat, 0, 1.88, 0, 0, g);
    mesh(new THREE.CylinderGeometry(0.32, 0.45, 1.2, 10), marble, 0, 2.45, 0, 0, g);
    mesh(new THREE.CylinderGeometry(0.95, 0.35, 0.32, 24), marble, 0, 3.15, 0, 0, g);
    mesh(new THREE.TorusGeometry(0.95, 0.06, 6, 32).rotateX(Math.PI / 2), goldMat, 0, 3.31, 0, 0, g);
    // Kristal astral melayang + cincin rune berputar.
    const core = mesh(new THREE.OctahedronGeometry(0.55).scale(0.8, 1.8, 0.8), crystalBlue, 0, 4.55, 0, 0, g);
    const ringMat = own(new THREE.MeshBasicMaterial({ color: "#fcd34d", transparent: true, opacity: 0.85, toneMapped: false, side: THREE.DoubleSide }));
    const ringA = mesh(new THREE.TorusGeometry(1.05, 0.03, 4, 48), ringMat, 0, 4.55, 0, 0, g);
    const ringB = mesh(new THREE.TorusGeometry(0.8, 0.025, 4, 40), ringMat, 0, 4.55, 0, 0, g);
    ringA.castShadow = ringB.castShadow = core.castShadow = false;
    // Permukaan air beriak (shader) di tiga tingkat.
    const waterMat = own(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: { value: 0 } },
        vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: /* glsl */ `
          uniform float uTime; varying vec2 vUv;
          void main(){
            vec2 p = vUv * 2.0 - 1.0; float r = length(p);
            float rip = 0.5 + 0.5 * sin(r * 26.0 - uTime * 3.2);
            float rip2 = 0.5 + 0.5 * sin((p.x + p.y) * 9.0 + uTime * 1.3);
            vec3 deep = vec3(0.05, 0.32, 0.5), lite = vec3(0.45, 0.85, 1.0), gold = vec3(1.0, 0.82, 0.4);
            vec3 c = mix(deep, lite, rip * 0.6 + rip2 * 0.2);
            c += gold * pow(rip, 8.0) * 0.5;
            gl_FragColor = vec4(c, 0.78);
          }`,
      }),
    );
    for (const [rad, y] of [
      [3.3, 0.55],
      [1.65, 1.8],
      [0.88, 3.24],
    ] as [number, number][]) {
      const w = mesh(new THREE.CircleGeometry(rad, 40).rotateX(-Math.PI / 2), waterMat, 0, y, 0, 0, g);
      w.castShadow = false;
      w.renderOrder = 1;
    }
    // Pancuran partikel biru-keemasan: naik dari puncak lalu jatuh ke kolam.
    const N = low ? 60 : 180;
    const pos = new Float32Array(N * 3);
    const seed = new Float32Array(N);
    for (let i = 0; i < N; i++) seed[i] = Math.random();
    const pGeo = own(new THREE.BufferGeometry());
    pGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const pMat = own(new THREE.PointsMaterial({ color: "#bfeaff", size: 0.09, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    const gold = own(new THREE.PointsMaterial({ color: "#ffd77a", size: 0.07, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    const half = Math.floor(N / 2);
    const pts = new THREE.Points(pGeo, pMat);
    pGeo.setDrawRange(0, half);
    const gGeo = own(new THREE.BufferGeometry());
    gGeo.setAttribute("position", pGeo.getAttribute("position"));
    gGeo.setDrawRange(half, N - half);
    const gpts = new THREE.Points(gGeo, gold);
    g.add(pts, gpts);
    const light = low ? null : new THREE.PointLight("#7dd3fc", 14, 16, 1.6);
    if (light) {
      light.position.set(0, 4.6, 0);
      g.add(light);
    }
    updaters.push((_, t) => {
      waterMat.uniforms.uTime.value = t;
      core.position.y = 4.55 + Math.sin(t * 1.2) * 0.18;
      core.rotation.y = t * 0.7;
      ringA.rotation.set(t * 0.6, t * 0.4, 0);
      ringB.rotation.set(-t * 0.5, 0, t * 0.7);
      ringA.position.y = ringB.position.y = core.position.y;
      crystalBlue.emissiveIntensity = 2 + Math.sin(t * 2.3) * 0.5;
      for (let i = 0; i < N; i++) {
        const life = (t * 0.45 + seed[i]) % 1;
        const a = seed[i] * 50;
        const sp = 0.9 + seed[i] * 1.6;
        // Parabola: keluar dari puncak mangkuk atas, jatuh ke kolam bawah.
        const d = life * sp;
        pos[i * 3] = Math.cos(a) * d;
        pos[i * 3 + 1] = 3.4 + life * 2.2 - life * life * 3.6;
        pos[i * 3 + 2] = Math.sin(a) * d;
      }
      pGeo.attributes.position.needsUpdate = true;
      if (light) light.intensity = 12 + Math.sin(t * 2.3) * 3;
    });
    block(P.x, P.z, 3.55);
  }

  // ---------------------------------------------------------------- 3. Lentera kristal di sekeliling alun-alun
  {
    const angles = Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI * 2 + Math.PI / 12);
    const posts: THREE.Matrix4[] = [];
    const bases: THREE.Matrix4[] = [];
    const cages: THREE.Matrix4[] = [];
    const gems: THREE.Matrix4[] = [];
    const R = P.r + 2.2;
    angles.forEach((a) => {
      const x = P.x + Math.cos(a) * R;
      const z = P.z + Math.sin(a) * R;
      const y = heightAt(x, z);
      bases.push(M(x, y + 0.2, z, a, 0.55, 0.4, 0.55));
      posts.push(M(x, y + 1.6, z, a, 0.075, 2.8, 0.075));
      cages.push(M(x, y + 3.1, z, a + Math.PI / 4, 0.3, 0.42, 0.3));
      gems.push(M(x, y + 3.1, z, a, 0.15, 0.28, 0.15));
      block(x, z, 0.3);
    });
    instanced(new THREE.BoxGeometry(1, 1, 1), stoneDark, bases);
    instanced(new THREE.CylinderGeometry(1, 1.2, 1, 8), iron, posts);
    instanced(new THREE.CylinderGeometry(0.55, 0.75, 1, 4, 1, true), goldMat, cages);
    instanced(new THREE.OctahedronGeometry(1), crystalWarm, gems, false);
    // Cahaya hangat nyata di 3 lentera (lainnya cukup emissive) — hemat performa.
    if (!low) {
      for (const k of [1, 5, 9]) {
        const a = angles[k];
        const l = new THREE.PointLight("#ffb562", 9, 13, 1.7);
        l.position.set(P.x + Math.cos(a) * R, heightAt(P.x + Math.cos(a) * R, P.z + Math.sin(a) * R) + 3.1, P.z + Math.sin(a) * R);
        root.add(l);
      }
    }
    updaters.push((_, t) => {
      crystalWarm.emissiveIntensity = 2.2 + Math.sin(t * 1.7) * 0.3;
    });
  }

  // ---------------------------------------------------------------- 4. Kios pasar beratap kain (dekat Merchant & Toko Senjata)
  const clothTex = (a: string, b: string) => {
    const t = own(
      ctx.canvasTexture(256, 256, (g) => {
        for (let i = 0; i < 8; i++) {
          g.fillStyle = i % 2 ? a : b;
          g.fillRect(i * 32, 0, 32, 256);
        }
        g.fillStyle = "rgba(255,215,120,0.9)";
        for (let i = 0; i < 8; i++) {
          g.beginPath();
          g.moveTo(i * 32, 236);
          g.lineTo(i * 32 + 16, 256);
          g.lineTo(i * 32 + 32, 236);
          g.fill();
        }
      }),
    );
    t.colorSpace = THREE.SRGBColorSpace;
    return own(new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide }));
  };
  const redGold = clothTex("#9b1c1c", "#d4a017");
  const bluePurple = clothTex("#1e3a8a", "#6d28d9");
  const potionMats = ["#ef4444", "#3b82f6", "#22c55e", "#a855f7", "#f59e0b"].map((c) =>
    own(new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.6, roughness: 0.15, transparent: true, opacity: 0.85 })),
  );
  const lanternMat = own(new THREE.MeshStandardMaterial({ color: "#ffe2a8", emissive: "#ffae42", emissiveIntensity: 2, toneMapped: false }));
  const stall = (x: number, z: number, faceX: number, faceZ: number, cloth: THREE.Material, goods: "potion" | "weapon") => {
    const g = new THREE.Group();
    g.position.set(x, heightAt(x, z), z);
    g.rotation.y = Math.atan2(faceX - x, faceZ - z);
    root.add(g);
    // Tiang, meja pajang, atap kain miring.
    for (const [px, pz, h] of [
      [-1.6, 0.9, 2.6],
      [1.6, 0.9, 2.6],
      [-1.6, -0.9, 3.1],
      [1.6, -0.9, 3.1],
    ] as [number, number, number][])
      mesh(new THREE.CylinderGeometry(0.07, 0.08, h, 6), wood, px, h / 2, pz, 0, g);
    mesh(new THREE.BoxGeometry(3.2, 0.12, 1.2), woodDark, 0, 0.95, 0.35, 0, g);
    mesh(new THREE.BoxGeometry(3.2, 0.85, 0.08), wood, 0, 0.45, 0.92, 0, g);
    const roof = mesh(new THREE.PlaneGeometry(3.8, 2.4, 1, 1), cloth, 0, 2.95, 0, 0, g);
    roof.rotation.x = -Math.PI / 2 + 0.22;
    // Valance (rumbai depan).
    mesh(new THREE.PlaneGeometry(3.8, 0.4), cloth, 0, 2.55, 1.18, 0, g);
    // Barang dagangan.
    if (goods === "potion") {
      for (let i = 0; i < 9; i++) {
        const b = mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.26, 8), potionMats[i % potionMats.length], -1.3 + i * 0.32, 1.14, 0.35 + ((i % 2) - 0.5) * 0.3, 0, g);
        b.castShadow = false;
      }
    } else {
      for (let i = 0; i < 4; i++) {
        const s = mesh(new THREE.BoxGeometry(0.08, 0.9, 0.03), steel, -1.1 + i * 0.7, 1.2, 0.05, 0, g);
        s.rotation.z = 0.1;
        mesh(new THREE.BoxGeometry(0.36, 0.06, 0.06), goldMat, -1.1 + i * 0.7, 0.8, 0.05, 0, g);
      }
    }
    // Peti & tong di samping, lentera gantung.
    mesh(new THREE.BoxGeometry(0.7, 0.6, 0.7), wood, 2.15, 0.3, 0.2, 0.3, g);
    mesh(new THREE.BoxGeometry(0.55, 0.45, 0.55), woodDark, 2.2, 0.82, 0.25, 0.8, g);
    mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.8, 12), wood, -2.15, 0.4, 0.1, 0, g);
    mesh(new THREE.TorusGeometry(0.33, 0.03, 4, 16).rotateX(Math.PI / 2), iron, -2.15, 0.6, 0.1, 0, g);
    const lamp = mesh(new THREE.OctahedronGeometry(0.14), lanternMat, 1.3, 2.25, 1.0, 0, g);
    lamp.castShadow = false;
    // Penghalang (dunia).
    g.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    for (const [lx, lz, r] of [
      [-1.2, 0.4, 0.75],
      [0, 0.4, 0.75],
      [1.2, 0.4, 0.75],
      [2.15, 0.2, 0.55],
      [-2.15, 0.1, 0.45],
    ] as [number, number, number][]) {
      v.set(lx, 0, lz).applyMatrix4(g.matrixWorld);
      block(v.x, v.z, r);
    }
  };
  {
    const mx = ctx.market.x;
    const mz = ctx.market.z;
    stall(mx - 6, mz - 6, P.x, P.z, redGold, "potion");
    stall(mx - 6, mz + 6, P.x, P.z, bluePurple, "potion");
    stall(ctx.forge.x - 6.5, ctx.forge.z + 1.5, P.x, P.z, redGold, "weapon");
    // Distrik pasar barat daya: deretan kios sejajar menghadap utara.
    for (const [i, x] of [-21, -27.5, -34].entries()) stall(P.x + x, P.z + 26, P.x + x, P.z + 10, i % 2 ? bluePurple : redGold, i === 1 ? "weapon" : "potion");
  }

  // ---------------------------------------------------------------- 5. Tungku tempa Blacksmith (api, bara, landasan, rak senjata)
  {
    const fx = ctx.forge.x - 4.5;
    const fz = ctx.forge.z + 5.5;
    const g = new THREE.Group();
    g.position.set(fx, heightAt(fx, fz), fz);
    g.rotation.y = Math.atan2(P.x - fx, P.z - fz);
    root.add(g);
    // Tungku batu + cerobong + mulut api menyala.
    mesh(new THREE.BoxGeometry(2.4, 1.6, 1.8), stoneDark, 0, 0.8, -0.4, 0, g);
    mesh(new THREE.CylinderGeometry(0.42, 0.55, 3.2, 8), stoneDark, 0.6, 3.0, -0.8, 0, g);
    const mouthMat = own(new THREE.MeshBasicMaterial({ color: "#ff7a1a", toneMapped: false }));
    const mouth = mesh(new THREE.PlaneGeometry(1.1, 0.7), mouthMat, 0, 0.75, 0.51, 0, g);
    mouth.castShadow = false;
    // Landasan (anvil) & palu.
    mesh(new THREE.BoxGeometry(0.5, 0.6, 0.5), woodDark, 0, 0.3, 1.6, 0, g);
    mesh(new THREE.BoxGeometry(0.9, 0.28, 0.38), iron, 0, 0.74, 1.6, 0, g);
    mesh(new THREE.ConeGeometry(0.19, 0.5, 4).rotateZ(-Math.PI / 2), iron, 0.65, 0.78, 1.6, 0, g);
    mesh(new THREE.BoxGeometry(0.5, 0.06, 0.06), wood, -0.1, 0.92, 1.75, 0.5, g);
    mesh(new THREE.BoxGeometry(0.16, 0.14, 0.14), iron, 0.12, 0.92, 1.66, 0.5, g);
    // Rak senjata.
    mesh(new THREE.BoxGeometry(0.1, 1.8, 0.1), wood, -2.2, 0.9, 0.2, 0, g);
    mesh(new THREE.BoxGeometry(0.1, 1.8, 0.1), wood, -2.2, 0.9, 1.6, 0, g);
    mesh(new THREE.BoxGeometry(0.1, 0.1, 1.5), wood, -2.2, 1.5, 0.9, 0, g);
    for (let i = 0; i < 4; i++) {
      const s = mesh(new THREE.BoxGeometry(0.04, 1.3, 0.09), steel, -2.08, 0.9, 0.35 + i * 0.37, 0, g);
      s.rotation.x = 0.12;
    }
    // Bara memercik (partikel) + cahaya api berkedip.
    const N = low ? 0 : 50;
    const pos = new Float32Array(N * 3);
    const seed = new Float32Array(N);
    for (let i = 0; i < N; i++) seed[i] = Math.random();
    const geo = own(new THREE.BufferGeometry());
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = own(new THREE.PointsMaterial({ color: "#ffb347", size: 0.07, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    if (N) g.add(new THREE.Points(geo, mat));
    const light = low ? null : new THREE.PointLight("#ff8a3a", 10, 10, 1.7);
    if (light) {
      light.position.set(0, 1.2, 1.2);
      g.add(light);
    }
    updaters.push((_, t) => {
      mouthMat.color.setHSL(0.07, 1, 0.5 + Math.sin(t * 11) * 0.06 + Math.sin(t * 5.3) * 0.05);
      if (light) light.intensity = 9 + Math.sin(t * 13) * 2 + Math.sin(t * 7.7) * 1.5;
      for (let i = 0; i < N; i++) {
        // Percikan dari landasan (seperti dipukul) & dari mulut tungku.
        const life = (t * 0.9 + seed[i]) % 1;
        const a = seed[i] * 40;
        const fromAnvil = i % 2 === 0;
        pos[i * 3] = (fromAnvil ? 0 : 0) + Math.cos(a) * life * 0.9;
        pos[i * 3 + 1] = (fromAnvil ? 0.9 : 0.8) + life * 1.4 - life * life * 1.8;
        pos[i * 3 + 2] = (fromAnvil ? 1.6 : 0.6) + Math.sin(a) * life * 0.9;
      }
      if (N) geo.attributes.position.needsUpdate = true;
    });
    g.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    for (const [lx, lz, r] of [
      [0, -0.4, 1.3],
      [0, 1.6, 0.55],
      [-2.2, 0.9, 0.8],
    ] as [number, number, number][]) {
      v.set(lx, 0, lz).applyMatrix4(g.matrixWorld);
      block(v.x, v.z, r);
    }
  }

  // ---------------------------------------------------------------- 6. Hall of Memories: portico kuil, kubah & spanduk KINFOLK
  {
    const hx = ctx.hall.x;
    const hz = ctx.hall.z;
    const front = hx + 4; // dinding depan (menghadap timur)
    const hy = heightAt(hx, hz);
    // Tangga lebar ke portico.
    for (let i = 0; i < 3; i++) mesh(new THREE.BoxGeometry(1.0, 0.18, 9.6 - i * 0.6), marble, front + 3.4 - i * 0.9, hy + 0.09 + i * 0.18, hz, 0);
    mesh(new THREE.BoxGeometry(2.6, 0.54, 9.6), marble, front + 1.3, hy + 0.27, hz, 0);
    // Panggung & tangga portico padat (bukan permukaan pijak) → NPC & pemain tidak berjalan menembusnya.
    for (let z = -4.4; z <= 4.4; z += 1.1) for (const x of [front + 0.7, front + 1.9, front + 3.0]) block(x, hz + z, 0.6);
    // Pilar tinggi + entablatur + pediment.
    const cols: THREE.Matrix4[] = [];
    for (const z of [-4.1, -2.9, 2.9, 4.1]) {
      cols.push(M(front + 2.2, hy + 0.54 + 2.9, hz + z, 0, 0.36, 5.8, 0.36));
      block(front + 2.2, hz + z, 0.45);
    }
    instanced(new THREE.CylinderGeometry(1, 1.1, 1, 16), marble, cols);
    mesh(new THREE.BoxGeometry(2.8, 0.6, 10), stoneWarm, front + 1.4, hy + 6.6, hz, 0);
    // Pediment segitiga (ekstrusi): alas 10 m sepanjang muka kuil, tinggi 1,7 m.
    const tri = new THREE.Shape([new THREE.Vector2(-5, 0), new THREE.Vector2(5, 0), new THREE.Vector2(0, 1.7)]);
    const pedGeo = new THREE.ExtrudeGeometry(tri, { depth: 2.6, bevelEnabled: false }).translate(0, 0, -1.3).rotateY(-Math.PI / 2);
    mesh(pedGeo, stoneWarm, front + 1.4, hy + 6.9, hz, 0);
    mesh(new THREE.BoxGeometry(0.08, 0.5, 4.6), goldMat, front + 2.85, hy + 7.4, hz, 0);
    // Kubah di atas atap.
    mesh(new THREE.CylinderGeometry(2.3, 2.3, 1.1, 16), stoneWarm, hx, hy + 6.6, hz, 0);
    mesh(new THREE.SphereGeometry(2.3, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), own(new THREE.MeshStandardMaterial({ color: "#5b7fa8", roughness: 0.4, metalness: 0.5 })), hx, hy + 7.15, hz, 0);
    mesh(new THREE.ConeGeometry(0.25, 1.4, 8), goldMat, hx, hy + 10.1, hz, 0);
    // Spanduk KINFOLK berkibar (vertex shader).
    const bannerTex = own(
      ctx.canvasTexture(256, 640, (g) => {
        const grd = g.createLinearGradient(0, 0, 0, 640);
        grd.addColorStop(0, "#7f1d1d");
        grd.addColorStop(1, "#3b0a0a");
        g.fillStyle = grd;
        g.fillRect(0, 0, 256, 640);
        g.strokeStyle = "#e8b94a";
        g.lineWidth = 10;
        g.strokeRect(14, 14, 228, 600);
        g.fillStyle = "#e8b94a";
        // Lambang: bulan sabit + bintang.
        g.beginPath();
        g.arc(128, 150, 58, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#5a1414";
        g.beginPath();
        g.arc(150, 136, 52, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#e8b94a";
        g.font = "700 46px Georgia, serif";
        g.textAlign = "center";
        "KINFOLK".split("").forEach((ch, i) => g.fillText(ch, 128, 270 + i * 50));
        g.beginPath();
        g.moveTo(14, 614);
        g.lineTo(128, 640);
        g.lineTo(242, 614);
        g.fill();
      }),
    );
    bannerTex.colorSpace = THREE.SRGBColorSpace;
    const flagMat = own(
      new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.85, side: THREE.DoubleSide }),
    );
    const wave = { value: 0 };
    flagMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWave = wave;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float uWave;")
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          float k = (1.0 - uv.y);
          transformed.z += sin(uWave * 2.6 + position.y * 2.4 + position.x * 3.0) * 0.16 * (0.4 + k);
          transformed.x += sin(uWave * 1.9 + position.y * 1.7) * 0.05 * k;`,
        );
    };
    for (const z of [-6.4, 6.4]) {
      const px = front + 3.6;
      const py = heightAt(px, hz + z);
      mesh(new THREE.CylinderGeometry(0.08, 0.1, 8.2, 8), iron, px, py + 4.1, hz + z, 0);
      mesh(new THREE.SphereGeometry(0.16, 10, 8), goldMat, px, py + 8.3, hz + z, 0);
      mesh(new THREE.BoxGeometry(0.06, 0.06, 1.7), iron, px, py + 7.85, hz + z, 0);
      const flag = mesh(new THREE.PlaneGeometry(1.4, 3.5, 6, 14), flagMat, px + 0.04, py + 6.05, hz + z, Math.PI / 2);
      flag.castShadow = false;
      block(px, hz + z, 0.25);
    }
    updaters.push((_, t) => {
      wave.value = t;
    });
  }

  // ---------------------------------------------------------------- 7. Flora: semak berbunga, batu berlumut, kelopak melayang
  {
    const bushes: THREE.Matrix4[] = [];
    const flowers: THREE.Matrix4[][] = [[], [], [], [], []];
    const rocks: THREE.Matrix4[] = [];
    // Kota kerajaan berlantai batu penuh: tanpa semak/bunga/batu liar di dalam tembok (flora hanya di luar benteng).
    for (let tries = 0; tries < 0 && bushes.length < (low ? 70 : 140); tries++) {
      const a = rr() * Math.PI * 2;
      const d = P.r + 6 + rr() * 16;
      const x = P.x + Math.cos(a) * d;
      const z = P.z + Math.sin(a) * d;
      const dp = distToPaths(x, z);
      // Di pinggir jalan (2,5–6 m) atau berkelompok acak di padang dekat kota.
      if (dp < 2.5 || (dp > 6 && rr() < 0.75)) continue;
      if (Math.hypot(x - ctx.hall.x, z - ctx.hall.z) < 9 || Math.hypot(x - ctx.market.x, z - ctx.market.z) < 11 || Math.hypot(x - ctx.forge.x, z - ctx.forge.z) < 10) continue;
      const y = heightAt(x, z);
      const s = 0.32 + rr() * 0.4;
      bushes.push(M(x, y + s * 0.45, z, rr() * 6, s * 1.3, s, s * 1.2));
      const n = 4 + Math.floor(rr() * 6);
      const col = Math.floor(rr() * 5);
      for (let k = 0; k < n; k++) {
        const fa = rr() * Math.PI * 2;
        const fd = s * (0.5 + rr() * 0.6);
        flowers[col].push(M(x + Math.cos(fa) * fd, y + s * (0.55 + rr() * 0.4), z + Math.sin(fa) * fd, 0, 0.09, 0.09, 0.09));
      }
      if (rr() < 0.18) {
        const rs = 0.5 + rr() * 0.9;
        rocks.push(new THREE.Matrix4().compose(new THREE.Vector3(x + 1.2, y + rs * 0.3, z - 0.8), new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(), rr() * 6, rr())), new THREE.Vector3(rs * 1.3, rs * 0.8, rs)));
      }
    }
    const bushMat = own(new THREE.MeshStandardMaterial({ color: "#3f7a34", roughness: 0.9, flatShading: true }));
    instanced(new THREE.IcosahedronGeometry(1, 1), bushMat, bushes);
    const flowerCols = ["#f472b6", "#fde047", "#f8fafc", "#a78bfa", "#fb7185"].map((c) => own(new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.25, roughness: 0.6 })));
    flowers.forEach((list, i) => instanced(new THREE.IcosahedronGeometry(1, 0), flowerCols[i], list, false));
    // Batu berlumut: batu abu-abu dengan "topi" lumut hijau.
    const mossRock = own(new THREE.MeshStandardMaterial({ color: "#7d8277", roughness: 0.95, flatShading: true }));
    const moss = own(new THREE.MeshStandardMaterial({ color: "#4f7d3a", roughness: 1, flatShading: true }));
    instanced(new THREE.DodecahedronGeometry(1, 0), mossRock, rocks);
    instanced(
      new THREE.DodecahedronGeometry(1, 0),
      moss,
      rocks.map((m) => {
        const p = new THREE.Vector3();
        const q = new THREE.Quaternion();
        const s = new THREE.Vector3();
        m.decompose(p, q, s);
        return new THREE.Matrix4().compose(p.add(new THREE.Vector3(0, s.y * 0.45, 0)), q, s.multiplyScalar(0.82).setY(s.y * 0.35));
      }),
      false,
    );
    // Kelopak bunga & daun gugur melayang perlahan di atas kota.
    if (!low) {
      const N = 140;
      const pos = new Float32Array(N * 3);
      const seed = new Float32Array(N * 3);
      for (let i = 0; i < N * 3; i++) seed[i] = Math.random();
      const geo = own(new THREE.BufferGeometry());
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const mat = own(new THREE.PointsMaterial({ color: "#fbcfe8", size: 0.12, transparent: true, opacity: 0.85, depthWrite: false }));
      root.add(new THREE.Points(geo, mat));
      updaters.push((_, t) => {
        for (let i = 0; i < N; i++) {
          const life = (t * (0.025 + seed[i * 3] * 0.03) + seed[i * 3 + 1]) % 1;
          const a = seed[i * 3 + 2] * Math.PI * 2;
          const d = 6 + seed[i * 3] * 34;
          pos[i * 3] = P.x + Math.cos(a) * d + Math.sin(t * 0.7 + i) * 1.2 + life * 6;
          pos[i * 3 + 1] = ground + 9 - life * 9;
          pos[i * 3 + 2] = P.z + Math.sin(a) * d + Math.cos(t * 0.5 + i) * 1.2;
        }
        geo.attributes.position.needsUpdate = true;
      });
    }
  }
}
