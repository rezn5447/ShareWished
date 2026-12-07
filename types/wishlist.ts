export type Priority = 'low' | 'normal' | 'must'
export interface Purchase {
  /** Display name the gifter entered when claiming. */
  by: string
  /** ISO date string. */
  at: string
}
export interface WishlistItem {
  id: string
  title: string
  url: string
  retailer: string
  image: string
  price: number
  note?: string
  priority: Priority
  addedAt: string
  /** ISO date of the last change to the item's details. Set by the database; priority changes don't count. */
  editedAt?: string
  /**
   * Only ever present on the visitor (gifter) view of a list.
   * The owner selectors strip this field so it can never be rendered to them.
   */
  purchase?: Purchase
}
export interface Wishlist {
  id: string
  ownerId: string
  ownerName: string
  title: string
  occasion: string
  eventDate?: string
  note?: string
  cover: CoverKey
  shareId: string
  createdAt: string
  /** Listed in the activity feed for everyone signed in. Off means link-only. */
  showInFeed: boolean
  items: WishlistItem[]
}
/**
 * Someone else's list the user saved, as shown on the Lists tab. Card fields
 * only: no items and never any claim data.
 */
export interface SavedList {
  shareId: string
  title: string
  ownerName: string
  occasion: string
  eventDate?: string
  cover: CoverKey
  itemCount: number
  savedAt: string
}
/**
 * One entry in the activity feed (beta). Card fields only: never claim data,
 * and no user ids.
 */
export type FeedEntry =
  | {
      kind: 'joined'
      at: string
      isMe: boolean
      /** Missing for email sign-ups with no name yet. */
      actorName?: string
      actorImage?: string
    }
  | {
      kind: 'list_created'
      at: string
      isMe: boolean
      actorName: string
      actorImage?: string
      shareId: string
      title: string
      cover: CoverKey
      occasion: string
      itemCount: number
    }
export type CoverKey = 'birthday' | 'wedding' | 'home' | 'baby' | 'holiday' | 'just-because'
export interface User {
  id: string
  name: string
  email: string
}
export interface LinkPreview {
  title: string
  price: number
  image: string
  retailer: string
  /** 'page' when the shop gave us details; 'link' when it's only a guess from the URL. */
  source: 'page' | 'link'
  /** Row in `link_previews` for this lookup; absent if it couldn't be logged. */
  previewId?: string
}
