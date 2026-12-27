/** Maps observed Session activity to the desktop status indicator. */
import { isRunningTool, type ChatNode } from '../contract/chat-nodes.ts'
import type { ChatFlowSlotProps } from '../contract/slots.ts'
import { AiStatus, type AiStatusState } from './AiStatus.tsx'

export function DesktopAiStatus({ useChat, useChatNode, running, paused, t }: Pick<ChatFlowSlotProps, 'useChat' | 'useChatNode' | 't'> & { running: boolean; paused: boolean }) {
  const anchor = useChat(snapshot => snapshot.navigation.items().at(-1)?.anchorKey)
  const turn = useChatNode(anchor ?? '', node => node?.location.kind === 'turn' || node?.location.kind === 'step' ? node.location.turn : undefined)
  const tail = useChat(snapshot => snapshot.order.at(-1))
  const phase = useChatNode(tail ?? '', (value): AiStatusState => {
    const node = value as ChatNode | undefined
    if (node?.kind === 'tool-call' && isRunningTool(node.data.root)) {
      const { name } = node.data.root
      if (name === 'web_search' || name === 'web_fetch') return 'researching'
      if (['write', 'edit', 'apply_patch'].includes(name)) return 'writing'
      if (name === 'read' || name === 'read_image') return 'analyzing'
      return 'executing'
    }
    const block = node?.kind === 'assistant-step' ? node.data.blocks.at(-1) : undefined
    return block?.kind === 'text' && block.text !== '' ? 'writing' : 'thinking'
  })
  const reason = turn?.end?.data.reason.kind
  const state = running ? paused ? 'paused' : phase : reason === 'completed' ? 'done' : reason === 'error' ? 'error' : reason === undefined ? null : 'stopped'
  if (state === null) return null
  return <AiStatus state={state} startTime={turn?.start?.time} endTime={running ? undefined : turn?.end?.time} t={t} />
}
