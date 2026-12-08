import type { EdgeGlowStyle } from '@/lib/settings/settings-store';

export type LyricsStyle =
  | 'classic'
  | 'visual'
  | 'constellation'
  | 'ship'
  | 'camera'
  | 'disc'
  | 'windows98'
  | 'player'
  | 'retro_phone'
  | 'dooreye'
  | 'chat_bubbles'
  | 'collage'
  | 'silhouette'
  | 'codestyle'
  | 'branches'
  | 'web';

export type LyricsQuality = 'auto' | 'low' | 'high';
export type DiscRevealMode = 'phrase' | 'word';
export type DiscLayout = 'right' | 'left' | 'center';
export type DiscCaseStyle = 'jewel' | 'disc_only' | 'vinyl';
export type DiscFinish = 'silver' | 'cover';

export interface DiscTuningSettings {
  blurMaxPx: number;              // 0 to 8 (default 3)
  gapMs: number;                  // 0 to 300 (default 100)
  longPhraseThresholdSec: number; // 0.6 to 3.0 (default 1.2)
  longPhraseHoldAtSec: number;    // 0.3 to 2.0 (default 0.8)
  tiltDeg: number;                // 0 to 15 (default 5)
  driftXPct: number;              // 0 to 15 (default 5)
  driftYPct: number;              // 0 to 15 (default 6)
  driftXPeriodSec: number;        // 1.5 to 10 (default 4.3)
  driftYPeriodSec: number;        // 1.5 to 10 (default 3.6)
  scalePulsePct: number;          // 0 to 0.15 (default 0.04)
  scalePulsePeriodSec: number;    // 1.5 to 8 (default 3.0)
  spinModPct: number;             // 0 to 0.6 (default 0.3)
  spinModPeriodSec: number;       // 0.5 to 5 (default 1.7)
}

export interface DiscStyleSettings {
  revealMode: DiscRevealMode;
  wordsPerPhrase: 1 | 2 | 3 | 4;
  buildupStrength: number; // 0 to 1
  layout: DiscLayout;
  caseStyle: DiscCaseStyle;
  discFinish: DiscFinish;
  spinPeriodSec: number;   // 4 to 30
  floatAmount: number;     // 0 to 2
  tiltAmount: number;      // 0 to 2
  tiltPeriodSec: number;   // 2 to 6
  syncTiltToBeat: boolean;
  beatPulse: boolean;
  showCase: boolean;
  tuning: DiscTuningSettings;
}

export const DEFAULT_DISC_TUNING: DiscTuningSettings = {
  blurMaxPx: 3,
  gapMs: 100,
  longPhraseThresholdSec: 1.2,
  longPhraseHoldAtSec: 0.8,
  tiltDeg: 5,
  driftXPct: 5,
  driftYPct: 6,
  driftXPeriodSec: 4.3,
  driftYPeriodSec: 3.6,
  scalePulsePct: 0.04,
  scalePulsePeriodSec: 3.0,
  spinModPct: 0.3,
  spinModPeriodSec: 1.7,
};

export const DEFAULT_DISC_SETTINGS: DiscStyleSettings = {
  revealMode: 'phrase',
  wordsPerPhrase: 3,
  buildupStrength: 1,
  layout: 'right',
  caseStyle: 'jewel',
  discFinish: 'silver',
  spinPeriodSec: 9,
  floatAmount: 1,
  tiltAmount: 1,
  tiltPeriodSec: 3.0,
  syncTiltToBeat: false,
  beatPulse: true,
  showCase: true,
  tuning: { ...DEFAULT_DISC_TUNING },
};

export type LyricsFont =
  | 'inter'
  | 'nunito'
  | 'newsreader'
  | 'arimo'
  | 'nunito_sans'
  | 'jost'
  | 'playfair';

export type EdgeGlowMode = 'music_sync' | 'static' | 'breathing';
export type EdgeGlowColorSource = 'artwork' | 'custom' | 'accent';
export type EdgeGlowStyleOption = EdgeGlowStyle;

export type VisualStyle = 'illustrated' | 'line' | 'emoji' | 'off';
export type ImageFrequency = 'low' | 'normal' | 'high';
export type EffectFrequency = 'low' | 'normal' | 'high';
export type EffectStrength = 'subtle' | 'normal' | 'strong';

export const DEFAULT_INTENSE_EFFECTS = false;

export interface Windows98StyleSettings {
  titlebarTheme: 'xp_blue' | 'classic_navy' | 'teal' | 'silver';
  desktopWallpaper: 'bliss' | 'teal_98' | 'midnight';
  revealMode: 'word' | 'line';
  stickerMode: 'per_line' | 'per_song' | 'pinned';
  pinnedStickerIndex: number;
  stickerSizePx: number;
  showSticker: boolean;
  showNowPlayingCard: boolean;
  showMyujikuLogo: boolean;
  showTransportBar: boolean;
  windowWidthPct: number;
  clientOpacityPct: number;
  crtEnabled: boolean;
  crtIntensity: number;
  showDesktopIcons: boolean;
  showTaskbar: boolean;
  motionEnabled: boolean;
  motionStyle: 'handheld' | 'float' | 'beat_shake' | 'crt_wobble';
  motionIntensity: number;
  motionSpeed: number;
  motionTarget: 'desktop' | 'window';
  showEmojis?: boolean;
}

export const DEFAULT_WINDOWS98_SETTINGS: Windows98StyleSettings = {
  titlebarTheme: 'xp_blue',
  desktopWallpaper: 'bliss',
  revealMode: 'word',
  stickerMode: 'per_line',
  pinnedStickerIndex: 2,
  stickerSizePx: 148,
  showSticker: true,
  showNowPlayingCard: true,
  showMyujikuLogo: true,
  showTransportBar: true,
  windowWidthPct: 78,
  clientOpacityPct: 88,
  crtEnabled: true,
  crtIntensity: 45,
  showDesktopIcons: true,
  showTaskbar: true,
  motionEnabled: true,
  motionStyle: 'handheld',
  motionIntensity: 50,
  motionSpeed: 100,
  motionTarget: 'desktop',
  showEmojis: true,
};

export interface PlayerStyleSettings {
  bgIndex: number; // 0..6
  useArtworkBg: boolean;
  bgDimPct: number; // 0..80
  bgBlurPx: number; // 0..16
  showParticles: boolean;
  cameraMotion: boolean;
  glowIntensity: number; // 0..100
  showTrackInfo: boolean;
  visibleLines: number; // 3..6
  showEmojis?: boolean;
}

export const DEFAULT_PLAYER_SETTINGS: PlayerStyleSettings = {
  bgIndex: 0,
  useArtworkBg: false,
  bgDimPct: 28,
  bgBlurPx: 0,
  showParticles: true,
  cameraMotion: true,
  glowIntensity: 75,
  showTrackInfo: true,
  visibleLines: 5,
  showEmojis: true,
};

export type RetroPhoneThemeColor =
  | 'crimson'
  | 'nokia_green'
  | 'amber'
  | 'cyan'
  | 'lavender'
  | 'paper'
  | 'custom';

export interface RetroPhoneStyleSettings {
  themeColor: RetroPhoneThemeColor;
  customBgColor: string;
  skyArt: 'moon_clouds' | 'sun_clouds' | 'stars' | 'none';
  revealMode: 'word' | 'line';
  clockMode: 'live' | 'track';
  showArtwork: boolean;
  artworkStyle: 'card' | 'dithered' | 'circle';
  lcdGrid: boolean;
  lcdGridIntensity: number; // 0..100
  frameSize: 'compact' | 'standard' | 'wide';
  footerLabel: string;
  showSoftKeys: boolean;
  shakeEnabled: boolean;
  shakeIntensity: number; // 0..100
  shakeBeatSync: boolean;
  waveEnabled: boolean;
  waveIntensity: number; // 0..100
  waveSpeed: number; // 50..200 (%)
  showEmojis?: boolean;
}

export const DEFAULT_RETRO_PHONE_SETTINGS: RetroPhoneStyleSettings = {
  themeColor: 'crimson',
  customBgColor: '#d60909',
  skyArt: 'moon_clouds',
  revealMode: 'word',
  clockMode: 'live',
  showArtwork: true,
  artworkStyle: 'card',
  lcdGrid: true,
  lcdGridIntensity: 35,
  frameSize: 'standard',
  footerLabel: '',
  showSoftKeys: true,
  shakeEnabled: true,
  shakeIntensity: 35,
  shakeBeatSync: true,
  waveEnabled: true,
  waveIntensity: 40,
  waveSpeed: 100,
  showEmojis: true,
};

export interface FisheyeTuningSettings {
  lonStepDeg: number;     // 45 to 140 (default 90)
  latStepDeg: number;     // 30 to 90 (default 50)
  rowOffset: number;      // 0 to 1 (default 0.5)
  swayYawDeg: number;     // 0 to 10 (default 3)
  swayPitchDeg: number;   // 0 to 10 (default 3)
  swayRollDeg: number;    // 0 to 10 (default 2)
  swayPeriodSec: number;  // 3 to 16 (default 8)
  spinDurationMs: number; // 150 to 600 (default 300)
  spinAngleDeg: number;   // 90 to 180 (default 135)
  wordBuildMs: number;    // 150 to 700 (default 350)
}

export const DEFAULT_FISHEYE_TUNING: FisheyeTuningSettings = {
  lonStepDeg: 90,
  latStepDeg: 50,
  rowOffset: 0.5,
  swayYawDeg: 3,
  swayPitchDeg: 3,
  swayRollDeg: 2,
  swayPeriodSec: 8,
  spinDurationMs: 300,
  spinAngleDeg: 135,
  wordBuildMs: 350,
};

export interface FisheyeStyleSettings {
  fovDeg: number; // 90 to 180 (default 150)
  tileDensity: 'sparse' | 'normal' | 'dense';
  showSurroundingCopies: boolean;
  cameraSway: number; // 0 to 2 (default 1)
  spinTransition: boolean;
  vignetteStrength: number; // 0 to 100 (default 45)
  colorMode: 'vivid' | 'cover' | 'single' | 'monochrome';
  singleColor: string;
  textColorMode: 'auto' | 'black' | 'white';
  letterCase: 'lowercase' | 'as_written';
  alignment: 'left' | 'center';
  maxLines: number; // 1 to 4 (default 4)
  hyphenate: boolean;
  wordBuildIn: 'dim_to_dark' | 'pop';
  filmGrain: boolean;
  tuning: FisheyeTuningSettings;
}

export const DEFAULT_FISHEYE_SETTINGS: FisheyeStyleSettings = {
  fovDeg: 150,
  tileDensity: 'normal',
  showSurroundingCopies: true,
  cameraSway: 1.0,
  spinTransition: true,
  vignetteStrength: 45,
  colorMode: 'vivid',
  singleColor: '#eceef0',
  textColorMode: 'auto',
  letterCase: 'lowercase',
  alignment: 'left',
  maxLines: 4,
  hyphenate: true,
  wordBuildIn: 'dim_to_dark',
  filmGrain: false,
  tuning: { ...DEFAULT_FISHEYE_TUNING },
};

export interface DooreyeStyleSettings {
  fovDeg: number; // 100 to 175 (default 145)
  ringSpacingDeg: number; // 45 to 90 (default 62)
  showCopies: boolean;
  cameraSway: number; // 0 to 2 (default 1)
  spinTransition: boolean;
  vignetteStrength: number; // 0 to 100 (default 85)
  colorMode: 'vivid' | 'cover' | 'single' | 'monochrome';
  singleColor: string;
  textColorMode: 'auto' | 'black' | 'white';
  letterCase: 'lowercase' | 'as_written';
  alignment: 'left' | 'center';
  maxLines: number; // 1 to 4 (default 4)
  filmGrain: boolean;
  showEmojis?: boolean;
}

export const DEFAULT_DOOREYE_SETTINGS: DooreyeStyleSettings = {
  fovDeg: 145,
  ringSpacingDeg: 62,
  showCopies: true,
  cameraSway: 1.0,
  spinTransition: true,
  vignetteStrength: 85,
  colorMode: 'vivid',
  singleColor: '#eceef0',
  textColorMode: 'auto',
  letterCase: 'lowercase',
  alignment: 'left',
  maxLines: 4,
  filmGrain: false,
  showEmojis: true,
};

export type ChatPlatformTheme =
  | 'instagram'
  | 'whatsapp'
  | 'snapchat'
  | 'messenger'
  | 'imessage_light'
  | 'imessage_dark'
  | 'discord_dark';

export interface ChatBubblesStyleSettings {
  theme: ChatPlatformTheme;
  bubbleShape: 'rounded' | 'pill' | 'sharp';
  turnPattern: 'alternate' | 'every_two';
  showTypingIndicator: boolean;
  showTimestamps: boolean;
  showHeader: boolean;
  showReactions: boolean;
  showEmojis?: boolean;
  visibleMessages: 4 | 6 | 8;
  leftName: string;
  rightName: string;
}

export const DEFAULT_CHAT_BUBBLES_SETTINGS: ChatBubblesStyleSettings = {
  theme: 'instagram',
  bubbleShape: 'rounded',
  turnPattern: 'alternate',
  showTypingIndicator: true,
  showTimestamps: true,
  showHeader: true,
  showReactions: true,
  visibleMessages: 6,
  leftName: 'MyuJiku',
  rightName: '',
};

export type CollageSceneCategory =
  | 'kinetic'
  | 'retro'
  | 'nature'
  | 'cosmic'
  | 'editorial'
  | 'pop';

export interface CollageStyleSettings {
  intensity: 'calm' | 'normal' | 'chaos';
  paletteMode: 'vivid' | 'cover' | 'monochrome';
  titleCard: boolean;
  miniCaption: boolean;
  beatSync: boolean;
  glitchAmount: number; // 0 to 100
  coverArtInScenes: boolean;
  enabledCategories: Record<CollageSceneCategory, boolean>;
  seed: number;
  lockSeed: boolean;
  maxWordsPerPhrase: 1 | 2 | 3;
  fontSet: 'varied' | 'grotesk' | 'serif' | 'retro';
  devPreviewTemplate: string | null;
  cutIntensityScale: number; // 0.5 to 1.5
  showEmojis?: boolean;
}

export const DEFAULT_COLLAGE_SETTINGS: CollageStyleSettings = {
  intensity: 'normal',
  paletteMode: 'vivid',
  titleCard: true,
  miniCaption: true,
  beatSync: true,
  glitchAmount: 55,
  coverArtInScenes: true,
  enabledCategories: {
    kinetic: true,
    retro: true,
    nature: true,
    cosmic: true,
    editorial: true,
    pop: true,
  },
  seed: 2026,
  lockSeed: false,
  maxWordsPerPhrase: 3,
  fontSet: 'varied',
  devPreviewTemplate: null,
  cutIntensityScale: 1.0,
  showEmojis: true,
};

export interface SilhouetteStyleSettings {
  glowColor: string;
  glowIntensity: number; // 0 to 100
  textMode: 'behind' | 'front';
  invertContrast: boolean;
  flashOnLine: boolean;
  silhouetteScale: number; // 0.7 to 1.3
  showEmojis: boolean;
}

export const DEFAULT_SILHOUETTE_SETTINGS: SilhouetteStyleSettings = {
  glowColor: '#ef4444',
  glowIntensity: 85,
  textMode: 'behind',
  invertContrast: false,
  flashOnLine: true,
  silhouetteScale: 1.0,
  showEmojis: true,
};

export interface LyricsSettings {
  version: number;
  style: LyricsStyle;
  font: LyricsFont;
  textSize: number; // 70 to 150 (percentage)
  autoSyncColor: boolean;
  lyricColor: string;
  highlightColor: string;
  secondaryColor: string;
  chromaEnabled: boolean;
  chromaSpeed: number;     // 10 to 100 (default 50 = medium)
  chromaVividness: number; // 20 to 100 (default 80 = vibrant/neon)
  edgeGlowEnabled: boolean;
  edgeGlowMode: EdgeGlowMode;
  edgeGlowThickness: number; // 2 to 14 px
  edgeGlowSize: number;      // 10 to 60 px
  edgeGlowColorSource?: EdgeGlowColorSource;
  edgeGlowCustomColor?: string;
  edgeGlowStyle?: EdgeGlowStyleOption;
  edgeGlowIntensity?: number; // 0 to 1
  iconsEnabled: boolean;     // legacy alias for wordImagesEnabled
  wordImagesEnabled: boolean;
  visualStyle: VisualStyle;
  imageFrequency: ImageFrequency;
  wordEffectsEnabled: boolean;
  effectFrequency: EffectFrequency;
  effectStrength: EffectStrength;
  screenShakeEnabled: boolean;
  intenseEffectsEnabled: boolean;
  naturalColors: boolean;
  cameraMovementEnabled: boolean;
  keepAwake: boolean;
  showOutsideLyricsPage: boolean;
  fixAllCaps: boolean;
  quality: LyricsQuality;
  devOverlayEnabled: boolean;
  disc: DiscStyleSettings;
  windows98: Windows98StyleSettings;
  player: PlayerStyleSettings;
  retroPhone: RetroPhoneStyleSettings;
  fisheye: FisheyeStyleSettings;
  dooreye: DooreyeStyleSettings;
  chatBubbles: ChatBubblesStyleSettings;
  collage: CollageStyleSettings;
  silhouette: SilhouetteStyleSettings;
  offsets: Record<string, number>; // trackId -> offset seconds (-3.0 to +3.0)
}

export const DEFAULT_LYRICS_SETTINGS: LyricsSettings = {
  version: 3,
  style: 'classic',
  font: 'inter',
  textSize: 100,
  autoSyncColor: true,
  lyricColor: '#ffffff',
  highlightColor: '#ef4444',
  secondaryColor: '#888888',
  chromaEnabled: false,
  chromaSpeed: 50,
  chromaVividness: 80,
  edgeGlowEnabled: true,
  edgeGlowMode: 'music_sync',
  edgeGlowThickness: 4,
  edgeGlowSize: 28,
  edgeGlowColorSource: 'artwork',
  edgeGlowCustomColor: '#06b6d4',
  edgeGlowStyle: 'vignette',
  edgeGlowIntensity: 0.7,
  iconsEnabled: true,
  wordImagesEnabled: true,
  visualStyle: 'illustrated',
  imageFrequency: 'normal',
  wordEffectsEnabled: true,
  effectFrequency: 'normal',
  effectStrength: 'normal',
  screenShakeEnabled: true,
  intenseEffectsEnabled: DEFAULT_INTENSE_EFFECTS,
  naturalColors: true,
  cameraMovementEnabled: true,
  keepAwake: true,
  showOutsideLyricsPage: false,
  fixAllCaps: false,
  quality: 'auto',
  devOverlayEnabled: false,
  disc: { ...DEFAULT_DISC_SETTINGS, tuning: { ...DEFAULT_DISC_TUNING } },
  windows98: { ...DEFAULT_WINDOWS98_SETTINGS },
  player: { ...DEFAULT_PLAYER_SETTINGS },
  retroPhone: { ...DEFAULT_RETRO_PHONE_SETTINGS },
  fisheye: { ...DEFAULT_FISHEYE_SETTINGS, tuning: { ...DEFAULT_FISHEYE_TUNING } },
  dooreye: { ...DEFAULT_DOOREYE_SETTINGS },
  chatBubbles: { ...DEFAULT_CHAT_BUBBLES_SETTINGS },
  collage: { ...DEFAULT_COLLAGE_SETTINGS, enabledCategories: { ...DEFAULT_COLLAGE_SETTINGS.enabledCategories } },
  silhouette: { ...DEFAULT_SILHOUETTE_SETTINGS },
  offsets: {},
};

export const LYRICS_SETTINGS_KEY = 'chillify_lyrics_settings_v1';

export function migrateFisheyeSettings(
  rawFisheye: unknown,
  legacyRoot?: Record<string, unknown>
): FisheyeStyleSettings {
  const src = (rawFisheye && typeof rawFisheye === 'object' ? rawFisheye : {}) as Record<string, unknown>;
  const root = (legacyRoot && typeof legacyRoot === 'object' ? legacyRoot : {}) as Record<string, unknown>;

  // Migrate old "lensStrength" -> fovDeg (90..180)
  const legacyLens =
    typeof src.lensStrength === 'number'
      ? src.lensStrength
      : typeof root.lensStrength === 'number'
      ? root.lensStrength
      : undefined;
  let fovDeg =
    typeof src.fovDeg === 'number'
      ? src.fovDeg
      : legacyLens !== undefined
      ? Math.round(90 + Math.max(0, Math.min(100, legacyLens)) * 0.9)
      : DEFAULT_FISHEYE_SETTINGS.fovDeg;
  fovDeg = Math.max(90, Math.min(180, fovDeg));

  // Migrate old "linesVisible" -> maxLines (1..4)
  const legacyLines =
    typeof src.linesVisible === 'number'
      ? src.linesVisible
      : typeof root.linesVisible === 'number'
      ? root.linesVisible
      : undefined;
  let maxLines =
    typeof src.maxLines === 'number'
      ? src.maxLines
      : legacyLines !== undefined
      ? Math.round(legacyLines)
      : DEFAULT_FISHEYE_SETTINGS.maxLines;
  maxLines = Math.max(1, Math.min(4, maxLines));

  const tileDensity =
    src.tileDensity === 'sparse' || src.tileDensity === 'normal' || src.tileDensity === 'dense'
      ? src.tileDensity
      : DEFAULT_FISHEYE_SETTINGS.tileDensity;
  const colorMode =
    src.colorMode === 'vivid' ||
    src.colorMode === 'cover' ||
    src.colorMode === 'single' ||
    src.colorMode === 'monochrome'
      ? src.colorMode
      : DEFAULT_FISHEYE_SETTINGS.colorMode;
  const textColorMode =
    src.textColorMode === 'auto' || src.textColorMode === 'black' || src.textColorMode === 'white'
      ? src.textColorMode
      : DEFAULT_FISHEYE_SETTINGS.textColorMode;
  const letterCase =
    src.letterCase === 'lowercase' || src.letterCase === 'as_written'
      ? src.letterCase
      : DEFAULT_FISHEYE_SETTINGS.letterCase;
  const alignment =
    src.alignment === 'left' || src.alignment === 'center'
      ? src.alignment
      : DEFAULT_FISHEYE_SETTINGS.alignment;
  const wordBuildIn =
    src.wordBuildIn === 'dim_to_dark' || src.wordBuildIn === 'pop'
      ? src.wordBuildIn
      : DEFAULT_FISHEYE_SETTINGS.wordBuildIn;

  const rawTuning =
    src.tuning && typeof src.tuning === 'object' ? (src.tuning as Partial<FisheyeTuningSettings>) : {};

  return {
    fovDeg,
    tileDensity,
    showSurroundingCopies:
      typeof src.showSurroundingCopies === 'boolean'
        ? src.showSurroundingCopies
        : DEFAULT_FISHEYE_SETTINGS.showSurroundingCopies,
    cameraSway:
      typeof src.cameraSway === 'number'
        ? Math.max(0, Math.min(2, src.cameraSway))
        : DEFAULT_FISHEYE_SETTINGS.cameraSway,
    spinTransition:
      typeof src.spinTransition === 'boolean'
        ? src.spinTransition
        : DEFAULT_FISHEYE_SETTINGS.spinTransition,
    vignetteStrength:
      typeof src.vignetteStrength === 'number'
        ? Math.max(0, Math.min(100, src.vignetteStrength))
        : DEFAULT_FISHEYE_SETTINGS.vignetteStrength,
    colorMode,
    singleColor:
      typeof src.singleColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(src.singleColor)
        ? src.singleColor
        : DEFAULT_FISHEYE_SETTINGS.singleColor,
    textColorMode,
    letterCase,
    alignment,
    maxLines,
    hyphenate:
      typeof src.hyphenate === 'boolean' ? src.hyphenate : DEFAULT_FISHEYE_SETTINGS.hyphenate,
    wordBuildIn,
    filmGrain:
      typeof src.filmGrain === 'boolean' ? src.filmGrain : DEFAULT_FISHEYE_SETTINGS.filmGrain,
    tuning: {
      ...DEFAULT_FISHEYE_TUNING,
      ...rawTuning,
    },
  };
}

export function loadLyricsSettings(): LyricsSettings {
  if (typeof window === 'undefined') return DEFAULT_LYRICS_SETTINGS;
  try {
    const raw = localStorage.getItem(LYRICS_SETTINGS_KEY);
    if (!raw) return DEFAULT_LYRICS_SETTINGS;
    const parsed = JSON.parse(raw);

    // Migration: fisheye_visual -> fisheye, codestyle_visual -> codestyle
    let style: LyricsStyle = parsed.style;
    if ((style as string) === 'fisheye_visual' || (style as string) === 'fisheye' || (style as string) === 'dreamglow') {
      style = 'classic';
    } else if ((style as string) === 'codestyle_visual') {
      style = 'codestyle';
    }

    const validStyles: LyricsStyle[] = [
      'classic',
      'visual',
      'constellation',
      'ship',
      'camera',
      'disc',
      'windows98',
      'player',
      'retro_phone',
      'dooreye',
      'chat_bubbles',
      'collage',
      'silhouette',
      'codestyle',
      'branches',
      'web',
    ];
    if (!validStyles.includes(style)) {
      style = 'classic';
    }

    // Default camera movement to OFF if user prefers reduced motion
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const cameraMovementEnabled =
      typeof parsed.cameraMovementEnabled === 'boolean'
        ? parsed.cameraMovementEnabled
        : !prefersReducedMotion;

    const chromaEnabled =
      typeof parsed.chromaEnabled === 'boolean' ? parsed.chromaEnabled : false;
    const chromaSpeed =
      typeof parsed.chromaSpeed === 'number'
        ? Math.max(10, Math.min(100, parsed.chromaSpeed))
        : 50;
    const chromaVividness =
      typeof parsed.chromaVividness === 'number'
        ? Math.max(20, Math.min(100, parsed.chromaVividness))
        : 80;

    // Migration: wordImagesEnabled from iconsEnabled
    const wordImagesEnabled =
      typeof parsed.wordImagesEnabled === 'boolean'
        ? parsed.wordImagesEnabled
        : typeof parsed.iconsEnabled === 'boolean'
        ? parsed.iconsEnabled
        : true;

    const validVisualStyles: VisualStyle[] = ['illustrated', 'line', 'emoji', 'off'];
    const visualStyle: VisualStyle = validVisualStyles.includes(parsed.visualStyle)
      ? parsed.visualStyle
      : 'illustrated';

    const validFrequencies: ImageFrequency[] = ['low', 'normal', 'high'];
    const imageFrequency: ImageFrequency = validFrequencies.includes(parsed.imageFrequency)
      ? parsed.imageFrequency
      : 'normal';

    const wordEffectsEnabled =
      typeof parsed.wordEffectsEnabled === 'boolean'
        ? parsed.wordEffectsEnabled
        : true;

    const validEffectFrequencies: EffectFrequency[] = ['low', 'normal', 'high'];
    const effectFrequency: EffectFrequency = validEffectFrequencies.includes(parsed.effectFrequency)
      ? parsed.effectFrequency
      : 'normal';

    const validEffectStrengths: EffectStrength[] = ['subtle', 'normal', 'strong'];
    const effectStrength: EffectStrength = validEffectStrengths.includes(parsed.effectStrength)
      ? parsed.effectStrength
      : 'normal';

    const screenShakeEnabled =
      typeof parsed.screenShakeEnabled === 'boolean'
        ? parsed.screenShakeEnabled
        : !prefersReducedMotion;

    const intenseEffectsEnabled =
      typeof parsed.intenseEffectsEnabled === 'boolean'
        ? parsed.intenseEffectsEnabled
        : DEFAULT_INTENSE_EFFECTS;

    const naturalColors =
      typeof parsed.naturalColors === 'boolean'
        ? parsed.naturalColors
        : true;

    const parsedDisc = parsed.disc && typeof parsed.disc === 'object' ? parsed.disc : {};
    const parsedTuning =
      parsedDisc.tuning && typeof parsedDisc.tuning === 'object' ? parsedDisc.tuning : {};

    const disc: DiscStyleSettings = {
      ...DEFAULT_DISC_SETTINGS,
      ...parsedDisc,
      wordsPerPhrase:
        parsedDisc.wordsPerPhrase === 1 ||
        parsedDisc.wordsPerPhrase === 2 ||
        parsedDisc.wordsPerPhrase === 3 ||
        parsedDisc.wordsPerPhrase === 4
          ? parsedDisc.wordsPerPhrase
          : 3,
      tuning: {
        ...DEFAULT_DISC_TUNING,
        ...parsedTuning,
      },
    };

    const quality: LyricsQuality =
      parsed.quality === 'low' || parsed.quality === 'high' || parsed.quality === 'auto'
        ? parsed.quality
        : 'auto';

    return {
      ...DEFAULT_LYRICS_SETTINGS,
      ...parsed,
      style,
      cameraMovementEnabled,
      chromaEnabled,
      chromaSpeed,
      chromaVividness,
      iconsEnabled: wordImagesEnabled,
      wordImagesEnabled,
      visualStyle,
      imageFrequency,
      wordEffectsEnabled,
      effectFrequency,
      effectStrength,
      screenShakeEnabled,
      intenseEffectsEnabled,
      naturalColors,
      quality,
      devOverlayEnabled: Boolean(parsed.devOverlayEnabled),
      disc,
      windows98: {
        ...DEFAULT_WINDOWS98_SETTINGS,
        ...(parsed.windows98 && typeof parsed.windows98 === 'object' ? parsed.windows98 : {}),
      },
      player: {
        ...DEFAULT_PLAYER_SETTINGS,
        ...(parsed.player && typeof parsed.player === 'object' ? parsed.player : {}),
      },
      retroPhone: {
        ...DEFAULT_RETRO_PHONE_SETTINGS,
        ...(parsed.retroPhone && typeof parsed.retroPhone === 'object' ? parsed.retroPhone : {}),
      },
      fisheye: migrateFisheyeSettings(parsed.fisheye, parsed),
      dooreye: {
        ...DEFAULT_DOOREYE_SETTINGS,
        ...(parsed.dooreye && typeof parsed.dooreye === 'object' ? parsed.dooreye : {}),
      },
      chatBubbles: {
        ...DEFAULT_CHAT_BUBBLES_SETTINGS,
        ...(parsed.chatBubbles && typeof parsed.chatBubbles === 'object' ? parsed.chatBubbles : {}),
      },
      collage: {
        ...DEFAULT_COLLAGE_SETTINGS,
        ...(parsed.collage && typeof parsed.collage === 'object' ? parsed.collage : {}),
        enabledCategories: {
          ...DEFAULT_COLLAGE_SETTINGS.enabledCategories,
          ...(parsed.collage?.enabledCategories && typeof parsed.collage.enabledCategories === 'object'
            ? parsed.collage.enabledCategories
            : {}),
        },
      },
      silhouette: {
        ...DEFAULT_SILHOUETTE_SETTINGS,
        ...(parsed.silhouette && typeof parsed.silhouette === 'object' ? parsed.silhouette : {}),
      },
      offsets: { ...parsed.offsets },
    };
  } catch {
    return DEFAULT_LYRICS_SETTINGS;
  }
}

export function saveLyricsSettings(settings: LyricsSettings): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LYRICS_SETTINGS_KEY, JSON.stringify(settings));
    window.dispatchEvent(new CustomEvent('chillify_lyrics_settings_updated', { detail: settings }));
  } catch {
    // ignore
  }
}
