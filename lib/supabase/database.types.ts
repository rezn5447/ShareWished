export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '14.15'
  }
  public: {
    Tables: {
      link_previews: {
        Row: {
          created_at: string
          filled_title: string | null
          id: string
          image: string
          image_from: string
          item_id: string | null
          owner_id: string
          price: number
          price_from: string
          resolved_url: string
          retailer: string
          saved_at: string | null
          saved_price: number | null
          saved_title: string | null
          source: string
          title: string
          title_from: string
          url: string
        }
        Insert: {
          created_at?: string
          filled_title?: string | null
          id?: string
          image: string
          image_from: string
          item_id?: string | null
          owner_id?: string
          price?: number
          price_from: string
          resolved_url: string
          retailer: string
          saved_at?: string | null
          saved_price?: number | null
          saved_title?: string | null
          source: string
          title: string
          title_from: string
          url: string
        }
        Update: {
          created_at?: string
          filled_title?: string | null
          id?: string
          image?: string
          image_from?: string
          item_id?: string | null
          owner_id?: string
          price?: number
          price_from?: string
          resolved_url?: string
          retailer?: string
          saved_at?: string | null
          saved_price?: number | null
          saved_title?: string | null
          source?: string
          title?: string
          title_from?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: 'link_previews_item_id_fkey'
            columns: ['item_id']
            isOneToOne: true
            referencedRelation: 'wishlist_items'
            referencedColumns: ['id']
          },
        ]
      }
      purchases: {
        Row: {
          claim_token: string
          gifter_name: string
          id: string
          item_id: string
          purchased_at: string
        }
        Insert: {
          claim_token?: string
          gifter_name: string
          id?: string
          item_id: string
          purchased_at?: string
        }
        Update: {
          claim_token?: string
          gifter_name?: string
          id?: string
          item_id?: string
          purchased_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'purchases_item_id_fkey'
            columns: ['item_id']
            isOneToOne: true
            referencedRelation: 'wishlist_items'
            referencedColumns: ['id']
          },
        ]
      }
      saved_lists: {
        Row: {
          saved_at: string
          user_id: string
          wishlist_id: string
        }
        Insert: {
          saved_at?: string
          user_id?: string
          wishlist_id: string
        }
        Update: {
          saved_at?: string
          user_id?: string
          wishlist_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'saved_lists_wishlist_id_fkey'
            columns: ['wishlist_id']
            isOneToOne: false
            referencedRelation: 'wishlists'
            referencedColumns: ['id']
          },
        ]
      }
      wishlist_items: {
        Row: {
          added_at: string
          edited_at: string | null
          id: string
          image: string
          note: string | null
          price: number
          priority: string
          retailer: string
          title: string
          url: string
          wishlist_id: string
        }
        Insert: {
          added_at?: string
          edited_at?: string | null
          id?: string
          image: string
          note?: string | null
          price?: number
          priority: string
          retailer: string
          title: string
          url: string
          wishlist_id: string
        }
        Update: {
          added_at?: string
          edited_at?: string | null
          id?: string
          image?: string
          note?: string | null
          price?: number
          priority?: string
          retailer?: string
          title?: string
          url?: string
          wishlist_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'wishlist_items_wishlist_id_fkey'
            columns: ['wishlist_id']
            isOneToOne: false
            referencedRelation: 'wishlists'
            referencedColumns: ['id']
          },
        ]
      }
      wishlists: {
        Row: {
          cover: string
          created_at: string
          event_date: string | null
          id: string
          note: string | null
          occasion: string
          owner_id: string
          owner_name: string
          share_id: string
          title: string
        }
        Insert: {
          cover: string
          created_at?: string
          event_date?: string | null
          id?: string
          note?: string | null
          occasion: string
          owner_id: string
          owner_name: string
          share_id: string
          title: string
        }
        Update: {
          cover?: string
          created_at?: string
          event_date?: string | null
          id?: string
          note?: string | null
          occasion?: string
          owner_id?: string
          owner_name?: string
          share_id?: string
          title?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      claim_item: {
        Args: { p_item_id: string; p_gifter_name: string }
        Returns: string
      }
      get_saved_lists: {
        Args: never
        Returns: Json
      }
      get_shared_list: {
        Args: { p_share_id: string } | { p_share_id: string; p_show_claims: boolean }
        Returns: Json
      }
      is_list_saved: {
        Args: { p_share_id: string }
        Returns: boolean
      }
      save_list: {
        Args: { p_share_id: string }
        Returns: boolean
      }
      unclaim_item: {
        Args: { p_item_id: string; p_claim_token: string }
        Returns: boolean
      }
      unsave_list: {
        Args: { p_share_id: string }
        Returns: boolean
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
