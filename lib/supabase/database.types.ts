// Generated from the `densely` Supabase project (public schema). Regenerate after
// schema changes with the Supabase MCP `generate_typescript_types` or
// `npx supabase gen types typescript --project-id farugukoajinwwoxltty`.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      blog_posts: {
        Row: {
          content: Json
          created_at: string
          description: string
          id: string
          illustration_count: number
          illustration_style: string
          images: Json
          images_status: string
          model: string | null
          owner_id: string
          title: string
          topic: string
          updated_at: string
        }
        Insert: {
          content: Json
          created_at?: string
          description: string
          id?: string
          illustration_count?: number
          illustration_style?: string
          images?: Json
          images_status?: string
          model?: string | null
          owner_id?: string
          title: string
          topic: string
          updated_at?: string
        }
        Update: {
          content?: Json
          created_at?: string
          description?: string
          id?: string
          illustration_count?: number
          illustration_style?: string
          images?: Json
          images_status?: string
          model?: string | null
          owner_id?: string
          title?: string
          topic?: string
          updated_at?: string
        }
        Relationships: []
      }
      businesses: {
        Row: {
          brand_kit: Json | null
          brand_kit_at: string | null
          created_at: string
          customer_base: string | null
          customer_regions: string[]
          customer_type: string
          id: string
          ideal_customer: string
          logo_mode: string
          logo_path: string | null
          logo_url: string | null
          marketing_goals: string[]
          name: string
          owner_id: string
          touchpoints: string[]
          updated_at: string
        }
        Insert: {
          brand_kit?: Json | null
          brand_kit_at?: string | null
          created_at?: string
          customer_base?: string | null
          customer_regions?: string[]
          customer_type: string
          id?: string
          ideal_customer: string
          logo_mode?: string
          logo_path?: string | null
          logo_url?: string | null
          marketing_goals?: string[]
          name: string
          owner_id?: string
          touchpoints: string[]
          updated_at?: string
        }
        Update: {
          brand_kit?: Json | null
          brand_kit_at?: string | null
          created_at?: string
          customer_base?: string | null
          customer_regions?: string[]
          customer_type?: string
          id?: string
          ideal_customer?: string
          logo_mode?: string
          logo_path?: string | null
          logo_url?: string | null
          marketing_goals?: string[]
          name?: string
          owner_id?: string
          touchpoints?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      channel_connections: {
        Row: {
          account_type: string | null
          avatar_url: string | null
          connected_at: string
          external_id: string
          followers_count: number | null
          follows_count: number | null
          id: string
          media_count: number | null
          name: string | null
          owner_id: string
          platform: string
          synced_at: string
          username: string
        }
        Insert: {
          account_type?: string | null
          avatar_url?: string | null
          connected_at?: string
          external_id: string
          followers_count?: number | null
          follows_count?: number | null
          id?: string
          media_count?: number | null
          name?: string | null
          owner_id?: string
          platform: string
          synced_at?: string
          username: string
        }
        Update: {
          account_type?: string | null
          avatar_url?: string | null
          connected_at?: string
          external_id?: string
          followers_count?: number | null
          follows_count?: number | null
          id?: string
          media_count?: number | null
          name?: string | null
          owner_id?: string
          platform?: string
          synced_at?: string
          username?: string
        }
        Relationships: []
      }
      channel_tokens: {
        Row: {
          access_token: string
          connection_id: string
          expires_at: string | null
          refreshed_at: string
        }
        Insert: {
          access_token: string
          connection_id: string
          expires_at?: string | null
          refreshed_at?: string
        }
        Update: {
          access_token?: string
          connection_id?: string
          expires_at?: string | null
          refreshed_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "channel_tokens_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: true
            referencedRelation: "channel_connections"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      are_http_urls: { Args: { urls: string[] }; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type PublicSchema = Database["public"]

export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"]
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"]
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"]
