// DISC-19 — a notification record as a row of the bell's panel and of the
// Notificaciones page: the app's icon for its type (notifications_page.dart
// _getIcon), the listing photo when the server put a thumbKey in data, and
// where a click opens (notificationPath, NOT-01).
import {
  Bell, CircleAlert, CircleCheck, CirclePause, CircleX, Clock, CreditCard, Eye, Heart, Pencil, BadgeCheck, Star,
  ThumbsUp, TriangleAlert, UserPlus, ClipboardCheck, KeyRound, ShieldAlert, Tag, Plug,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { notificationPath } from '@/lib/notificationPath'
import { thumbnail } from '@/lib/imageUrl'
import type { NotificationItem } from '@/app/components/ui/Notifications'
import type { NotificationRecord } from './notificationsService'
import { notificationTime } from './notificationWords'

export type IconKey =
  | 'userPlus' | 'check' | 'clock' | 'pause' | 'pencil' | 'seal' | 'eye' | 'heart' | 'star' | 'x' | 'alert'
  | 'card' | 'warning' | 'thumbsUp' | 'bell' | 'approval' | 'key' | 'shield' | 'tag' | 'plug'

const ICON_BY_TYPE: Record<string, IconKey> = {
  realtorClaim: 'userPlus',
  listingPublished: 'check',
  listingReactivated: 'check',
  listingExpiring: 'clock',
  listingDeactivated: 'pause',
  listingUpdatedByAgent: 'pencil',
  listingSold: 'seal',
  listingRented: 'seal',
  viewMilestone: 'eye',
  favoriteAdded: 'heart',
  favoritePriceDrop: 'heart',
  realtorApproved: 'star',
  realtorRejected: 'x',
  newOpportunity: 'star',
  emailVerified: 'seal',
  paymentFailed: 'alert',
  paymentCanceled: 'alert',
  paymentRefunded: 'card',
  paymentExpired: 'card',
  claimLimitReached: 'warning',
  realtorAssignment: 'thumbsUp',
  realtorAssignmentPending: 'thumbsUp',
  realtorAssignmentAccepted: 'thumbsUp',
  realtorAssignmentDeclined: 'thumbsUp',
  realtorAssignmentLost: 'thumbsUp',
  // IA-32 (b-ia-act-notif): what your AI sends, each with its own weight.
  approvalWaiting: 'approval',
  aiPermissionRequested: 'key',
  aiAccessDenied: 'shield',
  aiChangesDone: 'tag',
  aiConnectionExpiring: 'clock',
  aiConnectionByAdmin: 'plug',
  aiConnectionRoleChanged: 'plug',
}

export const iconKeyFor = (type: string): IconKey => ICON_BY_TYPE[type] ?? 'bell'

const ICONS: Record<IconKey, ReactNode> = {
  userPlus: <UserPlus />, check: <CircleCheck />, clock: <Clock />, pause: <CirclePause />, pencil: <Pencil />,
  seal: <BadgeCheck />, eye: <Eye />, heart: <Heart />, star: <Star />, x: <CircleX />, alert: <CircleAlert />,
  card: <CreditCard />, warning: <TriangleAlert />, thumbsUp: <ThumbsUp />, bell: <Bell />,
  approval: <ClipboardCheck />, key: <KeyRound />, shield: <ShieldAlert />, tag: <Tag />, plug: <Plug />,
}

export interface NotificationRowItem extends NotificationItem {
  /** Where a click opens. */
  path: string
  /** RATE-03: the asesor a «¿Cómo te fue con …?» ask is about (the bell opens the rating window for him). */
  ratingFor?: string
}

export function toRowItem(r: NotificationRecord, now: Date = new Date()): NotificationRowItem {
  const thumbKey = typeof r.data.thumbKey === 'string' ? r.data.thumbKey.trim() : ''
  const title = r.title.trim()
  return {
    id: r.id,
    text: title || r.body,
    detail: title && r.body ? r.body : undefined,
    time: notificationTime(r.createdAt, now),
    unread: !r.isRead,
    avatarName: '',
    icon: ICONS[iconKeyFor(r.type)],
    thumbUrl: thumbKey ? thumbnail(thumbKey) : undefined,
    path: notificationPath(r.type, r.data),
    ...((r.type === 'ratingAsk' || r.type === 'ratingAskChat') && typeof r.data.asesorUid === 'string' && r.data.asesorUid ? { ratingFor: r.data.asesorUid } : {}),
  }
}
