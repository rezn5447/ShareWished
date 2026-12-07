export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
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
        ComputedFields: never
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
      profiles: {
        Row: {
          announce_join: boolean
          created_at: string
          display_name: string | null
          image_url: string | null
          joined_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          announce_join?: boolean
          created_at?: string
          display_name?: string | null
          image_url?: string | null
          joined_at: string
          user_id?: string
        }
        Update: {
          announce_join?: boolean
          created_at?: string
          display_name?: string | null
          image_url?: string | null
          joined_at?: string
          user_id?: string
        }
        Relationships: []
      }
      purchases: {
        Row: {
          claim_token: string
          gifter_name: string
          id: string
          item_id: string
          purchased_at: string
        }
        ComputedFields: never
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
        ComputedFields: never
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
        ComputedFields: never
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
          show_in_feed: boolean
          title: string
        }
        ComputedFields: never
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
          show_in_feed?: boolean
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
          show_in_feed?: boolean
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
        Args: { p_gifter_name: string; p_item_id: string }
        Returns: string
      }
      delete_my_profile: { Args: Record<PropertyKey, never>; Returns: boolean }
      get_feed: { Args: { p_before?: string }; Returns: Json }
      get_saved_lists: { Args: Record<PropertyKey, never>; Returns: Json }
      get_shared_list: {
        Args: { p_share_id: string; p_show_claims: boolean }
        Returns: Json
      }
      is_list_saved: { Args: { p_share_id: string }; Returns: boolean }
      save_list: { Args: { p_share_id: string }; Returns: boolean }
      touch_profile: {
        Args: {
          p_display_name: string
          p_image_url: string
          p_joined_at: string
        }
        Returns: undefined
      }
      unclaim_item: {
        Args: { p_claim_token: string; p_item_id: string }
        Returns: boolean
      }
      unsave_list: { Args: { p_share_id: string }; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    keyof (DefaultSchema['Tables'] & DefaultSchema['Views']) | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
