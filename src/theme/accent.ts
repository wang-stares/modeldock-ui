/**
 * 强调色：预设只负责快速起步，任意 HEX 都能用；
 * --on-accent（强调色上的文字）按相对亮度自动取白或近黑，浅色强调色不会白字糊成一片。
 */

export interface AccentPreset {
  name: string
  value: string
}

export const accentPresets: AccentPreset[] = [
  { name: 'Miuix 蓝', value: '#3482ff' },
  { name: '深蓝', value: '#277af7' },
  { name: '湖青', value: '#0a9e8c' },
  { name: '莓红', value: '#d64570' },
  { name: '石墨', value: '#5b6472' },
  { name: '琥珀', value: '#c47a12' },
  { name: '紫罗兰', value: '#7a5cff' },
  { name: '森绿', value: '#2f8f5b' },
]

const DEFAULT_ACCENT = '#3482ff'
const HEX = /^#([0-9a-fA-F]{6})$/

function channels(hex: string): [number, number, number] | null {
  const match = HEX.exec(hex.trim())
  if (!match) return null
  const value = Number.parseInt(match[1], 16)
  return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff]
}

/** WCAG 相对亮度（sRGB 线性化）；非法值按默认蓝算，避免把文字刷成黑色。 */
export function relativeLuminance(hex: string): number {
  const rgb = channels(hex) ?? channels(DEFAULT_ACCENT)!
  const linear = rgb.map(value => {
    const channel = value / 255
    return channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
}

/** 强调色上的文字颜色：亮底用近黑，暗底用白。阈值兼顾品牌蓝仍用白字。 */
export function onAccent(hex: string): '#ffffff' | '#101114' {
  return relativeLuminance(hex) > 0.35 ? '#101114' : '#ffffff'
}
