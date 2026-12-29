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
    PostgrestVersion: "17.2"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      channels: {
        Row: {
          created_at: string
          display_name: string
          id: string
          location_id: string
          phone: string
          platform: Database["public"]["Enums"]["channel_platform"]
          status: Database["public"]["Enums"]["channel_status"]
          updated_at: string
          zernio_account_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name: string
          id?: string
          location_id: string
          phone: string
          platform?: Database["public"]["Enums"]["channel_platform"]
          status?: Database["public"]["Enums"]["channel_status"]
          updated_at?: string
          zernio_account_id?: string | null
        }
        Update: {
          created_at?: string
          display_name?: string
          id?: string
          location_id?: string
          phone?: string
          platform?: Database["public"]["Enums"]["channel_platform"]
          status?: Database["public"]["Enums"]["channel_status"]
          updated_at?: string
          zernio_account_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "channels_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_notes: {
        Row: {
          author_id: string | null
          body: string
          contact_id: string
          created_at: string
          id: string
          location_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          contact_id: string
          created_at?: string
          id?: string
          location_id: string
        }
        Update: {
          author_id?: string | null
          body?: string
          contact_id?: string
          created_at?: string
          id?: string
          location_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_notes_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_notes_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      contacts: {
        Row: {
          created_at: string
          default_address: string | null
          default_zone_id: string | null
          first_seen_at: string
          full_name: string
          id: string
          last_message_at: string | null
          location_id: string
          orders_count: number
          phone: string
          tags: string[]
          total_spent: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          default_address?: string | null
          default_zone_id?: string | null
          first_seen_at?: string
          full_name?: string
          id?: string
          last_message_at?: string | null
          location_id: string
          orders_count?: number
          phone: string
          tags?: string[]
          total_spent?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          default_address?: string | null
          default_zone_id?: string | null
          first_seen_at?: string
          full_name?: string
          id?: string
          last_message_at?: string | null
          location_id?: string
          orders_count?: number
          phone?: string
          tags?: string[]
          total_spent?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contacts_default_zone_id_fkey"
            columns: ["default_zone_id"]
            isOneToOne: false
            referencedRelation: "delivery_zones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contacts_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          assigned_to: string | null
          channel_id: string
          contact_id: string
          created_at: string
          first_inbound_at: string | null
          first_response_at: string | null
          id: string
          last_message_at: string
          last_message_preview: string
          location_id: string
          parsed_order: Json | null
          sale_marked_at: string | null
          sale_marked_by: string | null
          sale_order_created: boolean
          sale_order_id: string | null
          sale_prev_stage_id: string | null
          sale_status: Database["public"]["Enums"]["conversation_sale_status"]
          status: Database["public"]["Enums"]["conversation_status"]
          unread_count: number
          updated_at: string
          zernio_conversation_id: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          channel_id: string
          contact_id: string
          created_at?: string
          first_inbound_at?: string | null
          first_response_at?: string | null
          id?: string
          last_message_at?: string
          last_message_preview?: string
          location_id: string
          parsed_order?: Json | null
          sale_marked_at?: string | null
          sale_marked_by?: string | null
          sale_order_created?: boolean
          sale_order_id?: string | null
          sale_prev_stage_id?: string | null
          sale_status?: Database["public"]["Enums"]["conversation_sale_status"]
          status?: Database["public"]["Enums"]["conversation_status"]
          unread_count?: number
          updated_at?: string
          zernio_conversation_id?: string | null
        }
        Update: {
          assigned_to?: string | null
          channel_id?: string
          contact_id?: string
          created_at?: string
          first_inbound_at?: string | null
          first_response_at?: string | null
          id?: string
          last_message_at?: string
          last_message_preview?: string
          location_id?: string
          parsed_order?: Json | null
          sale_marked_at?: string | null
          sale_marked_by?: string | null
          sale_order_created?: boolean
          sale_order_id?: string | null
          sale_prev_stage_id?: string | null
          sale_status?: Database["public"]["Enums"]["conversation_sale_status"]
          status?: Database["public"]["Enums"]["conversation_status"]
          unread_count?: number
          updated_at?: string
          zernio_conversation_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversations_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_sale_marked_by_fkey"
            columns: ["sale_marked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_sale_order_id_fkey"
            columns: ["sale_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_sale_prev_stage_id_fkey"
            columns: ["sale_prev_stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      delivery_zones: {
        Row: {
          created_at: string
          fee: number
          id: string
          is_active: boolean
          location_id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fee?: number
          id?: string
          is_active?: boolean
          location_id: string
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          fee?: number
          id?: string
          is_active?: boolean
          location_id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "delivery_zones_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          address: string | null
          created_at: string
          id: string
          name: string
          opening_hours: NonNullable<Json>
          phone: string | null
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          id?: string
          name: string
          opening_hours?: NonNullable<Json>
          phone?: string | null
          slug: string
          updated_at?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          id?: string
          name?: string
          opening_hours?: NonNullable<Json>
          phone?: string | null
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          direction: Database["public"]["Enums"]["message_direction"]
          id: string
          location_id: string
          media: NonNullable<Json>
          sender_profile_id: string | null
          sender_type: Database["public"]["Enums"]["message_sender_type"]
          status: string
          zernio_message_id: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string
          conversation_id: string
          created_at?: string
          direction: Database["public"]["Enums"]["message_direction"]
          id?: string
          location_id: string
          media?: NonNullable<Json>
          sender_profile_id?: string | null
          sender_type: Database["public"]["Enums"]["message_sender_type"]
          status?: string
          zernio_message_id?: string | null
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          direction?: Database["public"]["Enums"]["message_direction"]
          id?: string
          location_id?: string
          media?: NonNullable<Json>
          sender_profile_id?: string | null
          sender_type?: Database["public"]["Enums"]["message_sender_type"]
          status?: string
          zernio_message_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_profile_id_fkey"
            columns: ["sender_profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          created_at: string
          id: string
          location_id: string
          notes: string | null
          order_id: string
          product_id: string | null
          product_name: string
          quantity: number
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          location_id: string
          notes?: string | null
          order_id: string
          product_id?: string | null
          product_name: string
          quantity: number
          unit_price: number
        }
        Update: {
          created_at?: string
          id?: string
          location_id?: string
          notes?: string | null
          order_id?: string
          product_id?: string | null
          product_name?: string
          quantity?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      order_stage_history: {
        Row: {
          changed_at: string
          changed_by: string | null
          from_stage_id: string | null
          id: string
          location_id: string
          order_id: string
          to_stage_id: string
        }
        ComputedFields: never
        Insert: {
          changed_at?: string
          changed_by?: string | null
          from_stage_id?: string | null
          id?: string
          location_id: string
          order_id: string
          to_stage_id: string
        }
        Update: {
          changed_at?: string
          changed_by?: string | null
          from_stage_id?: string | null
          id?: string
          location_id?: string
          order_id?: string
          to_stage_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_stage_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_stage_history_from_stage_id_fkey"
            columns: ["from_stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_stage_history_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_stage_history_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_stage_history_to_stage_id_fkey"
            columns: ["to_stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          address: string | null
          assigned_to: string | null
          attribution_id: string | null
          closed_at: string | null
          code: string
          contact_id: string
          conversation_id: string | null
          created_at: string
          delivery_fee: number
          delivery_zone_id: string | null
          fulfillment: Database["public"]["Enums"]["fulfillment_type"]
          id: string
          location_id: string
          meta_event_id: string | null
          meta_purchase_eligible_at: string | null
          meta_purchase_error: string | null
          meta_purchase_response: Json | null
          meta_purchase_sent_at: string | null
          meta_purchase_status: Database["public"]["Enums"]["meta_purchase_status"]
          notes: string | null
          payment_method: Database["public"]["Enums"]["payment_method_type"]
          payment_status: Database["public"]["Enums"]["payment_status_type"]
          stage_id: string
          subtotal: number
          total: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          assigned_to?: string | null
          attribution_id?: string | null
          closed_at?: string | null
          code?: string
          contact_id: string
          conversation_id?: string | null
          created_at?: string
          delivery_fee?: number
          delivery_zone_id?: string | null
          fulfillment?: Database["public"]["Enums"]["fulfillment_type"]
          id?: string
          location_id: string
          meta_event_id?: string | null
          meta_purchase_eligible_at?: string | null
          meta_purchase_error?: string | null
          meta_purchase_response?: Json | null
          meta_purchase_sent_at?: string | null
          meta_purchase_status?: Database["public"]["Enums"]["meta_purchase_status"]
          notes?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method_type"]
          payment_status?: Database["public"]["Enums"]["payment_status_type"]
          stage_id: string
          subtotal?: number
          total?: number
          updated_at?: string
        }
        Update: {
          address?: string | null
          assigned_to?: string | null
          attribution_id?: string | null
          closed_at?: string | null
          code?: string
          contact_id?: string
          conversation_id?: string | null
          created_at?: string
          delivery_fee?: number
          delivery_zone_id?: string | null
          fulfillment?: Database["public"]["Enums"]["fulfillment_type"]
          id?: string
          location_id?: string
          meta_event_id?: string | null
          meta_purchase_eligible_at?: string | null
          meta_purchase_error?: string | null
          meta_purchase_response?: Json | null
          meta_purchase_sent_at?: string | null
          meta_purchase_status?: Database["public"]["Enums"]["meta_purchase_status"]
          notes?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method_type"]
          payment_status?: Database["public"]["Enums"]["payment_status_type"]
          stage_id?: string
          subtotal?: number
          total?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_attribution_id_fkey"
            columns: ["attribution_id"]
            isOneToOne: false
            referencedRelation: "web_order_attributions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_delivery_zone_id_fkey"
            columns: ["delivery_zone_id"]
            isOneToOne: false
            referencedRelation: "delivery_zones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_stage_id_fkey"
            columns: ["stage_id"]
            isOneToOne: false
            referencedRelation: "pipeline_stages"
            referencedColumns: ["id"]
          },
        ]
      }
      pipeline_stages: {
        Row: {
          color: string
          id: string
          kind: Database["public"]["Enums"]["pipeline_stage_kind"]
          name: string
          position: number
          slug: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          id?: string
          kind?: Database["public"]["Enums"]["pipeline_stage_kind"]
          name: string
          position: number
          slug: string
        }
        Update: {
          color?: string
          id?: string
          kind?: Database["public"]["Enums"]["pipeline_stage_kind"]
          name?: string
          position?: number
          slug?: string
        }
        Relationships: []
      }
      product_categories: {
        Row: {
          created_at: string
          emoji: string
          id: string
          name: string
          position: number
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emoji?: string
          id?: string
          name: string
          position?: number
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          emoji?: string
          id?: string
          name?: string
          position?: number
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      products: {
        Row: {
          category_id: string
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          is_available: boolean
          name: string
          position: number
          price: number
          size: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_available?: boolean
          name: string
          position?: number
          price: number
          size?: string | null
          updated_at?: string
        }
        Update: {
          category_id?: string
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          is_available?: boolean
          name?: string
          position?: number
          price?: number
          size?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "product_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string
          id: string
          is_active: boolean
          location_id: string | null
          role: Database["public"]["Enums"]["user_role"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string
          id: string
          is_active?: boolean
          location_id?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          is_active?: boolean
          location_id?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          profile_id: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          profile_id: string
          user_agent?: string | null
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          profile_id?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      quick_replies: {
        Row: {
          body: string
          created_at: string
          id: string
          is_active: boolean
          position: number
          shortcut: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          is_active?: boolean
          position?: number
          shortcut: string
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          is_active?: boolean
          position?: number
          shortcut?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      web_order_attributions: {
        Row: {
          address: string | null
          barrio: string | null
          client_ip_address: string | null
          client_name: string | null
          client_user_agent: string | null
          contact_id: string | null
          created_at: string
          delivery_fee: number
          event_source_url: string | null
          fbc: string | null
          fbp: string | null
          id: string
          items: NonNullable<Json>
          location_id: string
          matched_order_id: string | null
          order_ref: string
          payment_method: string | null
          phone: string
          subtotal: number
          total: number
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          barrio?: string | null
          client_ip_address?: string | null
          client_name?: string | null
          client_user_agent?: string | null
          contact_id?: string | null
          created_at?: string
          delivery_fee?: number
          event_source_url?: string | null
          fbc?: string | null
          fbp?: string | null
          id?: string
          items?: NonNullable<Json>
          location_id: string
          matched_order_id?: string | null
          order_ref: string
          payment_method?: string | null
          phone: string
          subtotal?: number
          total?: number
        }
        Update: {
          address?: string | null
          barrio?: string | null
          client_ip_address?: string | null
          client_name?: string | null
          client_user_agent?: string | null
          contact_id?: string | null
          created_at?: string
          delivery_fee?: number
          event_source_url?: string | null
          fbc?: string | null
          fbp?: string | null
          id?: string
          items?: NonNullable<Json>
          location_id?: string
          matched_order_id?: string | null
          order_ref?: string
          payment_method?: string | null
          phone?: string
          subtotal?: number
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "web_order_attributions_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "web_order_attributions_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "web_order_attributions_matched_order_id_fkey"
            columns: ["matched_order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      webhook_events: {
        Row: {
          created_at: string
          error: string | null
          event_type: string
          id: string
          payload: NonNullable<Json>
          processed_at: string | null
          zernio_event_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          event_type: string
          id?: string
          payload: NonNullable<Json>
          processed_at?: string | null
          zernio_event_id: string
        }
        Update: {
          created_at?: string
          error?: string | null
          event_type?: string
          id?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          zernio_event_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_access_location: {
        Args: { target_location: string }
        Returns: boolean
      }
      current_user_location_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      current_user_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["user_role"]
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      recalc_contact_order_stats: {
        Args: { target_contact: string }
        Returns: undefined
      }
    }
    Enums: {
      channel_platform: "whatsapp"
      channel_status: "pending" | "connected" | "disconnected"
      conversation_sale_status: "pending" | "sold" | "not_sold"
      conversation_status: "open" | "pending" | "closed"
      fulfillment_type: "delivery" | "pickup"
      message_direction: "in" | "out"
      message_sender_type: "contact" | "staff" | "system"
      meta_purchase_status: "none" | "pending" | "sending" | "sent" | "failed"
      payment_method_type:
        | "nequi"
        | "daviplata"
        | "bancolombia"
        | "cash"
        | "payment_link"
      payment_status_type: "pending" | "paid"
      pipeline_stage_kind: "open" | "won" | "lost"
      user_role: "admin" | "location_staff"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      channel_platform: ["whatsapp"],
      channel_status: ["pending", "connected", "disconnected"],
      conversation_sale_status: ["pending", "sold", "not_sold"],
      conversation_status: ["open", "pending", "closed"],
      fulfillment_type: ["delivery", "pickup"],
      message_direction: ["in", "out"],
      message_sender_type: ["contact", "staff", "system"],
      meta_purchase_status: ["none", "pending", "sending", "sent", "failed"],
      payment_method_type: [
        "nequi",
        "daviplata",
        "bancolombia",
        "cash",
        "payment_link",
      ],
      payment_status_type: ["pending", "paid"],
      pipeline_stage_kind: ["open", "won", "lost"],
      user_role: ["admin", "location_staff"],
    },
  },
} as const
