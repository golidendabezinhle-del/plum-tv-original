export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      channel_items: {
        Row: {
          channel_id: string
          created_at: string
          duration_seconds: number | null
          id: string
          position: number
          source_type: string | null
          title: string
          video_url: string
        }
        ComputedFields: never
        Insert: {
          channel_id: string
          created_at?: string
          duration_seconds?: number | null
          id?: string
          position?: number
          source_type?: string | null
          title?: string
          video_url: string
        }
        Update: {
          channel_id?: string
          created_at?: string
          duration_seconds?: number | null
          id?: string
          position?: number
          source_type?: string | null
          title?: string
          video_url?: string
        }
        Relationships: [
          {
            foreignKeyName: "channel_items_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "channels"
            referencedColumns: ["id"]
          },
        ]
      }
      channels: {
        Row: {
          created_at: string
          description: string
          id: string
          is_published: boolean
          is_realtime: boolean
          logo_url: string | null
          name: string
          schedule_started_at: string
          slug: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          is_published?: boolean
          is_realtime?: boolean
          logo_url?: string | null
          name: string
          schedule_started_at?: string
          slug: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          is_published?: boolean
          is_realtime?: boolean
          logo_url?: string | null
          name?: string
          schedule_started_at?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      episodes: {
        Row: {
          created_at: string
          description: string
          episode_number: number
          id: string
          name: string
          season: number
          source_type: string | null
          subtitle_url: string | null
          thumbnail_url: string | null
          title_id: string
          video_url: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          episode_number?: number
          id?: string
          name?: string
          season?: number
          source_type?: string | null
          subtitle_url?: string | null
          thumbnail_url?: string | null
          title_id: string
          video_url: string
        }
        Update: {
          created_at?: string
          description?: string
          episode_number?: number
          id?: string
          name?: string
          season?: number
          source_type?: string | null
          subtitle_url?: string | null
          thumbnail_url?: string | null
          title_id?: string
          video_url?: string
        }
        Relationships: [
          {
            foreignKeyName: "episodes_title_id_fkey"
            columns: ["title_id"]
            isOneToOne: false
            referencedRelation: "titles"
            referencedColumns: ["id"]
          },
        ]
      }
      plum_auth_events: {
        Row: {
          event_type: string
          id: number
          occurred_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          event_type: string
          id?: never
          occurred_at?: string
          user_id?: string | null
        }
        Update: {
          event_type?: string
          id?: never
          occurred_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      plum_signin_sessions: {
        Row: {
          session_id: string
          signed_in_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          session_id: string
          signed_in_at?: string
          user_id: string
        }
        Update: {
          session_id?: string
          signed_in_at?: string
          user_id?: string
        }
        Relationships: []
      }
      plum_site_sessions: {
        Row: {
          current_path: string
          first_seen: string
          last_seen: string
          page_views: number
          session_id: string
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          current_path?: string
          first_seen?: string
          last_seen?: string
          page_views?: number
          session_id: string
          visitor_id: string
        }
        Update: {
          current_path?: string
          first_seen?: string
          last_seen?: string
          page_views?: number
          session_id?: string
          visitor_id?: string
        }
        Relationships: []
      }
      support_messages: {
        Row: {
          created_at: string
          id: string
          message: string
          sender_contact: string | null
          sender_name: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message: string
          sender_contact?: string | null
          sender_name: string
          status?: string
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          sender_contact?: string | null
          sender_name?: string
          status?: string
        }
        Relationships: []
      }
      titles: {
        Row: {
          backdrop_url: string | null
          category: string
          created_at: string
          description: string
          genres: string[]
          id: string
          is_african: boolean
          is_featured: boolean
          is_published: boolean
          poster_url: string | null
          release_year: number | null
          source_type: string | null
          subtitle_url: string | null
          title: string
          updated_at: string
          video_url: string | null
          views: number
        }
        ComputedFields: never
        Insert: {
          backdrop_url?: string | null
          category?: string
          created_at?: string
          description?: string
          genres?: string[]
          id?: string
          is_african?: boolean
          is_featured?: boolean
          is_published?: boolean
          poster_url?: string | null
          release_year?: number | null
          source_type?: string | null
          subtitle_url?: string | null
          title: string
          updated_at?: string
          video_url?: string | null
          views?: number
        }
        Update: {
          backdrop_url?: string | null
          category?: string
          created_at?: string
          description?: string
          genres?: string[]
          id?: string
          is_african?: boolean
          is_featured?: boolean
          is_published?: boolean
          poster_url?: string | null
          release_year?: number | null
          source_type?: string | null
          subtitle_url?: string | null
          title?: string
          updated_at?: string
          video_url?: string | null
          views?: number
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      viewer_accounts: {
        Row: {
          created_at: string
          id: string
          phone: string
          secret_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          phone: string
          secret_hash: string
        }
        Update: {
          created_at?: string
          id?: string
          phone?: string
          secret_hash?: string
        }
        Relationships: []
      }
      viewer_sessions: {
        Row: {
          expires_at: string
          token_hash: string
          viewer_id: string
        }
        ComputedFields: never
        Insert: {
          expires_at?: string
          token_hash: string
          viewer_id: string
        }
        Update: {
          expires_at?: string
          token_hash?: string
          viewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "viewer_sessions_viewer_id_fkey"
            columns: ["viewer_id"]
            isOneToOne: false
            referencedRelation: "viewer_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_exists: { Args: Record<PropertyKey, never>; Returns: boolean }
      get_admin_analytics: { Args: Record<PropertyKey, never>; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_role_text: {
        Args: { _role: string; _user_id: string }
        Returns: boolean
      }
      record_signin_session: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      record_signin_session_v2: {
        Args: { _session_id?: string }
        Returns: undefined
      }
      record_playback_presence: {
        Args: { _is_active?: boolean; _media_id: string; _media_type: string; _session_id: string; _visitor_id: string }
        Returns: undefined
      }
      record_site_visit: {
        Args: {
          _count_pageview?: boolean
          _path: string
          _session_id: string
          _visitor_id: string
        }
        Returns: undefined
      }
      record_view: { Args: { _title_id: string }; Returns: undefined }
      viewer_authenticate: {
        Args: { _phone: string; _secret: string; _signup: boolean }
        Returns: Json
      }
      viewer_session: {
        Args: { _logout?: boolean; _token: string }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin"],
    },
  },
} as const