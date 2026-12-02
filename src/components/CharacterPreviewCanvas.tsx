import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  afterDraw,
  buildRunnerMesh,
  createContactShadowTexture,
  createStudioEnvironment,
  detectSoftwareWebGL,
  disposeObjectTree,
  loadDataUrlTexture,
  RunnerRig,
} from '../game/threeHelpers';
import { CharacterConfig } from '../types/game';

interface CharacterPreviewCanvasProps {
  character: CharacterConfig;
  trickTrigger?: number;
  mode?: 'showcase' | 'busted';
  skinUrl?: string;
}

export function CharacterPreviewCanvas({
  character,
  trickTrigger = 0,
  mode = 'showcase',
  skinUrl,
}: CharacterPreviewCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const charRef = useRef(character);
  charRef.current = character;

  const skinUrlRef = useRef(skinUrl);
  skinUrlRef.current = skinUrl;

  const modeRef = useRef(mode);
  modeRef.current = mode;

  const rebuildRef = useRef<(() => void) | null>(null);
  const trickTimeRef = useRef(0);

  useEffect(() => {
    rebuildRef.current?.();
  }, [character.id, skinUrl]);

  useEffect(() => {
    if (trickTrigger > 0) {
      trickTimeRef.current = 0.75;
    }
  }, [trickTrigger]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, powerPreference: 'high-performance' });
    } catch {
      return;
    }

    const width = container.clientWidth || 358;
    const height = container.clientHeight || 224;
    const canvas = renderer.domElement;
    canvas.className = 'w-full h-full block';
    canvas.setAttribute('aria-label', '3D runner preview');
    container.appendChild(canvas);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(modeRef.current === 'busted' ? 0x221620 : 0x1d1f28);
    const envTex = createStudioEnvironment(renderer, scene);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 50);
    camera.position.set(0, 2.0, 4.4);
    camera.lookAt(0, 1.25, 0);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 0.95));
    const dirLight = new THREE.DirectionalLight(
      modeRef.current === 'busted' ? 0xffd6d6 : 0xfffbeb,
      1.15
    );
    dirLight.position.set(4, 6, 5);
    scene.add(dirLight);

    // Turntable Pedestal
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.3, 1.45, 0.25, 28),
      new THREE.MeshStandardMaterial({
        color: modeRef.current === 'busted' ? 0xba1a1a : 0x1d63ff,
        roughness: 0.35,
        metalness: 0.4,
      })
    );
    pedestal.position.y = -0.12;
    scene.add(pedestal);

    const rimRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.32, 0.04, 10, 32),
      new THREE.MeshStandardMaterial({ color: 0xffb800, roughness: 0.25, metalness: 0.75 })
    );
    rimRing.rotation.x = Math.PI / 2;
    rimRing.position.y = 0.01;
    scene.add(rimRing);

    const shadowTex = createContactShadowTexture();
    let runnerRig: RunnerRig = buildRunnerMesh(charRef.current, shadowTex, false);
    scene.add(runnerRig.root);

    let activeSkinTex: THREE.Texture | null = null;
    let cancelSkinLoad: (() => void) | null = null;
    const applySkin = () => {
      cancelSkinLoad?.();
      cancelSkinLoad = null;
      if (activeSkinTex) {
        activeSkinTex.dispose();
        activeSkinTex = null;
      }
      const url = skinUrlRef.current;
      if (url && url.startsWith('data:image/')) {
        cancelSkinLoad = loadDataUrlTexture(url, (tex) => {
          activeSkinTex = tex;
          runnerRig.jacketMat.map = tex;
          runnerRig.jacketMat.color.setHex(0xffffff);
          runnerRig.jacketMat.needsUpdate = true;
        });
      } else {
        runnerRig.jacketMat.map = null;
        runnerRig.jacketMat.color.setHex(charRef.current.primaryColor);
        runnerRig.jacketMat.needsUpdate = true;
      }
    };
    applySkin();

    rebuildRef.current = () => {
      scene.remove(runnerRig.root);
      disposeObjectTree(runnerRig.root);
      runnerRig = buildRunnerMesh(charRef.current, shadowTex, false);
      scene.add(runnerRig.root);
      applySkin();
    };

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 358;
      const h = container.clientHeight || 224;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    window.addEventListener('resize', onResize);

    let frameId = 0;
    let timerId = 0;
    let disposed = false;
    let last = performance.now();

    function tick(now: number) {
      if (disposed) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      const t = now * 0.004;

      if (modeRef.current === 'busted') {
        // Playful caught/panting & head-shake animation
        runnerRig.root.rotation.y = Math.sin(t * 0.8) * 0.45;
        runnerRig.root.position.y = Math.abs(Math.sin(t * 1.4)) * 0.03;
        runnerRig.bodyGroup.rotation.x = 0.16 + Math.sin(t * 1.8) * 0.05;
        runnerRig.bodyGroup.rotation.z = Math.sin(t * 1.1) * 0.06;
        runnerRig.armL.rotation.x = -0.35 + Math.sin(t * 1.8) * 0.15;
        runnerRig.armR.rotation.x = -0.35 - Math.sin(t * 1.8) * 0.15;
        runnerRig.legL.rotation.x = 0.1;
        runnerRig.legR.rotation.x = -0.1;
      } else {
        runnerRig.root.rotation.y += dt * 1.15;

        if (trickTimeRef.current > 0) {
          trickTimeRef.current = Math.max(0, trickTimeRef.current - dt);
          const progress = 1 - trickTimeRef.current / 0.75;
          const arcY = Math.sin(progress * Math.PI) * 0.9;
          runnerRig.root.position.y = arcY;
          const style = charRef.current.jumpStyle;
          if (style === 'spin') {
            runnerRig.bodyGroup.rotation.y = progress * Math.PI * 2;
            runnerRig.bodyGroup.rotation.x = 0;
          } else if (style === 'corkscrew') {
            runnerRig.bodyGroup.rotation.y = progress * Math.PI * 2;
            runnerRig.bodyGroup.rotation.x = -progress * Math.PI * 2;
          } else {
            runnerRig.bodyGroup.rotation.x = -progress * Math.PI * 2;
            runnerRig.bodyGroup.rotation.y = 0;
          }
        } else {
          runnerRig.root.position.y = Math.abs(Math.sin(t)) * 0.08;
          runnerRig.bodyGroup.rotation.set(0, 0, 0);
          runnerRig.armL.rotation.x = Math.sin(t * 1.5) * 0.25;
          runnerRig.armR.rotation.x = -Math.sin(t * 1.5) * 0.25;
          runnerRig.legL.rotation.x = -Math.sin(t * 1.5) * 0.2;
          runnerRig.legR.rotation.x = Math.sin(t * 1.5) * 0.2;
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(renderer, () => {
          if (!disposed) tick(performance.now());
        }, (id) => {
          timerId = id;
        });
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (isSoftwareGl) {
      tick(performance.now());
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelSkinLoad?.();
      if (activeSkinTex) activeSkinTex.dispose();
      cancelAnimationFrame(frameId);
      clearTimeout(timerId);
      window.removeEventListener('resize', onResize);
      envTex.dispose();
      shadowTex.dispose();
      disposeObjectTree(scene);
      renderer.dispose();
      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, []);

  return <div ref={mountRef} className="w-full h-full block" />;
}
