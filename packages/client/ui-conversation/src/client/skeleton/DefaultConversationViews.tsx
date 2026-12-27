import { useEffect, useRef, useState } from 'react'
import type { ConversationSessionSlotProps } from '../contract/slots.ts'
import { conversationPhase } from '../contract/snapshot.ts'
import { resolveActiveView } from '../view-selection.ts'
import { installStudioTraceWheel } from './studio-trace-wheel.ts'
import { restoredViewRequest } from '../stores.ts'
import css from './ConversationRoot.module.css'

/**
 * Renders the active Session view inside the resident scrollport and keeps
 * the input draft persisted while blank Hero chrome is visible.
 * @param props - Strict Session input/store, view ledger, and render shares.
 * @returns the active view area, or null while the Session remains blank.
 */
export function DefaultConversationViews({
  view, useSession, useConversation, useConversationViews, inputActions, useStore, actions,
  renderSlot, bindDraftPersistence, openView, useInspectCall, useInspectRequest, studioTrace,
}: ConversationSessionSlotProps) {
  const tabs = useConversationViews(value => value)
  const inspectCall = useInspectCall(value => value)
  const inspectRequest = useInspectRequest(value => value)
  const selectedId = useStore(s => s.view)
  const active = resolveActiveView(tabs, selectedId)
  const session = useSession(s => s)
  const conversation = useConversation(s => s)
  const viewRequest = useStore(s => restoredViewRequest(s.viewRequest))
  const blank = session.blank && conversationPhase(session, conversation) === 'blank' && !studioTrace?.fullscreen
  const viewId = view ?? active?.id
  const hasTrace = tabs.some(tab => tab.id === 'trajectory')
  const fullscreen = studioTrace?.fullscreen === true || viewId === 'trajectory'
  const preview = !blank && hasTrace && viewId === 'chat' && !fullscreen && session.running && studioTrace?.previewEnabled
  const [hovering, setHovering] = useState(false)
  const traceHost = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const host = traceHost.current
    if (!preview || host === null) return
    let frame: number | undefined
    let x = 0, y = 0
    let releaseWheel: (() => void) | undefined
    const paint = (): void => {
      frame = undefined
      const rect = host.getBoundingClientRect()
      host.style.setProperty('--trace-x', `${x - rect.left}px`)
      host.style.setProperty('--trace-y', `${y - rect.top}px`)
      if (releaseWheel === undefined) {
        releaseWheel = installStudioTraceWheel(host)
        setHovering(true)
      }
    }
    const move = (event: PointerEvent): void => {
      if (event.pointerType === 'touch') return
      x = event.clientX
      y = event.clientY
      frame ??= window.requestAnimationFrame(paint)
    }
    const leave = (): void => {
      if (frame !== undefined) window.cancelAnimationFrame(frame)
      frame = undefined
      releaseWheel?.()
      releaseWheel = undefined
      setHovering(false)
    }
    host.addEventListener('pointermove', move)
    host.addEventListener('pointerleave', leave)
    host.addEventListener('pointercancel', leave)
    window.addEventListener('blur', leave)
    return () => {
      host.removeEventListener('pointermove', move)
      host.removeEventListener('pointerleave', leave)
      host.removeEventListener('pointercancel', leave)
      window.removeEventListener('blur', leave)
      leave()
      host.style.removeProperty('--trace-x')
      host.style.removeProperty('--trace-y')
    }
  }, [preview])
  useEffect(() => {
    if (studioTrace === undefined) return
    const close = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      studioTrace.close()
      if (selectedId === 'trajectory') actions.setView('chat')
    }
    window.addEventListener('keydown', close)
    return () => { window.removeEventListener('keydown', close) }
  }, [studioTrace, selectedId, actions])

  useEffect(() => {
    const unbindDraftPersistence = bindDraftPersistence(actions.setDraft)
    inputActions.persistDraft()
    return () => { unbindDraftPersistence() }
    // The Session input owns content before this persistence writer is attached.
  }, [inputActions])

  if (blank) return null
  const owner = { inspectCall, inspectRequest, viewRequest, openView, completeViewRequest: actions.completeViewRequest }
  if (studioTrace !== undefined && hasTrace && (viewId === 'chat' || viewId === 'trajectory')) {
    return (
      <div ref={traceHost} className={css.studioViews} data-studio-views="" data-fullscreen={fullscreen || undefined}
        data-revealing={preview && hovering || undefined}>
        <div className={css.studioChat}>{renderSlot('conversation.view', owner, { only: 'chat' })}</div>
        {fullscreen && <div className={css.traceMasthead} data-studio-trace-masthead="">
          <span className={css.traceMark} aria-hidden="true">↗</span>
          <h1>{studioTrace.title}</h1>
          <button type="button" className={css.traceClose} onClick={() => {
            studioTrace.close()
            if (viewId === 'trajectory') actions.setView('chat')
          }}><span aria-hidden="true">×</span>{studioTrace.closeLabel}</button>
        </div>}
        {(fullscreen || (preview && hovering)) && <div className={css.studioTrace} data-studio-trajectory="" aria-hidden={!fullscreen} ref={(element) => { element?.toggleAttribute('inert', !fullscreen) }}>
          {renderSlot('conversation.view', owner, { only: 'trajectory' })}
        </div>}
      </div>
    )
  }
  return (
    <div className={css.viewArea}>
      {viewId !== undefined && renderSlot('conversation.view', {
        inspectCall,
        inspectRequest,
        viewRequest,
        openView,
        completeViewRequest: actions.completeViewRequest,
      }, { only: viewId })}
    </div>
  )
}
