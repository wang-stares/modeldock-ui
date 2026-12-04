import { useCallback, useEffect, useRef, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { BrandMark } from './BrandMark'
import { WindowControls } from './WindowControls'
import { APP_VERSION } from '../version'

export type LaunchPhase = 'connect' | 'probe' | 'ready' | 'error'

/**
 * 启动页：一枚品牌星芒，两道光弧轨道。
 *
 * 画面只有四样东西：缓慢流动的两团柔光、星芒与它的轨道、字标、一行阶段文案。
 * 进度不单独放进度条，而是**轨道本身被点亮**：外圈轨道按真实启动进度逐段点亮
 * （连接内核 22% → 读取硬件与偏好 64% → 准备完成 100%），另有一颗光点沿轨道匀速滑行。
 * 颜色全部读应用主题令牌（强调色、文字、描边、底色），浅色 / 深色、色板与深浅分套
 * 强调色都会跟着变，不另起一套配色。
 *
 * **每一帧都只走合成器**：所有动效只用 `transform` 与 `opacity`，并且挂在独立的
 * HTML 层上（不挂在 SVG 子元素上），所以轨道点亮、光点滑行、星芒呼吸都不会触发
 * 重绘或重排，刷新率跟显示器走——120 / 144 Hz 屏上能跑到 120 / 144 帧。
 *
 * 时间线（毫秒，从挂载算起），与 launch.css 里的动画延迟一一对应：
 * 0.00s 底色与柔光 → 0.10s 星芒入场 → 0.25s 柔光与远轨 → 0.45s 轨道与进度刻度
 * 0.55s / 0.68s「天」「枢」自遮罩下浮起 → 1.05s 阶段文案
 *
 * 入场走完（1.4s）之前不允许收场，满 2.6s 且内核就绪后再停 0.5s 展示「准备完成」，
 * 最后 0.56s 收场。冷启动 sidecar 慢时继续按真实进度等待，不提前收场。
 *
 * 启动页不跟随系统的「减少动态效果」压成 0.6 秒：很多 Windows（尤其云桌面）
 * 为了性能关掉了客户端动画，WebView 会报 prefers-reduced-motion，启动页就会
 * 一闪而过。这里固定播完整入场，同时保留「跳过启动动画」和 Esc 给不想看的人。
 */
const INTRO_MS = 1400
const MIN_VISIBLE_MS = 2600
const READY_HOLD_MS = 500
const EXIT_MS = 560
const QUICK_MIN_VISIBLE_MS = 800
const QUICK_READY_HOLD_MS = 120
const QUICK_EXIT_MS = 220

const STAGES: Record<LaunchPhase, { percent: number; label: string }> = {
  connect: { percent: 22, label: '正在连接本机内核' },
  probe: { percent: 64, label: '正在读取硬件与偏好' },
  ready: { percent: 100, label: '准备完成' },
  error: { percent: 100, label: '本机内核没有响应' },
}

/** 进度刻度：36 段，每段一个独立合成层，只用 opacity 点亮。 */
const ARC_SEGMENTS = 36
/** 徽记画布 300×233（viewBox 360×280 等比缩放 0.8333），轨道半径换算成 CSS 像素。 */
const ORBIT = { rx: 125, ry: 50, tilt: -12, cx: 150, cy: 50 }

const SEGMENTS = Array.from({ length: ARC_SEGMENTS }, (_, index) => {
  const t = (index / ARC_SEGMENTS) * Math.PI * 2
  // 切线方向取参数方程的导数：椭圆上各段的朝向才贴着轨道。
  const tangent = (Math.atan2(ORBIT.ry * Math.cos(t), -ORBIT.rx * Math.sin(t)) * 180) / Math.PI
  return {
    left: ORBIT.cx + ORBIT.rx * Math.cos(t),
    top: ORBIT.cy + ORBIT.ry * Math.sin(t),
    rotate: tangent,
  }
})

/** 四角星芒：独立一层（70×70，中心 (42,42)），呼吸只动这一层的 transform。 */
const STAR = 'M42 0C45.5 30 54 38.5 84 42 54 45.5 45.5 54 42 84 38.5 54 30 45.5 0 42 30 38.5 38.5 30 42 0Z'
const STAR_CORE = 'M42 14C43.6 34 50 40.4 70 42 50 43.6 43.6 50 42 70 40.4 50 34 43.6 14 42 34 40.4 40.4 34 42 14Z'

export function SplashScreen({ phase, error, quick = false, onRetry, onDone }: {
  phase: LaunchPhase
  error: string
  quick?: boolean
  onRetry: () => void
  onDone: () => void
}) {
  const [introDone, setIntroDone] = useState(false)
  const [minElapsed, setMinElapsed] = useState(false)
  const [skipped, setSkipped] = useState(false)
  const [closing, setClosing] = useState(false)
  const finished = useRef(false)
  const retryRef = useRef<HTMLButtonElement>(null)
  const settled = skipped || quick

  useEffect(() => {
    if (quick) {
      setIntroDone(true)
      const gate = window.setTimeout(() => setMinElapsed(true), QUICK_MIN_VISIBLE_MS)
      return () => window.clearTimeout(gate)
    }
    const intro = window.setTimeout(() => setIntroDone(true), INTRO_MS)
    const gate = window.setTimeout(() => setMinElapsed(true), MIN_VISIBLE_MS)
    return () => {
      window.clearTimeout(intro)
      window.clearTimeout(gate)
    }
  }, [quick])

  useEffect(() => {
    if (phase !== 'ready') return
    if (!introDone || !minElapsed) return
    const delay = settled ? (quick ? QUICK_READY_HOLD_MS : skipped ? 120 : READY_HOLD_MS) : READY_HOLD_MS
    const timer = window.setTimeout(() => setClosing(true), delay)
    return () => window.clearTimeout(timer)
  }, [phase, introDone, minElapsed, skipped, quick, settled])

  useEffect(() => {
    if (!closing) return
    const timer = window.setTimeout(() => {
      if (finished.current) return
      finished.current = true
      onDone()
    }, quick ? QUICK_EXIT_MS : EXIT_MS)
    return () => window.clearTimeout(timer)
  }, [closing, onDone, quick])

  const skip = useCallback(() => {
    setSkipped(true)
    setIntroDone(true)
    setMinElapsed(true)
  }, [])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== 'Escape' || phase === 'error') return
      event.preventDefault()
      skip()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, skip])

  useEffect(() => {
    if (phase !== 'error') return
    const timer = window.setTimeout(() => retryRef.current?.focus(), 120)
    return () => window.clearTimeout(timer)
  }, [phase])

  const stage = STAGES[phase]
  const isError = phase === 'error'
  const percent = stage.percent
  const detail = isError
    ? (/failed to fetch|load failed|network ?error/i.test(error) || !error.trim()
        ? '本机 sidecar 没有在预期时间内就绪。请检查端口占用、安装目录与日志，然后重新连接。'
        : error)
    : ''
  const lit = isError ? 0 : Math.round((percent / 100) * ARC_SEGMENTS)

  return (
    <section
      className={`launch ${settled ? 'is-settled' : ''} ${quick ? 'is-quick' : ''} ${closing ? 'is-leaving' : ''}`}
      data-phase={phase}
      aria-label={isError ? '本机内核没有响应' : '天枢正在启动'}
      aria-busy={phase !== 'ready' && !isError}
    >
      <div className="launch-aura" aria-hidden><i /><i /></div>

      <header className="launch-chrome" data-tauri-drag-region>
        <div className="launch-brand" data-tauri-drag-region>
          <BrandMark size={22} />
          <span>天枢</span>
        </div>
        <div className="launch-chrome-spacer" data-tauri-drag-region />
        <WindowControls />
      </header>

      <main className="launch-stage">
        <div className="launch-emblem" aria-hidden>
          {/* 柔光与远轨：静态内容，只做一次 opacity 淡入。 */}
          <svg className="launch-emblem-glow" viewBox="0 40 360 280">
            <defs>
              <radialGradient id="lq-bloom" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="var(--emblem)" stopOpacity="0.30" />
                <stop offset="52%" stopColor="var(--emblem)" stopOpacity="0.08" />
                <stop offset="100%" stopColor="var(--emblem)" stopOpacity="0" />
              </radialGradient>
            </defs>
            <circle cx="180" cy="180" r="150" fill="url(#lq-bloom)" />
            <ellipse cx="180" cy="180" rx="172" ry="74" transform="rotate(-12 180 180)" fill="none" stroke="var(--line-strong)" strokeWidth="1" />
          </svg>

          {/* 底轨、近轨光弧与卫星点：同样静态。 */}
          <svg className="launch-emblem-rings" viewBox="0 40 360 280">
            <defs>
              <linearGradient id="lq-arc" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="var(--emblem)" stopOpacity="0" />
                <stop offset="46%" stopColor="var(--emblem)" stopOpacity="0.62" />
                <stop offset="100%" stopColor="var(--emblem)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <ellipse cx="180" cy="180" rx="150" ry="60" transform="rotate(-12 180 180)" fill="none" stroke="var(--line-strong)" strokeWidth="1" />
            <ellipse cx="180" cy="180" rx="100" ry="38" transform="rotate(-12 180 180)" fill="none" stroke="url(#lq-arc)" strokeWidth="1.2" />
            <circle cx="307" cy="188" r="3.4" fill="var(--emblem)" />
          </svg>

          {/* 进度刻度：36 段，各自一层，只用 opacity 点亮。 */}
          <div className="launch-arc">
            {SEGMENTS.map((segment, index) => (
              <i
                key={index}
                className={index < lit ? 'is-lit' : ''}
                style={{ left: `${segment.left}px`, top: `${segment.top}px`, transform: `translate(-50%, -50%) rotate(${segment.rotate}deg)` }}
              />
            ))}
          </div>

          {/* 滑行光点：先压缩再旋转才是椭圆轨道（压缩必须套在旋转外面），光点反向拉伸还原成圆。 */}
          <div className="launch-runner">
            <div className="launch-runner-squash">
              <div className="launch-runner-spin"><i /></div>
            </div>
          </div>

          {/* 星芒：独立一层，呼吸只动 transform。 */}
          <div className="launch-star-wrap">
            <svg viewBox="0 0 84 84">
              <defs>
                <linearGradient id="lq-star-fill" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="var(--emblem-hi)" />
                  <stop offset="100%" stopColor="var(--emblem)" />
                </linearGradient>
              </defs>
              <path d={STAR} fill="url(#lq-star-fill)" />
              <path className="launch-star-core" d={STAR_CORE} />
            </svg>
          </div>
        </div>

        <div className="launch-word" aria-label="天枢">
          <span><i>天</i></span><span><i>枢</i></span>
        </div>

        <div className="launch-status" role="status" aria-live="polite">
          <span className={`launch-dot ${isError ? 'error' : phase === 'ready' ? 'ready' : ''}`} />
          <span>{stage.label}</span>
        </div>

        {isError && (
          <div className="launch-error" role="alert">
            <p title={error}>{detail}</p>
            <button ref={retryRef} className="btn primary" onClick={onRetry}>
              <RefreshCw />
              重新连接
            </button>
          </div>
        )}

        {!isError && !closing && !quick && (
          <button className="launch-skip" onClick={skip}>
            跳过启动动画 <kbd>Esc</kbd>
          </button>
        )}

        {!isError && (
          <div className="sr-only" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="启动进度" />
        )}
      </main>

      <footer className="launch-foot">
        <span>v{APP_VERSION}</span>
        <span className="launch-foot-mid">本地推理 · 数据不出设备</span>
        <span>Windows 10 / 11 x64</span>
      </footer>
    </section>
  )
}
