/**
 * 画布指针处理（TDD LD-04 / AC-106）
 * - DOM PointerEvent → 画布内 CSS px 坐标
 * - 拖拽期间锁定页面滚动（body.dragging-canvas），抬起即恢复
 */
import type { ScenePointerEvent } from './scene/types'

export function attachPointer(canvas: HTMLCanvasElement, dispatch: (e: ScenePointerEvent) => void): () => void {
  const toScene = (e: PointerEvent, type: ScenePointerEvent['type']): ScenePointerEvent => {
    const rect = canvas.getBoundingClientRect()
    return { type, x: e.clientX - rect.left, y: e.clientY - rect.top, pressed: type === 'down' || type === 'move' ? e.pressure > 0 || (e.buttons & 1) === 1 : false }
  }

  const down = (e: PointerEvent) => {
    e.preventDefault()
    canvas.setPointerCapture(e.pointerId)
    document.body.classList.add('dragging-canvas')
    dispatch(toScene(e, 'down'))
  }
  const move = (e: PointerEvent) => {
    if (document.body.classList.contains('dragging-canvas') || e.buttons === 0) {
      // 非拖拽的 move 也派发（供 hover 命中检测），但仅按住时阻止默认
      if (document.body.classList.contains('dragging-canvas')) e.preventDefault()
    }
    dispatch(toScene(e, 'move'))
  }
  const up = (e: PointerEvent) => {
    if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId)
    if (document.body.classList.contains('dragging-canvas')) document.body.classList.remove('dragging-canvas')
    dispatch(toScene(e, 'up'))
  }
  const leave = () => dispatch({ type: 'leave', x: -1, y: -1, pressed: false })

  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', up)
  canvas.addEventListener('pointerleave', leave)
  return () => {
    canvas.removeEventListener('pointerdown', down)
    canvas.removeEventListener('pointermove', move)
    canvas.removeEventListener('pointerup', up)
    canvas.removeEventListener('pointercancel', up)
    canvas.removeEventListener('pointerleave', leave)
    document.body.classList.remove('dragging-canvas')
  }
}
