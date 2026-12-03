/**
 * 换页：只换一页，不搬舞台。
 *
 * 旧页当场卸载，新页的内容做一次很短的上浮 + 淡入（见 global.css 的 `.page-enter`）。
 * 不再有轨道、站位、视差、幽灵层：卡片底板与滚动容器原地不动，动的只有新页的内容本身。
 */
import { useCallback, useRef, useState, type ReactNode } from 'react'

export interface PageSwap<K extends string> {
  page: K
  /** 每次真正换页加一；页面内容以它作 key 重放入场动画。 */
  seq: number
  /** 1 往后翻、-1 往回翻；只用来让入场方向有细微差别。 */
  dir: 1 | -1
  go: (next: K) => void
  /** 不播动画的直接落位（启动落点、引导的内部跳转）。 */
  jump: (next: K) => void
  target: () => K
}

export function usePageSwap<K extends string>(initial: K, order: (key: K) => number): PageSwap<K> {
  const [page, setPage] = useState<K>(initial)
  const [seq, setSeq] = useState(0)
  const [dir, setDir] = useState<1 | -1>(1)
  const current = useRef<K>(initial)

  const go = useCallback((next: K) => {
    if (next === current.current) return
    setDir(order(next) >= order(current.current) ? 1 : -1)
    current.current = next
    setPage(next)
    setSeq(value => value + 1)
  }, [order])

  const jump = useCallback((next: K) => {
    if (next === current.current) return
    current.current = next
    setPage(next)
  }, [])

  const target = useCallback(() => current.current, [])

  return { page, seq, dir, go, jump, target }
}

/** 主舞台的固定取景框：滚动容器随页换掉（滚动位置归零），动画只挂在内容层。 */
export function PageStage({ page, seq, children }: {
  page: string
  seq: number
  children: ReactNode
}) {
  return (
    <div className="shot-carriage">
      <div className="shot-page" key={page}>
        {/* 动画挂在滚动容器本身：不新增会变成定位包含块的包裹层，设置页的绝对定位舞台不受影响。 */}
        <div className="shot-body page-enter" key={seq}>
          {children}
        </div>
      </div>
    </div>
  )
}
