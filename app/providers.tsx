'use client'
import React from 'react'
import { WishlistProvider } from '@/contexts/WishlistContext'
import { ProfileSync } from '@/components/ProfileSync'

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <WishlistProvider>
      <ProfileSync />
      {children}
    </WishlistProvider>
  )
}
