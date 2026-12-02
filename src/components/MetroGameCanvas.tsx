import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import {
  afterDraw,
  buildRunnerMesh,
  createContactShadowTexture,
  createHazardStripeTexture,
  createStudioEnvironment,
  createTrackBedTexture,
  createTunnelWallTexture,
  createWindowGridTexture,
  createWoodCrateTexture,
  detectSoftwareWebGL,
  disposeObjectTree,
  LANE_X,
  loadDataUrlTexture,
  RunnerRig,
  TRACK_COUNT,
  TRACK_LENGTH,
} from '../game/threeHelpers';
import { ActiveEffects, HudSnapshot, RunSummary, SaveData } from '../types/game';
import { SFX, triggerVibration } from '../utils/audio';
import { CHARACTERS } from '../utils/storage';

export type EngineMode = 'HOME' | 'PLAYING' | 'PAUSED' | 'GAMEOVER';

export interface GameEngineHandle {
  startRun: () => void;
  pauseRun: () => void;
  resumeRun: () => void;
  goHome: () => void;
  activateHeadstart: () => boolean;
}

interface MetroGameCanvasProps {
  saveData: SaveData;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onGameOver: (summary: RunSummary) => void;
  onRequestPause: () => void;
  onConsumeHeadstart: () => void;
}

interface ObstacleEntity {
  mesh: THREE.Group;
  lane: number;
  type: 'train' | 'low_barrier' | 'high_sign' | 'low_crate' | 'tall_crate';
  minY: number;
  maxY: number;
  halfDepth: number;
  speedOffset: number;
}

interface CoinEntity {
  mesh: THREE.Mesh;
}

interface PowerupEntity {
  mesh: THREE.Group;
  type: keyof ActiveEffects;
  label: string;
  baseDuration: number;
}

// Pre-allocated math helpers outside the render loop (zero GC)
const _camTargetPos = new THREE.Vector3();
const _camLookTarget = new THREE.Vector3();
const _playerTargetVec = new THREE.Vector3();
const _openSkyColor = new THREE.Color(0x7dd3fc);
const _tunnelSkyColor = new THREE.Color(0x161b2e);
const _currentSkyColor = new THREE.Color(0x7dd3fc);

export const MetroGameCanvas = forwardRef<GameEngineHandle, MetroGameCanvasProps>(
  function MetroGameCanvas(
    { saveData, onHudUpdate, onGameOver, onRequestPause, onConsumeHeadstart },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [webglUnavailable, setWebglUnavailable] = useState(false);

    // Refs synced with latest React props
    const saveDataRef = useRef(saveData);
    saveDataRef.current = saveData;

    const callbacksRef = useRef({
      onHudUpdate,
      onGameOver,
      onRequestPause,
      onConsumeHeadstart,
    });
    callbacksRef.current = {
      onHudUpdate,
      onGameOver,
      onRequestPause,
      onConsumeHeadstart,
    };

    const actionsRef = useRef<GameEngineHandle | null>(null);
    const rebuildCharRef = useRef<(() => void) | null>(null);
    const applyQualityRef = useRef<(() => void) | null>(null);
    const applyBackdropRef = useRef<(() => void) | null>(null);

    useImperativeHandle(ref, () => ({
      startRun: () => actionsRef.current?.startRun(),
      pauseRun: () => actionsRef.current?.pauseRun(),
      resumeRun: () => actionsRef.current?.resumeRun(),
      goHome: () => actionsRef.current?.goHome(),
      activateHeadstart: () => actionsRef.current?.activateHeadstart() ?? false,
    }));

    // Rebuild 3D runner mesh when selected character or custom AI skin changes
    useEffect(() => {
      rebuildCharRef.current?.();
    }, [saveData.selectedCharacter, saveData.appliedSkinUrl]);

    // Apply custom AI station backdrop when changed
    useEffect(() => {
      applyBackdropRef.current?.();
    }, [saveData.appliedBackdropUrl]);

    // Apply graphics quality updates cleanly
    useEffect(() => {
      applyQualityRef.current?.();
    }, [saveData.graphicsQuality]);

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareWebGL();
      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
        });
      } catch {
        setWebglUnavailable(true);
        return;
      }

      const canvas = renderer.domElement;
      canvas.className = 'game-canvas-surface';
      canvas.setAttribute('aria-label', 'Metro Dash 3D game world');
      container.appendChild(canvas);

      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.shadowMap.enabled = !isSoftwareGl && saveDataRef.current.graphicsQuality === 'high';
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setPixelRatio(
        isSoftwareGl
          ? 1
          : saveDataRef.current.graphicsQuality === 'high'
          ? Math.min(window.devicePixelRatio || 1, 2)
          : 1
      );
      renderer.setSize(window.innerWidth, window.innerHeight);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x7dd3fc);
      scene.fog = new THREE.Fog(0x7dd3fc, 36, 115);

      const envTexture = createStudioEnvironment(renderer, scene);
      const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

      const camera = new THREE.PerspectiveCamera(
        62,
        window.innerWidth / window.innerHeight,
        0.1,
        160
      );
      camera.position.set(0, 5.2, 8.5);
      camera.lookAt(0, 1.8, -10);

      // Lighting rig: cool sky/ground Hemisphere + warm Directional Key Light
      const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x334155, 0.85);
      scene.add(hemiLight);

      const dirLight = new THREE.DirectionalLight(0xfffbeb, 1.15);
      dirLight.position.set(14, 24, 12);
      dirLight.castShadow = !isSoftwareGl && saveDataRef.current.graphicsQuality === 'high';
      dirLight.shadow.mapSize.width = 1024;
      dirLight.shadow.mapSize.height = 1024;
      dirLight.shadow.camera.near = 2;
      dirLight.shadow.camera.far = 80;
      dirLight.shadow.camera.left = -20;
      dirLight.shadow.camera.right = 20;
      dirLight.shadow.camera.top = 20;
      dirLight.shadow.camera.bottom = -20;
      dirLight.shadow.bias = -0.0005;
      dirLight.shadow.normalBias = 0.02;
      scene.add(dirLight);

      applyQualityRef.current = () => {
        const high = saveDataRef.current.graphicsQuality === 'high';
        renderer.setPixelRatio(
          isSoftwareGl ? 1 : high ? Math.min(window.devicePixelRatio || 1, 2) : 1
        );
        const shadowsOn = !isSoftwareGl && high;
        renderer.shadowMap.enabled = shadowsOn;
        dirLight.castShadow = shadowsOn;
      };

      // Procedural textures
      const bedTex = createTrackBedTexture(maxAnisotropy);
      const hazardTex = createHazardStripeTexture(maxAnisotropy);
      const woodCrateTex = createWoodCrateTexture(maxAnisotropy);
      const tunnelWallTex = createTunnelWallTexture(maxAnisotropy);
      const contactShadowTex = createContactShadowTexture();
      const buildingPalette = ['#3B82F6', '#EC4899', '#F59E0B', '#10B981', '#8B5CF6', '#06B6D4'];
      const buildingMats = buildingPalette.map(
        (hex) =>
          new THREE.MeshStandardMaterial({
            map: createWindowGridTexture(hex, maxAnisotropy),
            roughness: 0.75,
            metalness: 0.08,
          })
      );

      // Ground plane
      const groundMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.9,
        metalness: 0.05,
      });
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 240), groundMat);
      ground.rotation.x = -Math.PI / 2;
      ground.position.set(0, -0.06, -70);
      ground.receiveShadow = true;
      scene.add(ground);

      // Animated skyline clouds & distant elevated monorail
      const skylineClouds: THREE.Group[] = [];
      const cloudMat = new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.95,
        metalness: 0.0,
      });
      for (let c = 0; c < 6; c++) {
        const cloud = new THREE.Group();
        const puffA = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.4, 2.2), cloudMat);
        const puffB = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.8, 2.0), cloudMat);
        puffB.position.set(-0.6, 0.7, 0);
        const puffC = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 1.8), cloudMat);
        puffC.position.set(1.2, 0.4, 0.1);
        cloud.add(puffA, puffB, puffC);
        cloud.position.set(-28 + c * 12, 18 + (c % 3) * 2.5, -45 - (c % 2) * 18);
        scene.add(cloud);
        skylineClouds.push(cloud);
      }

      // Optional AI-generated station skyline backdrop billboard
      const backdropMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.92,
      });
      const backdropMesh = new THREE.Mesh(new THREE.PlaneGeometry(110, 48), backdropMat);
      backdropMesh.position.set(0, 22, -96);
      backdropMesh.visible = false;
      scene.add(backdropMesh);

      let activeBackdropTex: THREE.Texture | null = null;
      let cancelBackdropLoad: (() => void) | null = null;
      applyBackdropRef.current = () => {
        cancelBackdropLoad?.();
        cancelBackdropLoad = null;
        if (activeBackdropTex) {
          activeBackdropTex.dispose();
          activeBackdropTex = null;
        }
        const url = saveDataRef.current.appliedBackdropUrl;
        if (url && url.startsWith('data:image/')) {
          cancelBackdropLoad = loadDataUrlTexture(url, (tex) => {
            activeBackdropTex = tex;
            backdropMat.map = tex;
            backdropMat.needsUpdate = true;
            backdropMesh.visible = true;
          });
        } else {
          backdropMat.map = null;
          backdropMesh.visible = false;
        }
      };
      applyBackdropRef.current();

      // Track segments pool (6 open-city segments + 3 illuminated tunnel segments)
      const trackSegments: { group: THREE.Group; isTunnel: boolean }[] = [];
      const gravelMat = new THREE.MeshStandardMaterial({
        map: bedTex,
        roughness: 0.9,
        metalness: 0.05,
      });
      const railMat = new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        metalness: 0.85,
        roughness: 0.22,
      });
      const tieMat = new THREE.MeshStandardMaterial({
        color: 0x78350f,
        roughness: 0.85,
        metalness: 0.05,
      });
      const platformMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.7,
        metalness: 0.08,
      });
      const yellowLineMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        roughness: 0.5,
        metalness: 0.1,
      });
      const pillarMat = new THREE.MeshStandardMaterial({
        color: 0x1d63ff,
        roughness: 0.45,
        metalness: 0.3,
      });
      const tunnelWallMat = new THREE.MeshStandardMaterial({
        map: tunnelWallTex,
        roughness: 0.82,
        metalness: 0.12,
      });
      const tunnelCeilingMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.9,
        metalness: 0.15,
      });
      const tunnelLightMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

      function createTrackSegment(zPos: number, index: number) {
        const group = new THREE.Group();
        group.position.z = zPos;
        const isTunnel = index >= 6;

        const bed = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.2, TRACK_LENGTH), gravelMat);
        bed.position.y = -0.1;
        bed.receiveShadow = true;
        group.add(bed);

        const railGeo = new THREE.BoxGeometry(0.12, 0.14, TRACK_LENGTH);
        const tieGeo = new THREE.BoxGeometry(1.7, 0.08, 0.35);

        for (let l = 0; l < 3; l++) {
          const lx = LANE_X[l];
          const railL = new THREE.Mesh(railGeo, railMat);
          railL.position.set(lx - 0.65, 0.07, 0);
          group.add(railL);

          const railR = new THREE.Mesh(railGeo, railMat);
          railR.position.set(lx + 0.65, 0.07, 0);
          group.add(railR);

          for (let t = -TRACK_LENGTH / 2 + 1; t < TRACK_LENGTH / 2; t += 2) {
            const tie = new THREE.Mesh(tieGeo, tieMat);
            tie.position.set(lx, 0.02, t);
            tie.receiveShadow = true;
            group.add(tie);
          }
        }

        // Side subway platforms
        const platGeo = new THREE.BoxGeometry(4, 1.1, TRACK_LENGTH);
        const trimGeo = new THREE.BoxGeometry(0.25, 0.15, TRACK_LENGTH);

        const platL = new THREE.Mesh(platGeo, platformMat);
        platL.position.set(-7.1, 0.5, 0);
        platL.receiveShadow = true;
        group.add(platL);

        const trimL = new THREE.Mesh(trimGeo, yellowLineMat);
        trimL.position.set(-5.2, 1.06, 0);
        group.add(trimL);

        const platR = new THREE.Mesh(platGeo, platformMat);
        platR.position.set(7.1, 0.5, 0);
        platR.receiveShadow = true;
        group.add(platR);

        const trimR = new THREE.Mesh(trimGeo, yellowLineMat);
        trimR.position.set(5.2, 1.06, 0);
        group.add(trimR);

        if (isTunnel) {
          // Illuminated metro tunnel walls, ceiling, arch ribs, and warm ceiling strips
          const wallGeo = new THREE.BoxGeometry(0.8, 7.6, TRACK_LENGTH);
          const wallL = new THREE.Mesh(wallGeo, tunnelWallMat);
          wallL.position.set(-6.2, 3.8, 0);
          group.add(wallL);

          const wallR = new THREE.Mesh(wallGeo, tunnelWallMat);
          wallR.position.set(6.2, 3.8, 0);
          group.add(wallR);

          const ceiling = new THREE.Mesh(
            new THREE.BoxGeometry(13.4, 0.7, TRACK_LENGTH),
            tunnelCeilingMat
          );
          ceiling.position.set(0, 7.75, 0);
          group.add(ceiling);

          // Tunnel arch ribs & glowing overhead strip lights
          for (const rz of [-5, 5]) {
            const rib = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.55, 0.65), pillarMat);
            rib.position.set(0, 7.25, rz);
            group.add(rib);

            const lightBar = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.18, 0.45), tunnelLightMat);
            lightBar.position.set(0, 6.9, rz);
            group.add(lightBar);
          }

          // Portal header trim on tunnel entry/exit
          if (index === 6 || index === 8) {
            const portalZ = index === 6 ? TRACK_LENGTH / 2 - 0.4 : -TRACK_LENGTH / 2 + 0.4;
            const portal = new THREE.Mesh(new THREE.BoxGeometry(13.6, 1.1, 0.9), yellowLineMat);
            portal.position.set(0, 7.5, portalZ);
            group.add(portal);
          }
        } else {
          // Station pillars & overhead arch every other open segment
          if (index % 2 === 0) {
            const pillarGeo = new THREE.BoxGeometry(0.5, 5.5, 0.5);
            const pL = new THREE.Mesh(pillarGeo, pillarMat);
            pL.position.set(-5.6, 3.5, 0);
            pL.castShadow = true;
            group.add(pL);

            const pR = new THREE.Mesh(pillarGeo, pillarMat);
            pR.position.set(5.6, 3.5, 0);
            pR.castShadow = true;
            group.add(pR);

            const arch = new THREE.Mesh(new THREE.BoxGeometry(12, 0.6, 0.8), pillarMat);
            arch.position.set(0, 6.2, 0);
            group.add(arch);
          }

          // City buildings flanking the tracks
          for (const side of [-1, 1]) {
            const h = 11 + Math.random() * 14;
            const bMat = buildingMats[Math.floor(Math.random() * buildingMats.length)];
            const bldg = new THREE.Mesh(new THREE.BoxGeometry(7.2, h, TRACK_LENGTH - 2.2), bMat);
            bldg.position.set(side * (13.6 + Math.random() * 1.8), h / 2 - 0.5, 0);
            group.add(bldg);
          }
        }

        scene.add(group);
        return { group, isTunnel };
      }

      for (let i = 0; i < TRACK_COUNT; i++) {
        trackSegments.push(createTrackSegment(10 - i * TRACK_LENGTH, i));
      }

      // Player & Inspector rigs
      const getCharConfig = () =>
        CHARACTERS.find((c) => c.id === saveDataRef.current.selectedCharacter) || CHARACTERS[0];

      let playerRig: RunnerRig = buildRunnerMesh(getCharConfig(), contactShadowTex, false);
      scene.add(playerRig.root);

      let activeSkinTex: THREE.Texture | null = null;
      let cancelSkinLoad: (() => void) | null = null;
      const applyPlayerSkin = () => {
        cancelSkinLoad?.();
        cancelSkinLoad = null;
        if (activeSkinTex) {
          activeSkinTex.dispose();
          activeSkinTex = null;
        }
        const url = saveDataRef.current.appliedSkinUrl;
        if (url && url.startsWith('data:image/')) {
          cancelSkinLoad = loadDataUrlTexture(url, (tex) => {
            activeSkinTex = tex;
            playerRig.jacketMat.map = tex;
            playerRig.jacketMat.color.setHex(0xffffff);
            playerRig.jacketMat.needsUpdate = true;
          });
        } else {
          playerRig.jacketMat.map = null;
          playerRig.jacketMat.color.setHex(getCharConfig().primaryColor);
          playerRig.jacketMat.needsUpdate = true;
        }
      };
      applyPlayerSkin();

      rebuildCharRef.current = () => {
        const pos = playerRig.root.position.clone();
        scene.remove(playerRig.root);
        disposeObjectTree(playerRig.root);
        playerRig = buildRunnerMesh(getCharConfig(), contactShadowTex, false);
        playerRig.root.position.copy(pos);
        scene.add(playerRig.root);
        applyPlayerSkin();
      };

      const inspectorRig = buildRunnerMesh(
        {
          id: 'dash',
          primaryColor: 0x1e3a8a,
          accentColor: 0xfacc15,
          skinColor: 0xf5c6a5,
          pantsColor: 0x0f172a,
          shoeColor: 0x111827,
        },
        contactShadowTex,
        true
      );
      inspectorRig.root.scale.set(1.12, 1.12, 1.12);
      inspectorRig.root.position.set(0, 0, 4.2);
      scene.add(inspectorRig.root);

      // Shared Obstacle & Collectible geometries/materials
      const activeObstacles: ObstacleEntity[] = [];
      const activeCoins: CoinEntity[] = [];
      const activePowerups: PowerupEntity[] = [];

      const coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.14, 16);
      coinGeo.rotateX(Math.PI / 2);
      const coinMat = new THREE.MeshStandardMaterial({
        color: 0xffb800,
        emissive: 0x996500,
        emissiveIntensity: 0.35,
        metalness: 0.85,
        roughness: 0.18,
      });

      const trainColors = [0xef4444, 0x2563eb, 0x10b981, 0xf97316];
      const trainRoofMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.35 });
      const trainGlassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.85 });
      const headlightMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      const stripeMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.55, metalness: 0.1 });
      const crateMat = new THREE.MeshStandardMaterial({ map: woodCrateTex, roughness: 0.85, metalness: 0.05 });
      const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.6 });
      const signBoardMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4, metalness: 0.15 });

      function spawnTrain(lane: number, zPos: number, moving: boolean) {
        const group = new THREE.Group();
        const color = trainColors[Math.floor(Math.random() * trainColors.length)];
        const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.28 });

        const length = 12;
        const body = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.9, length), bodyMat);
        body.position.y = 1.65;
        body.castShadow = true;
        body.receiveShadow = true;
        group.add(body);

        const roof = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.3, length - 0.4), trainRoofMat);
        roof.position.y = 3.2;
        group.add(roof);

        const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.35, 0.3), postMat);
        bumper.position.set(0, 0.4, length / 2 + 0.05);
        group.add(bumper);

        const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.9, 0.12), trainGlassMat);
        windshield.position.set(0, 2.2, length / 2 + 0.02);
        group.add(windshield);

        const lightL = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), headlightMat);
        lightL.position.set(-0.65, 1.1, length / 2 + 0.06);
        group.add(lightL);

        const lightR = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), headlightMat);
        lightR.position.set(0.65, 1.1, length / 2 + 0.06);
        group.add(lightR);

        group.position.set(LANE_X[lane], 0, zPos);
        scene.add(group);

        activeObstacles.push({
          mesh: group,
          lane,
          type: 'train',
          minY: 0,
          maxY: 3.3,
          halfDepth: length / 2,
          speedOffset: moving ? 10 : 0,
        });
      }

      function spawnBarrier(lane: number, zPos: number) {
        const group = new THREE.Group();
        const board = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.65, 0.28), stripeMat);
        board.position.y = 0.85;
        board.castShadow = true;
        group.add(board);

        for (const sx of [-0.82, 0.82]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.1, 0.25), postMat);
          post.position.set(sx, 0.55, 0);
          group.add(post);
        }

        group.position.set(LANE_X[lane], 0, zPos);
        scene.add(group);

        activeObstacles.push({
          mesh: group,
          lane,
          type: 'low_barrier',
          minY: 0,
          maxY: 1.15,
          halfDepth: 0.4,
          speedOffset: 0,
        });
      }

      function spawnSignboard(lane: number, zPos: number) {
        const group = new THREE.Group();
        const board = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.9, 0.3), signBoardMat);
        board.position.y = 1.95;
        board.castShadow = true;
        group.add(board);

        const trim = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.16, 0.34), stripeMat);
        trim.position.y = 1.54;
        group.add(trim);

        for (const sx of [-0.95, 0.95]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.45, 0.2), postMat);
          post.position.set(sx, 1.22, 0);
          group.add(post);
        }

        group.position.set(LANE_X[lane], 0, zPos);
        scene.add(group);

        activeObstacles.push({
          mesh: group,
          lane,
          type: 'high_sign',
          minY: 1.35,
          maxY: 2.8,
          halfDepth: 0.4,
          speedOffset: 0,
        });
      }

      function spawnCrate(lane: number, zPos: number, stacked: boolean) {
        const group = new THREE.Group();
        const bottomCrate = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.15, 1.55), crateMat);
        bottomCrate.position.y = 0.575;
        bottomCrate.castShadow = true;
        bottomCrate.receiveShadow = true;
        group.add(bottomCrate);

        if (stacked) {
          const topCrate = new THREE.Mesh(new THREE.BoxGeometry(1.38, 1.1, 1.38), crateMat);
          topCrate.position.y = 1.7;
          topCrate.rotation.y = 0.12;
          topCrate.castShadow = true;
          topCrate.receiveShadow = true;
          group.add(topCrate);
        }

        group.position.set(LANE_X[lane], 0, zPos);
        scene.add(group);

        activeObstacles.push({
          mesh: group,
          lane,
          type: stacked ? 'tall_crate' : 'low_crate',
          minY: 0,
          maxY: stacked ? 2.28 : 1.18,
          halfDepth: 0.78,
          speedOffset: 0,
        });
      }

      function spawnCoinRow(lane: number, startZ: number, count: number, yHeight: number, arc: boolean) {
        for (let i = 0; i < count; i++) {
          const mesh = new THREE.Mesh(coinGeo, coinMat);
          const y = arc ? yHeight + Math.sin((i / Math.max(1, count - 1)) * Math.PI) * 1.85 : yHeight;
          mesh.position.set(LANE_X[lane], y, startZ - i * 2.2);
          scene.add(mesh);
          activeCoins.push({ mesh });
        }
      }

      const POWERUP_TYPES: { id: keyof ActiveEffects; label: string; color: number; duration: number }[] = [
        { id: 'magnet', label: 'Magnet', color: 0xef4444, duration: 9 },
        { id: 'jetpack', label: 'Jetpack', color: 0xf97316, duration: 6 },
        { id: 'sneakers', label: 'Sneakers', color: 0x22c55e, duration: 9 },
        { id: 'multiplier', label: '2x Score', color: 0xffb800, duration: 10 },
      ];

      function spawnPowerup(lane: number, zPos: number) {
        const cfg = POWERUP_TYPES[Math.floor(Math.random() * POWERUP_TYPES.length)];
        const group = new THREE.Group();
        const orb = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.55, 0),
          new THREE.MeshStandardMaterial({
            color: cfg.color,
            emissive: cfg.color,
            emissiveIntensity: 0.45,
            roughness: 0.25,
            metalness: 0.6,
          })
        );
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.75, 0.06, 8, 24),
          new THREE.MeshBasicMaterial({ color: 0xffffff })
        );
        ring.rotation.x = Math.PI / 2;
        group.add(orb, ring);
        group.position.set(LANE_X[lane], 1.25, zPos);
        scene.add(group);
        activePowerups.push({ mesh: group, type: cfg.id, label: cfg.label, baseDuration: cfg.duration });
      }

      function clearEntities() {
        for (const o of activeObstacles) {
          scene.remove(o.mesh);
          disposeObjectTree(o.mesh);
        }
        for (const c of activeCoins) {
          scene.remove(c.mesh);
        }
        for (const p of activePowerups) {
          scene.remove(p.mesh);
          disposeObjectTree(p.mesh);
        }
        activeObstacles.length = 0;
        activeCoins.length = 0;
        activePowerups.length = 0;
      }

      // Gameplay Loop State
      let mode: EngineMode = 'HOME';
      let currentLane = 1;
      let targetX: number = LANE_X[1];
      let playerY = 0;
      let velocityY = 0;
      let isJumping = false;
      let isSliding = false;
      let slideTimer = 0;
      let runTime = 0;
      let distance = 0;
      let speed = 19;
      let score = 0;
      let runCoins = 0;
      let coinCombo = 0;
      let spawnCooldown = 0;
      let headstartUsed = false;

      const activeEffects: ActiveEffects = {
        magnet: 0,
        jetpack: 0,
        sneakers: 0,
        multiplier: 0,
      };

      let lastHudEmit = 0;
      function emitHud(force = false) {
        const now = performance.now();
        if (!force && now - lastHudEmit < 65) return;
        lastHudEmit = now;
        const headstartWindow =
          mode === 'PLAYING' &&
          !headstartUsed &&
          runTime < 4.5 &&
          (saveDataRef.current.headstarts || 0) > 0 &&
          activeEffects.jetpack <= 0;

        callbacksRef.current.onHudUpdate({
          score: Math.floor(score),
          coins: runCoins,
          distance: Math.floor(distance),
          multiplier: activeEffects.multiplier > 0 ? 2 : 1,
          activeEffects: { ...activeEffects },
          headstartWindow,
        });
      }

      function switchLane(dir: number) {
        if (mode !== 'PLAYING') return;
        const next = Math.max(0, Math.min(2, currentLane + dir));
        if (next !== currentLane) {
          currentLane = next;
          targetX = LANE_X[currentLane];
          SFX.lane();
        }
      }

      function triggerJump() {
        if (mode !== 'PLAYING') return;
        if (activeEffects.jetpack > 0) return;
        if (!isJumping) {
          isJumping = true;
          isSliding = false;
          slideTimer = 0;
          const hasSneakers = activeEffects.sneakers > 0;
          const charCfg = getCharConfig();
          const charBonus = charCfg.jumpStyle === 'high_knee' ? 0.8 : 0;
          velocityY = (hasSneakers ? 19.8 : 14.8) + charBonus;
          SFX.jump();
        }
      }

      function triggerSlide() {
        if (mode !== 'PLAYING') return;
        if (activeEffects.jetpack > 0) return;
        if (isJumping) {
          velocityY = -24;
        }
        isSliding = true;
        slideTimer = 0.65;
        SFX.slide();
      }

      function spawnWave() {
        const z = -95;
        const pattern = Math.random();
        const blockedLanes = new Set<number>();

        if (pattern < 0.3) {
          const t1 = Math.floor(Math.random() * 3);
          blockedLanes.add(t1);
          spawnTrain(t1, z, Math.random() < 0.45);
          if (Math.random() < 0.4) {
            const t2 = (t1 + 1 + Math.floor(Math.random() * 2)) % 3;
            blockedLanes.add(t2);
            spawnTrain(t2, z - 4, false);
          }
        } else if (pattern < 0.55) {
          const l1 = Math.floor(Math.random() * 3);
          if (Math.random() < 0.5) {
            spawnBarrier(l1, z);
            spawnCoinRow(l1, z + 2, 4, 0.95, true);
          } else {
            spawnSignboard(l1, z);
            spawnCoinRow(l1, z + 2, 4, 0.7, false);
          }
        } else if (pattern < 0.8) {
          // Wooden crates (single jumpable crate or tall double stack)
          const l1 = Math.floor(Math.random() * 3);
          const stacked = Math.random() < 0.42;
          spawnCrate(l1, z, stacked);
          if (stacked) {
            blockedLanes.add(l1);
            const l2 = (l1 + 1) % 3;
            spawnCrate(l2, z - 1.5, false);
          } else {
            spawnCoinRow(l1, z + 2, 4, 1.0, true);
          }
        } else {
          const lTrain = Math.floor(Math.random() * 3);
          const lOther = (lTrain + 1) % 3;
          spawnTrain(lTrain, z, false);
          if (Math.random() < 0.5) {
            spawnBarrier(lOther, z);
          } else {
            spawnCrate(lOther, z, false);
          }
          blockedLanes.add(lTrain);
        }

        const openLanes = [0, 1, 2].filter((l) => !blockedLanes.has(l));
        if (openLanes.length > 0) {
          const cLane = openLanes[Math.floor(Math.random() * openLanes.length)];
          if (Math.random() < 0.22) {
            spawnPowerup(cLane, z + 4);
          } else {
            spawnCoinRow(cLane, z + 4, 5, 0.85, false);
          }
        }
      }

      actionsRef.current = {
        startRun() {
          SFX.click();
          clearEntities();
          currentLane = 1;
          targetX = LANE_X[1];
          playerRig.root.position.set(0, 0, 0);
          playerRig.bodyGroup.rotation.set(0, 0, 0);
          playerRig.bodyGroup.scale.set(1, 1, 1);
          playerRig.flameL.visible = false;
          playerRig.flameR.visible = false;
          playerY = 0;
          velocityY = 0;
          isJumping = false;
          isSliding = false;
          slideTimer = 0;
          runTime = 0;
          distance = 0;
          speed = 19;
          score = 0;
          runCoins = 0;
          coinCombo = 0;
          spawnCooldown = 0.6;
          headstartUsed = false;
          activeEffects.magnet = 0;
          activeEffects.jetpack = 0;
          activeEffects.sneakers = 0;
          activeEffects.multiplier = 0;
          inspectorRig.root.position.set(0, 0, 4.4);
          camera.fov = 62;
          camera.updateProjectionMatrix();

          mode = 'PLAYING';
          emitHud(true);
        },
        pauseRun() {
          if (mode === 'PLAYING') {
            mode = 'PAUSED';
          }
        },
        resumeRun() {
          if (mode === 'PAUSED') {
            mode = 'PLAYING';
          }
        },
        goHome() {
          clearEntities();
          playerRig.root.position.set(0, 0, 0);
          playerRig.bodyGroup.rotation.set(0, 0, 0);
          playerRig.bodyGroup.scale.set(1, 1, 1);
          playerRig.flameL.visible = false;
          playerRig.flameR.visible = false;
          inspectorRig.root.position.set(0, 0, 4.4);
          camera.fov = 62;
          camera.updateProjectionMatrix();
          mode = 'HOME';
        },
        activateHeadstart() {
          if (mode !== 'PLAYING' || headstartUsed || (saveDataRef.current.headstarts || 0) <= 0) {
            return false;
          }
          headstartUsed = true;
          callbacksRef.current.onConsumeHeadstart();
          const jetLv = saveDataRef.current.upgrades.jetpack || 1;
          const magLv = saveDataRef.current.upgrades.magnet || 1;
          activeEffects.jetpack = Math.max(activeEffects.jetpack, 4.5 + (jetLv - 1) * 1.2);
          activeEffects.magnet = Math.max(activeEffects.magnet, 5.5 + (magLv - 1) * 1.2);
          spawnCoinRow(currentLane, -18, 12, 6.0, false);
          SFX.headstart();
          emitHud(true);
          return true;
        },
      };

      // Keyboard controls
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') switchLane(-1);
        else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') switchLane(1);
        else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') {
          if (mode === 'PLAYING') e.preventDefault();
          triggerJump();
        } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
          if (mode === 'PLAYING') e.preventDefault();
          triggerSlide();
        } else if ((e.key === 'Escape' || e.key === 'p' || e.key === 'P') && mode === 'PLAYING') {
          callbacksRef.current.onRequestPause();
        }
      };
      window.addEventListener('keydown', onKeyDown);

      // Pointer / Touch swipe controls
      let swipeStartX = 0;
      let swipeStartY = 0;
      let swipeActive = false;

      const onPointerDown = (e: PointerEvent) => {
        swipeStartX = e.clientX;
        swipeStartY = e.clientY;
        swipeActive = true;
      };
      const onPointerMove = (e: PointerEvent) => {
        if (!swipeActive || mode !== 'PLAYING') return;
        const dx = e.clientX - swipeStartX;
        const dy = e.clientY - swipeStartY;
        if (Math.abs(dx) > 26 || Math.abs(dy) > 26) {
          swipeActive = false;
          if (Math.abs(dx) > Math.abs(dy)) {
            switchLane(dx > 0 ? 1 : -1);
          } else if (dy < 0) {
            triggerJump();
          } else {
            triggerSlide();
          }
        }
      };
      const onPointerUp = () => {
        swipeActive = false;
      };

      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove);
      canvas.addEventListener('pointerup', onPointerUp);
      canvas.addEventListener('pointercancel', onPointerUp);

      const onResize = () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
      };
      window.addEventListener('resize', onResize);

      const onContextLost = (e: Event) => {
        e.preventDefault();
      };
      canvas.addEventListener('webglcontextlost', onContextLost);

      // Main animation loop
      let frameId = 0;
      let timerId = 0;
      let disposed = false;
      let lastTime = performance.now();

      function tick(now: number) {
        if (disposed) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        // Drift animated sky clouds
        for (let c = 0; c < skylineClouds.length; c++) {
          const cloud = skylineClouds[c];
          cloud.position.x += (1.1 + (c % 3) * 0.35) * dt;
          if (cloud.position.x > 34) cloud.position.x = -34;
        }

        if (mode === 'HOME') {
          const t = now * 0.002;
          _currentSkyColor.lerp(_openSkyColor, 1 - Math.exp(-4 * dt));
          (scene.background as THREE.Color).copy(_currentSkyColor);
          if (scene.fog instanceof THREE.Fog) scene.fog.color.copy(_currentSkyColor);

          playerRig.root.position.y = Math.abs(Math.sin(t * 2)) * 0.12;
          playerRig.armL.rotation.x = Math.sin(t * 3) * 0.4;
          playerRig.armR.rotation.x = -Math.sin(t * 3) * 0.4;
          playerRig.legL.rotation.x = -Math.sin(t * 3) * 0.35;
          playerRig.legR.rotation.x = Math.sin(t * 3) * 0.35;
          _camTargetPos.set(Math.sin(t * 0.4) * 1.4, 4.0, 6.8);
          camera.position.lerp(_camTargetPos, 1 - Math.exp(-3.5 * dt));
          camera.lookAt(0, 1.5, -2);
        } else if (mode === 'PLAYING') {
          runTime += dt;
          const jetBonus = activeEffects.jetpack > 0 ? 7 : 0;
          speed = Math.min(42, 19 + runTime * 0.38) + jetBonus;

          for (const k of Object.keys(activeEffects) as (keyof ActiveEffects)[]) {
            if (activeEffects[k] > 0) {
              activeEffects[k] = Math.max(0, activeEffects[k] - dt);
            }
          }

          const mult = activeEffects.multiplier > 0 ? 2 : 1;
          distance += speed * dt;
          score += speed * dt * 1.5 * mult;

          let playerInTunnel = false;
          for (const seg of trackSegments) {
            seg.group.position.z += speed * dt;
            if (seg.group.position.z > TRACK_LENGTH) {
              seg.group.position.z -= TRACK_LENGTH * TRACK_COUNT;
            }
            if (
              seg.isTunnel &&
              seg.group.position.z > -TRACK_LENGTH * 0.6 &&
              seg.group.position.z < TRACK_LENGTH * 0.6
            ) {
              playerInTunnel = true;
            }
          }

          // Smooth sky & fog lighting transition when entering/exiting tunnels
          _currentSkyColor.lerp(
            playerInTunnel ? _tunnelSkyColor : _openSkyColor,
            1 - Math.exp(-3.5 * dt)
          );
          (scene.background as THREE.Color).copy(_currentSkyColor);
          if (scene.fog instanceof THREE.Fog) scene.fog.color.copy(_currentSkyColor);

          // Smooth lane transition + bank
          const prevX = playerRig.root.position.x;
          playerRig.root.position.x = THREE.MathUtils.damp(prevX, targetX, 16, dt);
          playerRig.bodyGroup.rotation.z = (targetX - playerRig.root.position.x) * -0.14;

          // Vertical physics
          if (activeEffects.jetpack > 0) {
            playerY = THREE.MathUtils.damp(playerY, 6.0, 6, dt);
            velocityY = 0;
            isJumping = false;
            playerRig.flameL.visible = true;
            playerRig.flameR.visible = true;
            playerRig.bodyGroup.rotation.x = 0.25;
            playerRig.bodyGroup.rotation.y = 0;
          } else {
            playerRig.flameL.visible = false;
            playerRig.flameR.visible = false;
            if (isJumping || playerY > 0) {
              playerY += velocityY * dt;
              velocityY -= 42 * dt;
              if (playerY <= 0) {
                playerY = 0;
                velocityY = 0;
                isJumping = false;
                playerRig.bodyGroup.rotation.x = 0;
                playerRig.bodyGroup.rotation.y = 0;
              } else {
                const style = getCharConfig().jumpStyle;
                if (style === 'spin') {
                  playerRig.bodyGroup.rotation.y += dt * 10;
                } else if (style === 'corkscrew') {
                  playerRig.bodyGroup.rotation.y += dt * 9;
                  playerRig.bodyGroup.rotation.x -= dt * 6;
                } else {
                  playerRig.bodyGroup.rotation.x -= dt * 8;
                }
              }
            } else {
              playerRig.bodyGroup.rotation.x = 0;
              playerRig.bodyGroup.rotation.y = 0;
            }
          }
          playerRig.root.position.y = playerY;
          playerRig.shadowDisc.position.y = -playerY + 0.03;
          const shadowScale = Math.max(0.4, 1 - playerY * 0.09);
          playerRig.shadowDisc.scale.set(shadowScale, shadowScale, 1);

          // Slide squash
          if (isSliding) {
            slideTimer -= dt;
            playerRig.bodyGroup.scale.set(1.1, 0.45, 1.1);
            if (slideTimer <= 0) {
              isSliding = false;
              playerRig.bodyGroup.scale.set(1, 1, 1);
            }
          } else {
            playerRig.bodyGroup.scale.set(1, 1, 1);
          }

          // Running limb animation
          const stride = runTime * speed * 0.65;
          if (!isJumping && activeEffects.jetpack <= 0) {
            playerRig.armL.rotation.x = Math.sin(stride) * 0.9;
            playerRig.armR.rotation.x = -Math.sin(stride) * 0.9;
            playerRig.legL.rotation.x = -Math.sin(stride) * 0.9;
            playerRig.legR.rotation.x = Math.sin(stride) * 0.9;
          }

          // Inspector chase
          inspectorRig.root.position.x = THREE.MathUtils.damp(
            inspectorRig.root.position.x,
            playerRig.root.position.x,
            6,
            dt
          );
          inspectorRig.root.position.z = 4.2 + Math.sin(runTime * 2) * 0.4;
          inspectorRig.armL.rotation.x = Math.sin(stride) * 0.85;
          inspectorRig.armR.rotation.x = -Math.sin(stride) * 0.85;
          inspectorRig.legL.rotation.x = -Math.sin(stride) * 0.85;
          inspectorRig.legR.rotation.x = Math.sin(stride) * 0.85;

          // Dynamic camera & subtle speed FOV widening
          const targetFov = activeEffects.jetpack > 0 ? 70 : Math.min(68, 62 + (speed - 19) * 0.25);
          if (Math.abs(camera.fov - targetFov) > 0.05) {
            camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 5, dt);
            camera.updateProjectionMatrix();
          }

          _camTargetPos.set(playerRig.root.position.x * 0.55, 5.2 + playerY * 0.65, 8.6);
          camera.position.lerp(_camTargetPos, 1 - Math.exp(-8 * dt));
          _camLookTarget.set(playerRig.root.position.x * 0.35, 1.8 + playerY * 0.6, -12);
          camera.lookAt(_camLookTarget);

          // Spawn waves
          spawnCooldown -= dt;
          if (spawnCooldown <= 0) {
            spawnWave();
            spawnCooldown = Math.max(0.55, 1.25 - (speed - 19) * 0.025);
          }

          // Obstacles & collision
          const playerMinY = playerY;
          const playerMaxY = playerY + (isSliding ? 0.95 : 2.1);

          for (let i = activeObstacles.length - 1; i >= 0; i--) {
            const obs = activeObstacles[i];
            obs.mesh.position.z += (speed + obs.speedOffset) * dt;

            const dz = Math.abs(obs.mesh.position.z - playerRig.root.position.z);
            const dx = Math.abs(obs.mesh.position.x - playerRig.root.position.x);

            if (dx < 1.02 && dz < obs.halfDepth + 0.35) {
              if (playerMaxY > obs.minY && playerMinY < obs.maxY) {
                SFX.crash();
                triggerVibration(saveDataRef.current.vibrationEnabled, [80, 40, 120]);
                mode = 'GAMEOVER';
                const finalScore = Math.floor(score);
                const finalDist = Math.floor(distance);
                callbacksRef.current.onGameOver({
                  score: finalScore,
                  coins: runCoins,
                  distance: finalDist,
                  isNewRecord: finalScore > saveDataRef.current.highScore,
                  durationSeconds: Math.max(1, Math.round(runTime)),
                });
                break;
              }
            }

            if (obs.mesh.position.z > 18) {
              scene.remove(obs.mesh);
              disposeObjectTree(obs.mesh);
              activeObstacles.splice(i, 1);
            }
          }

          // Coins & Magnet pull
          _playerTargetVec.set(playerRig.root.position.x, playerY + 1.0, 0);
          for (let i = activeCoins.length - 1; i >= 0; i--) {
            const c = activeCoins[i];
            c.mesh.position.z += speed * dt;
            c.mesh.rotation.y += dt * 4;

            if (activeEffects.magnet > 0) {
              const dist = c.mesh.position.distanceTo(_playerTargetVec);
              if (dist < 14) {
                c.mesh.position.lerp(_playerTargetVec, 1 - Math.exp(-12 * dt));
              }
            }

            const dx = Math.abs(c.mesh.position.x - playerRig.root.position.x);
            const dy = Math.abs(c.mesh.position.y - (playerY + 1.0));
            const dz = Math.abs(c.mesh.position.z - playerRig.root.position.z);

            if (dx < 1.2 && dy < 1.4 && dz < 1.2) {
              runCoins += mult;
              score += 15 * mult;
              coinCombo++;
              SFX.coin(coinCombo);
              scene.remove(c.mesh);
              activeCoins.splice(i, 1);
              continue;
            }

            if (c.mesh.position.z > 14) {
              scene.remove(c.mesh);
              activeCoins.splice(i, 1);
            }
          }

          // Power-ups
          for (let i = activePowerups.length - 1; i >= 0; i--) {
            const p = activePowerups[i];
            p.mesh.position.z += speed * dt;
            p.mesh.rotation.y += dt * 3;
            p.mesh.position.y = 1.25 + Math.sin(runTime * 5) * 0.2;

            const dx = Math.abs(p.mesh.position.x - playerRig.root.position.x);
            const dy = Math.abs(p.mesh.position.y - (playerY + 1.0));
            const dz = Math.abs(p.mesh.position.z - playerRig.root.position.z);

            if (dx < 1.3 && dy < 1.5 && dz < 1.3) {
              const level = saveDataRef.current.upgrades[p.type] || 1;
              activeEffects[p.type] = p.baseDuration + (level - 1) * 2;
              if (p.type === 'jetpack') {
                spawnCoinRow(currentLane, -22, 10, 6.0, false);
              }
              SFX.powerup();
              scene.remove(p.mesh);
              disposeObjectTree(p.mesh);
              activePowerups.splice(i, 1);
              emitHud(true);
              continue;
            }

            if (p.mesh.position.z > 14) {
              scene.remove(p.mesh);
              disposeObjectTree(p.mesh);
              activePowerups.splice(i, 1);
            }
          }

          emitHud(false);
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
        cancelBackdropLoad?.();
        cancelSkinLoad?.();
        if (activeBackdropTex) activeBackdropTex.dispose();
        if (activeSkinTex) activeSkinTex.dispose();
        cancelAnimationFrame(frameId);
        clearTimeout(timerId);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('resize', onResize);
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('pointercancel', onPointerUp);
        canvas.removeEventListener('webglcontextlost', onContextLost);
        clearEntities();
        envTexture.dispose();
        bedTex.dispose();
        hazardTex.dispose();
        woodCrateTex.dispose();
        tunnelWallTex.dispose();
        contactShadowTex.dispose();
        coinGeo.dispose();
        coinMat.dispose();
        buildingMats.forEach((m) => {
          m.map?.dispose();
          m.dispose();
        });
        disposeObjectTree(scene);
        renderer.dispose();
        if (canvas.parentElement === container) {
          container.removeChild(canvas);
        }
      };
    }, []);

    if (webglUnavailable) {
      return (
        <div className="fixed inset-0 z-0 bg-gradient-to-b from-sky-400 via-sky-600 to-dark-surface flex items-center justify-center p-gutter-lg">
          <div className="max-w-sm rounded-xl bg-dark-surface-container/90 text-dark-on-surface border-2 border-gold p-gutter-lg text-center">
            <h2 className="font-headline text-headline-lg text-gold">METRO DASH</h2>
            <p className="font-body text-body-md mt-2">
              3D WebGL acceleration is currently unavailable in this browser context.
            </p>
          </div>
        </div>
      );
    }

    return <div ref={mountRef} className="fixed inset-0 z-0 w-full h-full overflow-hidden" />;
  }
);
