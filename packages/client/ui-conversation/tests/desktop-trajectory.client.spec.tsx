// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { DefaultConversationViews } from '../src/client/skeleton/DefaultConversationViews.tsx'
import type { ConversationSessionSlotProps } from '../src/client/contract/slots.ts'

afterEach(cleanup)

function source<T>(snapshot: T) {
  return <R,>(select: (value: T) => R): R => select(snapshot)
}

function props(running: boolean, fullscreen = false, blank = false) {
  const close = vi.fn()
  const value = {
    useSession: source({ blank, running }),
    useConversation: source({ activeTargets: new Set<string>() }),
    useConversationViews: source([{ id: 'chat', label: 'Chat' }, { id: 'trajectory', label: 'Trajectory' }]),
    useInspectRequest: source(undefined),
    useInspectCall: source(undefined),
    useStore: source({ view: 'chat', viewRequest: null }),
    inputActions: { persistDraft: vi.fn() },
    actions: { setDraft: vi.fn(), setView: vi.fn(), completeViewRequest: vi.fn() },
    bindDraftPersistence: () => () => {},
    openView: vi.fn(),
    renderSlot: (_name: string, _owner: object, options: { only: string }) => <p>{options.only}</p>,
    studioTrace: { fullscreen, previewEnabled: true, title: 'Trajectory', closeLabel: 'Close trajectory', close },
  }
  return { value: value as never as ConversationSessionSlotProps, close }
}

it('reveals the real trajectory view only while processing inside the conversation body', async () => {
  const initial = props(true)
  const { container, rerender } = render(<div><DefaultConversationViews {...initial.value} /><textarea aria-label="Draft" /></div>)
  const body = container.querySelector('[data-fullscreen]') ?? screen.getByText('chat').parentElement?.parentElement
  expect(body).toBeTruthy()
  expect(container.querySelector('[data-revealing]')).toBeNull()
  expect(container.querySelector('[data-studio-trajectory]')).toBeNull()
  fireEvent.pointerMove(body!, { pointerType: 'mouse', clientX: 100, clientY: 100 })
  await screen.findByText('trajectory')
  expect(container.querySelector('[data-revealing]')).toBeTruthy()
  expect(container.querySelector('[data-studio-trajectory]')?.hasAttribute('inert')).toBe(true)
  fireEvent.pointerLeave(body!)
  fireEvent.pointerMove(screen.getByRole('textbox', { name: 'Draft' }))
  expect(container.querySelector('[data-revealing]')).toBeNull()
  rerender(<DefaultConversationViews {...props(false).value} />)
  expect(container.querySelector('[data-studio-trajectory]')).toBeNull()
})

it('batches a burst of pointer moves into one layout read and skips idle sessions', () => {
  vi.useFakeTimers()
  try {
    const { container, rerender } = render(<DefaultConversationViews {...props(true).value} />)
    const body = container.querySelector<HTMLElement>('[data-studio-views]')!
    const measure = vi.spyOn(body, 'getBoundingClientRect')
    for (let x = 0; x < 100; x++) fireEvent.pointerMove(body, { pointerType: 'mouse', clientX: x, clientY: 40 })
    act(() => { vi.advanceTimersToNextFrame() })
    expect(measure).toHaveBeenCalledTimes(1)
    expect(body.style.getPropertyValue('--trace-x')).toBe('99px')
    fireEvent.pointerMove(body, { pointerType: 'mouse', clientX: 120, clientY: 40 })
    rerender(<DefaultConversationViews {...props(false).value} />)
    fireEvent.pointerMove(body, { pointerType: 'mouse', clientX: 130, clientY: 40 })
    act(() => { vi.advanceTimersToNextFrame() })
    expect(measure).toHaveBeenCalledTimes(1)
  } finally {
    vi.useRealTimers()
  }
})

it('opens an empty session trajectory in fullscreen and offers pointer and keyboard closing', () => {
  const initial = props(false, true, true)
  const { container } = render(<DefaultConversationViews {...initial.value} />)
  const trace = container.querySelector('[data-studio-trajectory]')
  expect(trace?.hasAttribute('inert')).toBe(false)
  expect(trace?.getAttribute('aria-hidden')).toBe('false')
  fireEvent.click(screen.getByRole('button', { name: 'Close trajectory' }))
  expect(initial.close).toHaveBeenCalledOnce()
  fireEvent.keyDown(window, { key: 'Escape' })
  expect(initial.close).toHaveBeenCalledTimes(2)
})
