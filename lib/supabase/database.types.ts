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
      businesses: {
        Row: {
          created_at: string
          customer_base: string | null
          customer_regions: string[]
          customer_type: string
          id: string
          ideal_customer: string
          marketing_goals: string[]
          name: string
          owner_id: string
          touchpoints: string[]
          updated_at: string
        }
        Insert: {
          created_at?: string
          customer_base?: string | null
          customer_regions?: string[]
          customer_type: string
          id?: string
          ideal_customer: string
          marketing_goals?: string[]
          name: string
          owner_id?: string
          touchpoints: string[]
          updated_at?: string
        }
        Update: {
          created_at?: string
          customer_base?: string | null
          customer_regions?: string[]
          customer_type?: string
          id?: string
          ideal_customer?: string
          marketing_goals?: string[]
          name?: string
          owner_id?: string
          touchpoints?: string[]
          updated_at?: string
        }
        Relationships: []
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
