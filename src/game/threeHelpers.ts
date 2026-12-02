import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CharacterConfig } from '../types/game';

export const LANE_X = [-2.7, 0, 2.7] as const;
export const TRACK_LENGTH = 20;
export const TRACK_COUNT = 9;

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export function afterDraw(
  renderer: THREE.WebGLRenderer,
  cb: () => void,
  registerTimer: (id: number) => void
) {
  const gl = renderer.getContext() as WebGL2RenderingContext | null;
  if (!gl || typeof gl.fenceSync !== 'function') {
    const id = window.setTimeout(cb, 80);
    registerTimer(id);
    return;
  }
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  const poll = () => {
    const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
    if (state === gl.UNSIGNALED) {
      const id = window.setTimeout(poll, 5);
      registerTimer(id);
    } else {
      if (sync) gl.deleteSync(sync);
      const id = window.setTimeout(cb, 80);
      registerTimer(id);
    }
  };
  const id = window.setTimeout(poll, 5);
  registerTimer(id);
}

export function createStudioEnvironment(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmremGenerator.dispose();
  return envTex;
}

export function createTrackBedTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle ballast pebbles
  for (let i = 0; i < 650; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const shade = 58 + (i % 40);
    ctx.fillStyle = `rgb(${shade}, ${shade + 8}, ${shade + 22})`;
    ctx.fillRect(x, y, 3, 3);
  }

  // Lane divider lines
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(84, 0, 2, 256);
  ctx.fillRect(170, 0, 2, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createHazardStripeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#EF4444';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#FFFFFF';
  for (let x = -64; x < 320; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 24, 0);
    ctx.lineTo(x + 48, 64);
    ctx.lineTo(x + 24, 64);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createWindowGridTexture(baseHex: string, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 256);

  for (let row = 12; row < 244; row += 22) {
    for (let col = 10; col < 118; col += 22) {
      const lit = (row * 7 + col * 13) % 5 !== 0;
      ctx.fillStyle = lit ? '#FEF08A' : '#1E293B';
      ctx.fillRect(col, row, 14, 14);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createWoodCrateTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  // Warm timber base
  ctx.fillStyle = '#B45309';
  ctx.fillRect(0, 0, 128, 128);

  // Horizontal planks
  ctx.fillStyle = '#92400E';
  for (let y = 16; y < 128; y += 26) {
    ctx.fillRect(0, y, 128, 3);
  }

  // Diagonal cross-brace
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(10, 118);
  ctx.lineTo(118, 10);
  ctx.stroke();

  // Outer wooden border frame
  ctx.strokeStyle = '#78350F';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 114, 114);

  // Corner bolts
  ctx.fillStyle = '#CBD5E1';
  for (const bx of [14, 114]) {
    for (const by of [14, 114]) {
      ctx.beginPath();
      ctx.arc(bx, by, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createTunnelWallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Dark slate subway concrete
  ctx.fillStyle = '#1E293B';
  ctx.fillRect(0, 0, 256, 256);

  // Tile grid lines
  ctx.fillStyle = '#0F172A';
  for (let y = 0; y < 256; y += 32) {
    ctx.fillRect(0, y, 256, 2);
  }
  for (let x = 0; x < 256; x += 64) {
    ctx.fillRect(x, 0, 2, 256);
  }

  // Amber safety stripe
  ctx.fillStyle = '#F59E0B';
  ctx.fillRect(0, 168, 256, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(12, 14, 22, 0.55)');
  grad.addColorStop(1, 'rgba(12, 14, 22, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface RunnerRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  flameL: THREE.Mesh;
  flameR: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  jacketMat: THREE.MeshStandardMaterial;
}

export function loadDataUrlTexture(
  dataUrl: string,
  onReady: (tex: THREE.Texture) => void
): () => void {
  let cancelled = false;
  const img = new Image();
  img.onload = () => {
    if (cancelled) return;
    const tex = new THREE.Texture(img);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    onReady(tex);
  };
  img.src = dataUrl;
  return () => {
    cancelled = true;
  };
}

export function buildRunnerMesh(
  charConfig: Pick<
    CharacterConfig,
    'id' | 'primaryColor' | 'accentColor' | 'skinColor' | 'pantsColor' | 'shoeColor'
  >,
  shadowTex?: THREE.CanvasTexture,
  isInspector = false
): RunnerRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const jacketMat = new THREE.MeshStandardMaterial({
    color: charConfig.primaryColor,
    roughness: 0.65,
    metalness: 0.1,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: charConfig.accentColor,
    roughness: 0.3,
    metalness: 0.55,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: charConfig.skinColor,
    roughness: 0.8,
    metalness: 0.02,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: charConfig.pantsColor,
    roughness: 0.78,
    metalness: 0.05,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: charConfig.shoeColor,
    roughness: 0.4,
    metalness: 0.25,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: 0xf8fafc,
    roughness: 0.5,
    metalness: 0.1,
  });

  // 1. Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.88, 0.46), jacketMat);
  torso.position.y = 1.24;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // 2. Chest stripe / collar trim
  const chestTrim = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.18, 0.48), accentMat);
  chestTrim.position.y = 1.48;
  bodyGroup.add(chestTrim);

  // 3. Jetpack / Backpack with twin thruster nozzles
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.64, 0.24), accentMat);
  pack.position.set(0, 1.28, 0.32);
  pack.castShadow = true;
  bodyGroup.add(pack);

  const nozzleGeo = new THREE.CylinderGeometry(0.11, 0.14, 0.22, 10);
  const nozzleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.8, roughness: 0.25 });
  const nozzleL = new THREE.Mesh(nozzleGeo, nozzleMat);
  nozzleL.position.set(-0.16, 0.94, 0.34);
  bodyGroup.add(nozzleL);

  const nozzleR = new THREE.Mesh(nozzleGeo, nozzleMat);
  nozzleR.position.set(0.16, 0.94, 0.34);
  bodyGroup.add(nozzleR);

  // 4. Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.54, 0.54), skinMat);
  head.position.y = 2.04;
  head.castShadow = true;
  bodyGroup.add(head);

  // 5. Character-specific headwear / visor
  if (isInspector) {
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.72), pantsMat);
    brim.position.set(0, 2.31, -0.06);
    bodyGroup.add(brim);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.58), jacketMat);
    crown.position.set(0, 2.42, 0);
    bodyGroup.add(crown);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.06), accentMat);
    badge.position.set(0, 2.42, -0.3);
    bodyGroup.add(badge);
  } else if (charConfig.id === 'nova') {
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.22, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.4, metalness: 0.9, roughness: 0.1 })
    );
    visor.position.set(0, 2.08, -0.22);
    bodyGroup.add(visor);
    const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.24, 0.6), jacketMat);
    helmet.position.set(0, 2.34, 0);
    bodyGroup.add(helmet);
  } else if (charConfig.id === 'kicks') {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.14, 0.18), accentMat);
    band.position.set(0, 2.34, 0);
    bodyGroup.add(band);
    const cupGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.1, 12);
    cupGeo.rotateZ(Math.PI / 2);
    const cupL = new THREE.Mesh(cupGeo, accentMat);
    cupL.position.set(-0.31, 2.05, 0);
    bodyGroup.add(cupL);
    const cupR = new THREE.Mesh(cupGeo, accentMat);
    cupR.position.set(0.31, 2.05, 0);
    bodyGroup.add(cupR);
  } else if (charConfig.id === 'volt') {
    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 4), accentMat);
    crest.position.set(0, 2.48, -0.05);
    bodyGroup.add(crest);
    const mask = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.18, 0.58), accentMat);
    mask.position.set(0, 2.15, -0.02);
    bodyGroup.add(mask);
  } else {
    // Dash cap
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 0.64), accentMat);
    cap.position.set(0, 2.34, -0.04);
    bodyGroup.add(cap);
    const bill = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.08, 0.24), jacketMat);
    bill.position.set(0, 2.27, -0.36);
    bodyGroup.add(bill);
  }

  // 6 & 7. Pivoted Arms + Hands
  const armL = new THREE.Group();
  armL.position.set(-0.52, 1.56, 0);
  const armMeshL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.66, 0.24), jacketMat);
  armMeshL.position.y = -0.32;
  armMeshL.castShadow = true;
  armL.add(armMeshL);
  const handL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.2), skinMat);
  handL.position.y = -0.7;
  armL.add(handL);
  bodyGroup.add(armL);

  const armR = new THREE.Group();
  armR.position.set(0.52, 1.56, 0);
  const armMeshR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.66, 0.24), jacketMat);
  armMeshR.position.y = -0.32;
  armMeshR.castShadow = true;
  armR.add(armMeshR);
  const handR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.2), skinMat);
  handR.position.y = -0.7;
  armR.add(handR);
  bodyGroup.add(armR);

  // 8 & 9. Pivoted Legs + Sneakers
  const legL = new THREE.Group();
  legL.position.set(-0.2, 0.82, 0);
  const legMeshL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.68, 0.28), pantsMat);
  legMeshL.position.y = -0.34;
  legMeshL.castShadow = true;
  legL.add(legMeshL);
  const shoeL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.44), shoeMat);
  shoeL.position.set(0, -0.72, -0.07);
  legL.add(shoeL);
  const soleL = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.06, 0.45), soleMat);
  soleL.position.set(0, -0.8, -0.07);
  legL.add(soleL);
  bodyGroup.add(legL);

  const legR = new THREE.Group();
  legR.position.set(0.2, 0.82, 0);
  const legMeshR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.68, 0.28), pantsMat);
  legMeshR.position.y = -0.34;
  legMeshR.castShadow = true;
  legR.add(legMeshR);
  const shoeR = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.44), shoeMat);
  shoeR.position.set(0, -0.72, -0.07);
  legR.add(shoeR);
  const soleR = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.06, 0.45), soleMat);
  soleR.position.set(0, -0.8, -0.07);
  legR.add(soleR);
  bodyGroup.add(legR);

  // 10. Jetpack thruster flames
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xff6b00 });
  const flameL = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.65, 8), flameMat);
  flameL.rotation.x = Math.PI;
  flameL.position.set(-0.16, 0.56, 0.34);
  flameL.visible = false;
  bodyGroup.add(flameL);

  const flameR = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.65, 8), flameMat);
  flameR.rotation.x = Math.PI;
  flameR.position.set(0.16, 0.56, 0.34);
  flameR.visible = false;
  bodyGroup.add(flameR);

  // Contact shadow disc
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex || null,
    color: 0x0c0e16,
    transparent: true,
    opacity: shadowTex ? 0.85 : 0.35,
    depthWrite: false,
  });
  const shadowDisc = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.03;
  root.add(shadowDisc);

  return { root, bodyGroup, armL, armR, legL, legR, flameL, flameR, shadowDisc, jacketMat };
}

export function disposeObjectTree(obj: THREE.Object3D) {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.geometry?.dispose();
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material?.dispose();
      }
    }
  });
}
