import type { NotificationQueue, SubscriptionBilling } from '../application/ports'
import { uid } from '../clinic'
export const previewOutbox: NotificationQueue = {
  stage(outbox, message) {
    if (!outbox.some((m) => m.event === message.event)) outbox.unshift({ ...message, id: uid() })
  },
}
export const demoBilling: SubscriptionBilling = {
  async verify({ amount }) {
    return { reference: 'demo-' + uid(), amount }
  },
}
