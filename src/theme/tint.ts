/**
 * 界面色板：预设只提供种子色与浓度，真正的三块中性底由这里统一推导。
 *
 * 做法：种子色贡献色相与饱和度，明度围绕主题基准只做小幅变化，
 * 所以任意色相、任意浓度下正文对比度都稳；浓度只控制「染得多明显」。
 * 中性（浓度 0）直接回基础灰，和旧版令牌逐字节一致。
 */

export type TintPreset = 'neutral' | 'sand' | 'mist' | 'celadon' | 'plum' | 'custom'

export interface TintPresetInfo {
  value: Exclude<TintPreset, 'custom'>
  name: string
  seed: string
  strength: number
}

export interface TintChoice {
  seed: string
  strength: number
}

export interface TintSolids {
  canvas: string
  rail: string
  surface: string
}

export const tintPresets: TintPresetInfo[] = [
  { value: 'neutral', name: '中性', seed: '#808080', strength: 0 },
  { value: 'sand', name: '暖砂', seed: '#c9a063', strength: 46 },
  { value: 'mist', name: '冷雾', seed: '#6f8fb3', strength: 42 },
  { value: 'celadon', name: '青瓷', seed: '#6fa88a', strength: 42 },
  { value: 'plum', name: '暮紫', seed: '#8f7bb0', strength: 42 },
]

export interface TintSwatch {
  name: string
  hex: string
}

export interface TintSwatchGroup {
  name: string
  colors: TintSwatch[]
}

/** 自定义色板的常用色：按冷暖分组，都是中等明度的种子色，浓度变化后仍能保持正文对比度。 */
export const tintSwatchGroups: TintSwatchGroup[] = [
  {
    name: '中性',
    colors: [
      { name: '雾灰', hex: '#8A8F98' },
      { name: '暖灰', hex: '#A79E92' },
      { name: '砂白', hex: '#C9C2B8' },
      { name: '石板', hex: '#6E7681' },
      { name: '石墨', hex: '#4B5563' },
      { name: '炭青', hex: '#2F3545' },
    ],
  },
  {
    name: '暖色',
    colors: [
      { name: '暖砂', hex: '#C9A063' },
      { name: '琥珀', hex: '#D08A4A' },
      { name: '陶土', hex: '#C26B4A' },
      { name: '朱砂', hex: '#C24E4E' },
      { name: '莓红', hex: '#B84A62' },
      { name: '玫瑰', hex: '#A85A72' },
    ],
  },
  {
    name: '冷色',
    colors: [
      { name: '冷雾', hex: '#6F8FB3' },
      { name: '湖蓝', hex: '#5B8DB8' },
      { name: '靛蓝', hex: '#4F7FD0' },
      { name: '紫罗兰', hex: '#6C6FB8' },
      { name: '暮紫', hex: '#8F7BB0' },
      { name: '青灰', hex: '#5F7F8F' },
    ],
  },
  {
    name: '自然',
    colors: [
      { name: '青瓷', hex: '#6FA88A' },
      { name: '森绿', hex: '#5E9B6E' },
      { name: '苔绿', hex: '#7C9A52' },
      { name: '橄榄', hex: '#9A9A4E' },
      { name: '松石', hex: '#4E9B8A' },
      { name: '海盐', hex: '#7FA8A0' },
    ],
  },
]

export const defaultTintSeed = '#6f8fb3'
export const defaultTintStrength = 42

const NEUTRAL_LIGHT: TintSolids = { canvas: '#f7f7f7', rail: '#ffffff', surface: '#ffffff' }
const NEUTRAL_DARK: TintSolids = { canvas: '#242424', rail: '#242424', surface: '#2d2d2d' }

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function hexToRgb(hex: string): [number, number, number] | null {
  const match = /^#([0-9a-fA-F]{6})$/.exec(hex.trim())
  if (!match) return null
  const value = Number.parseInt(match[1], 16)
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff]
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  const delta = max - min
  if (delta === 0) return [0, 0, l]
  const s = delta / (1 - Math.abs(2 * l - 1))
  let h: number
  if (max === rn) h = ((gn - bn) / delta) % 6
  else if (max === gn) h = (bn - rn) / delta + 2
  else h = (rn - gn) / delta + 4
  return [((h * 60) % 360 + 360) % 360, s, l]
}

function hslToHex(h: number, s: number, l: number): string {
  const saturation = clamp(s, 0, 1)
  const lightness = clamp(l, 0, 1)
  const c = (1 - Math.abs(2 * lightness - 1)) * saturation
  const hp = (((h % 360) + 360) % 360) / 60
  const x = c * (1 - Math.abs((hp % 2) - 1))
  let r = 0
  let g = 0
  let b = 0
  if (hp < 1) [r, g, b] = [c, x, 0]
  else if (hp < 2) [r, g, b] = [x, c, 0]
  else if (hp < 3) [r, g, b] = [0, c, x]
  else if (hp < 4) [r, g, b] = [0, x, c]
  else if (hp < 5) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]
  const m = lightness - c / 2
  const to = (value: number) => Math.round((value + m) * 255).toString(16).padStart(2, '0')
  return `#${to(r)}${to(g)}${to(b)}`
}

/** 预设直接取预设里的种子与浓度；自定义才读用户值，非法值回落默认。 */
export function resolveTint(tint: TintPreset, seed: string, strength: number): TintChoice {
  const preset = tintPresets.find(item => item.value === tint)
  if (preset) return { seed: preset.seed, strength: preset.strength }
  return {
    seed: hexToRgb(seed) ? seed.trim().toUpperCase() : defaultTintSeed,
    strength: Number.isFinite(strength) ? clamp(Math.round(strength), 0, 100) : defaultTintStrength,
  }
}

/** 由种子色与浓度推导浅色 / 深色的画布、导航、卡片三块纯色底。 */
export function tintSolids(
  theme: 'light' | 'dark',
  tint: TintPreset,
  seed: string,
  strength: number,
): TintSolids {
  const choice = resolveTint(tint, seed, strength)
  if (choice.strength <= 0) return theme === 'light' ? NEUTRAL_LIGHT : NEUTRAL_DARK

  const rgb = hexToRgb(choice.seed)
  if (!rgb) return theme === 'light' ? NEUTRAL_LIGHT : NEUTRAL_DARK
  const [h, s] = rgbToHsl(...rgb)
  const k = choice.strength / 100

  if (theme === 'light') {
    // 浅色底接近纯白，HSL 的饱和度在高明度下几乎染不出来：
    // 浓度同时压一点明度、放大饱和度权重，才能得到肉眼可见又不脏的底色。
    const saturation = Math.min(s * k * 2.2, 0.8)
    return {
      canvas: hslToHex(h, saturation, 0.9686 - k * 0.05),
      rail: hslToHex(h, saturation * 0.8, 1 - k * 0.05),
      surface: hslToHex(h, saturation * 0.9, 1 - k * 0.05),
    }
  }

  const saturation = Math.min(s * k * 0.42, 0.35)
  return {
    canvas: hslToHex(h, saturation, 0.1412),
    rail: hslToHex(h, saturation * 0.8, 0.1412),
    surface: hslToHex(h, saturation * 0.9, 0.1765),
  }
}
