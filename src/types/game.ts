export type GameScreen =
  | 'home'
  | 'playing'
  | 'paused'
  | 'gameover'
  | 'characters'
  | 'shop'
  | 'settings'
  | 'ai_hub'
  | 'leaderboard';

export type CharacterId = 'dash' | 'nova' | 'kicks' | 'volt';

export type UpgradeId = 'jetpack' | 'magnet' | 'sneakers' | 'multiplier';

export type LanguageCode = 'en' | 'es' | 'fr';

export type GraphicsQuality = 'high' | 'balanced';

export type AiAssetKind = 'skin' | 'backdrop' | 'icon' | 'art';

export interface AiAsset {
  id: string;
  kind: AiAssetKind;
  prompt: string;
  dataUrl: string;
  createdAt: string;
}

export interface CharacterConfig {
  id: CharacterId;
  name: string;
  role: string;
  perk: string;
  desc: string;
  cost: number;
  primaryColor: number;
  accentColor: number;
  skinColor: number;
  pantsColor: number;
  shoeColor: number;
  jumpStyle: 'flip' | 'spin' | 'high_knee' | 'corkscrew';
}

export interface UpgradeItem {
  id: UpgradeId;
  name: string;
  icon: string;
  desc: string;
  baseCost: number;
}

export interface SaveData {
  highScore: number;
  coins: number;
  totalGames: number;
  totalDistance: number;
  unlockedCharacters: CharacterId[];
  selectedCharacter: CharacterId;
  achievements: string[];
  soundEnabled: boolean;
  musicEnabled: boolean;
  vibrationEnabled: boolean;
  hintsEnabled: boolean;
  dailyClaimed: boolean;
  milestoneClaimed: boolean;
  runsCompleted: number;
  headstarts: number;
  language: LanguageCode;
  graphicsQuality: GraphicsQuality;
  upgrades: Record<UpgradeId, number>;
  appliedSkinAssetId?: string;
  appliedBackdropAssetId?: string;
  appliedIconAssetId?: string;
  appliedSkinUrl?: string;
  appliedBackdropUrl?: string;
  appliedIconUrl?: string;
}

export interface ActiveEffects {
  magnet: number;
  jetpack: number;
  sneakers: number;
  multiplier: number;
}

export interface HudSnapshot {
  score: number;
  coins: number;
  distance: number;
  multiplier: number;
  activeEffects: ActiveEffects;
  headstartWindow: boolean;
}

export interface RunSummary {
  score: number;
  coins: number;
  distance: number;
  isNewRecord: boolean;
  durationSeconds?: number;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  avatarUrl: string | null;
  bestScore: number;
  totalDistance: number;
  totalCoinsCollected: number;
  totalRuns: number;
}

export interface PlayerAnalyticsData {
  stats: {
    playerUid: string;
    bestScore: number;
    totalDistance: number;
    totalCoinsCollected: number;
    totalRuns: number;
  };
  recentSessions: {
    id: number;
    characterId: string;
    score: number;
    coinsCollected: number;
    distanceMeters: number;
    durationSeconds: number;
    createdAt: string;
  }[];
  purchases: {
    id: number;
    itemType: string;
    itemId: string;
    coinCost: number;
    createdAt: string;
  }[];
  characters: {
    id: number;
    characterId: string;
    runsCount: number;
    unlockedAt: string;
  }[];
  achievements: {
    id: number;
    achievementCode: string;
    title: string;
    unlockedAt: string;
  }[];
}

export const TRANSLATIONS: Record<LanguageCode, Record<string, string>> = {
  en: {
    best: 'BEST',
    activeRunner: 'Active Runner',
    playRun: 'Play Run',
    runners: 'Runners',
    shop: 'Shop',
    settings: 'Settings',
    aiHub: 'AI Hub',
    leaderboard: 'Ranks',
    selectRunner: 'Select Runner',
    selectRunnerSub: 'Unique outfits & aerial tricks',
    metroShop: 'Metro Shop',
    metroShopSub: 'Power-up upgrades & coin packs',
    pausedTitle: 'PAUSED',
    pausedSub: 'The inspector is waiting. Catch your breath or adjust audio.',
    resumeRun: 'Resume Run',
    restart: 'Restart',
    home: 'Home',
    bustedTitle: 'Busted!',
    bustedSub: 'The railway inspector caught up to',
    finalScore: 'Final Score',
    coinsCollected: 'Coins Collected',
    allTimeBest: 'All-Time Best',
    totalCoinBank: 'Total Coin Bank',
    distanceCovered: 'Distance Covered',
    playAgain: 'Play Again',
    newHighScore: 'NEW HIGH SCORE!',
    saveAndReturn: 'Save & Return',
    controlHint: 'Swipe or Arrow Keys: Move, Jump & Slide',
  },
  es: {
    best: 'RÉCORD',
    activeRunner: 'Corredor Activo',
    playRun: 'Jugar Carrera',
    runners: 'Corredores',
    shop: 'Tienda',
    settings: 'Ajustes',
    aiHub: 'Estudio IA',
    leaderboard: 'Ranking',
    selectRunner: 'Elegir Corredor',
    selectRunnerSub: 'Atuendos únicos y acrobacias',
    metroShop: 'Tienda Metro',
    metroShopSub: 'Mejoras de poderes y monedas',
    pausedTitle: 'PAUSA',
    pausedSub: 'El inspector espera. Toma aire o ajusta el audio.',
    resumeRun: 'Reanudar',
    restart: 'Reiniciar',
    home: 'Inicio',
    bustedTitle: '¡Atrapado!',
    bustedSub: 'El inspector ferroviario alcanzó a',
    finalScore: 'Puntuación Final',
    coinsCollected: 'Monedas',
    allTimeBest: 'Mejor Récord',
    totalCoinBank: 'Banco Total',
    distanceCovered: 'Distancia',
    playAgain: 'Jugar de Nuevo',
    newHighScore: '¡NUEVO RÉCORD!',
    saveAndReturn: 'Guardar y Volver',
    controlHint: 'Desliza o usa Flechas: Mover, Saltar y Deslizar',
  },
  fr: {
    best: 'RECORD',
    activeRunner: 'Coureur Actif',
    playRun: 'Jouer',
    runners: 'Coureurs',
    shop: 'Boutique',
    settings: 'Paramètres',
    aiHub: 'Studio IA',
    leaderboard: 'Classement',
    selectRunner: 'Choisir Coureur',
    selectRunnerSub: 'Tenues uniques et figures',
    metroShop: 'Boutique Métro',
    metroShopSub: 'Améliorations et packs de pièces',
    pausedTitle: 'PAUSE',
    pausedSub: "L'inspecteur attend. Reprenez votre souffle.",
    resumeRun: 'Reprendre',
    restart: 'Recommencer',
    home: 'Accueil',
    bustedTitle: 'Atteint !',
    bustedSub: "L'inspecteur ferroviaire a rattrapé",
    finalScore: 'Score Final',
    coinsCollected: 'Pièces',
    allTimeBest: 'Meilleur Score',
    totalCoinBank: 'Banque Totale',
    distanceCovered: 'Distance',
    playAgain: 'Rejouer',
    newHighScore: 'NOUVEAU RECORD !',
    saveAndReturn: 'Enregistrer',
    controlHint: 'Glissez ou Flèches : Bouger, Sauter et Glisser',
  },
};

export function t(lang: LanguageCode, key: string): string {
  return TRANSLATIONS[lang]?.[key] ?? TRANSLATIONS.en[key] ?? key;
}
