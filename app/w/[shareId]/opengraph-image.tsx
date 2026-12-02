import { ImageResponse } from 'next/og'
import { fetchSharedListPreview } from '@/lib/shared-list-preview'
import { getCover } from '@/data/covers'
import { formatEventDate } from '@/utils/format'

export const alt = 'A wishlist on Gimme'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

const INK = '#1B1714'
const ACCENT = '#E0553B'
const CREAM = '#FBF6EF'

export default async function Image({ params }: { params: Promise<{ shareId: string }> }) {
  const { shareId } = await params
  const preview = await fetchSharedListPreview(shareId)
  const cover = getCover(preview?.cover ?? 'just-because')
  const date = preview ? formatEventDate(preview.eventDate ?? undefined) : null

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 72,
          background: cover.tint,
          color: INK,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          {/* Same gift mark as app/icon.svg and components/BrandMark.tsx. */}
          <svg width="44" height="44" viewBox="0 0 32 32">
            <rect width="32" height="32" rx="8" fill={ACCENT} />
            <g
              transform="translate(5 5) scale(0.9167)"
              fill="none"
              stroke={CREAM}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 7v14" />
              <path d="M20 11v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8" />
              <path d="M7.5 7a1 1 0 0 1 0-5A4.8 8 0 0 1 12 7a4.8 8 0 0 1 4.5-5 1 1 0 0 1 0 5" />
              <rect x="3" y="7" width="18" height="4" rx="1" />
            </g>
          </svg>
          <div style={{ fontSize: 26, fontWeight: 600, letterSpacing: 6, opacity: 0.5 }}>GIMME</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ fontSize: 96 }}>{cover.emoji}</div>
          <div style={{ marginTop: 16, fontSize: 72, fontWeight: 700, lineHeight: 1.1 }}>
            {preview ? `${preview.ownerFirstName}'s ${preview.title}` : 'A wishlist'}
          </div>
          {preview && (
            <div style={{ marginTop: 16, fontSize: 32, opacity: 0.65 }}>
              {[preview.occasion, date].filter(Boolean).join(' · ')}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 30, opacity: 0.7 }}>Claim a gift. It stays a surprise.</div>
          {preview && preview.itemCount > 0 && (
            <div
              style={{
                display: 'flex',
                padding: '14px 28px',
                borderRadius: 999,
                background: INK,
                color: CREAM,
                fontSize: 28,
                fontWeight: 600,
              }}
            >
              {preview.itemCount} {preview.itemCount === 1 ? 'gift' : 'gifts'}
            </div>
          )}
        </div>
      </div>
    ),
    size,
  )
}
