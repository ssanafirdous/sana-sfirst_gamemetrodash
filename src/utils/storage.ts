import { AiAsset, CharacterConfig, SaveData, UpgradeItem } from '../types/game';

export const STORAGE_KEY = 'metro_dash_save_v1';
export const AI_ASSETS_STORAGE_KEY = 'metro_dash_ai_assets_v1';

export const DEFAULT_SAVE_DATA: SaveData = {
  highScore: 0,
  coins: 120,
  totalGames: 0,
  totalDistance: 0,
  unlockedCharacters: ['dash'],
  selectedCharacter: 'dash',
  achievements: [],
  soundEnabled: true,
  musicEnabled: true,
  vibrationEnabled: true,
  hintsEnabled: true,
  dailyClaimed: false,
  milestoneClaimed: false,
  runsCompleted: 0,
  headstarts: 0,
  language: 'en',
  graphicsQuality: 'high',
  upgrades: {
    jetpack: 1,
    magnet: 1,
    sneakers: 1,
    multiplier: 1,
  },
};

export const CHARACTERS: CharacterConfig[] = [
  {
    id: 'dash',
    name: 'Dash',
    role: 'Street Sprinter',
    perk: 'Front-Flip Jump',
    desc: 'Electric cobalt hoodie, neon kicks, and crisp front-flip jumps.',
    cost: 0,
    primaryColor: 0x1D63FF,
    accentColor: 0xFFB800,
    skinColor: 0xF5C6A5,
    pantsColor: 0x1E293B,
    shoeColor: 0xFFFFFF,
    jumpStyle: 'flip',
  },
  {
    id: 'nova',
    name: 'Nova',
    role: 'Jetpack Ace',
    perk: '360° Air Spin',
    desc: 'Turbo orange flight suit, cyber visor, and 360-degree air spins.',
    cost: 100,
    primaryColor: 0xF56225,
    accentColor: 0x38BDF8,
    skinColor: 0xE0AC8B,
    pantsColor: 0x334155,
    shoeColor: 0xFFB800,
    jumpStyle: 'spin',
  },
  {
    id: 'kicks',
    name: 'Kicks',
    role: 'Trackstar',
    perk: 'High-Knee Sprint',
    desc: 'Emerald varsity jacket, gold headphones, and high-altitude leaps.',
    cost: 250,
    primaryColor: 0x16A34A,
    accentColor: 0xFFB800,
    skinColor: 0x8D5524,
    pantsColor: 0x111827,
    shoeColor: 0xEF4444,
    jumpStyle: 'high_knee',
  },
  {
    id: 'volt',
    name: 'Volt',
    role: 'Stunt Legend',
    perk: 'Corkscrew Flip',
    desc: 'Crimson stunt armor, lightning crest, and corkscrew aerials.',
    cost: 500,
    primaryColor: 0xDC2626,
    accentColor: 0xFACC15,
    skinColor: 0xF1C27D,
    pantsColor: 0x1F2937,
    shoeColor: 0xFACC15,
    jumpStyle: 'corkscrew',
  },
];

export const UPGRADE_ITEMS: UpgradeItem[] = [
  {
    id: 'jetpack',
    name: 'Jetpack',
    icon: 'rocket_launch',
    desc: 'Fly high above trains collecting aerial coin trails.',
    baseCost: 100,
  },
  {
    id: 'magnet',
    name: 'Coin Magnet',
    icon: 'attractions',
    desc: 'Pull nearby coins from all three lanes automatically.',
    baseCost: 90,
  },
  {
    id: 'sneakers',
    name: 'Super Sneakers',
    icon: 'sprint',
    desc: 'Leap higher over tall trains and double barriers.',
    baseCost: 80,
  },
  {
    id: 'multiplier',
    name: 'Score Multiplier',
    icon: 'bolt',
    desc: 'Double your distance and coin points while active.',
    baseCost: 120,
  },
];

export function loadSaveData(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE_DATA);
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      ...DEFAULT_SAVE_DATA,
      ...parsed,
      unlockedCharacters:
        Array.isArray(parsed.unlockedCharacters) && parsed.unlockedCharacters.length > 0
          ? parsed.unlockedCharacters
          : ['dash'],
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : [],
      upgrades: {
        ...DEFAULT_SAVE_DATA.upgrades,
        ...(parsed.upgrades || {}),
      },
    };
  } catch {
    return structuredClone(DEFAULT_SAVE_DATA);
  }
}

export function persistSaveData(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalAiAssets(): AiAsset[] {
  try {
    const raw = localStorage.getItem(AI_ASSETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AiAsset[]) : [];
  } catch {
    return [];
  }
}

export function persistLocalAiAssets(assets: AiAsset[]): void {
  try {
    localStorage.setItem(AI_ASSETS_STORAGE_KEY, JSON.stringify(assets.slice(0, 12)));
  } catch {
    // Ignore storage quota errors
  }
}

export function evaluateAchievements(data: SaveData, lastRun?: { score: number; distance: number }): { code: string; title: string }[] {
  const earned: { code: string; title: string }[] = [];
  if ((data.runsCompleted || 0) >= 1) {
    earned.push({ code: 'first_dash', title: 'First Metro Run' });
  }
  if (Math.max(data.highScore, lastRun?.score || 0) >= 1000) {
    earned.push({ code: 'score_1k', title: '1,000 Point Sprinter' });
  }
  if (Math.max(data.highScore, lastRun?.score || 0) >= 5000) {
    earned.push({ code: 'score_5k', title: '5,000 Point Legend' });
  }
  if ((data.totalDistance || 0) >= 1000) {
    earned.push({ code: 'dist_1km', title: '1KM Track Runner' });
  }
  if (data.unlockedCharacters.length >= 2) {
    earned.push({ code: 'crew_builder', title: 'Crew Collector' });
  }
  return earned;
}
