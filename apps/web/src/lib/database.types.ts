export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      alcohol_attributes: {
        Row: {
          abv_percent: number;
          abv_source_document_id: string | null;
          beverage_type: Database['public']['Enums']['beverage_type'];
          created_at: string;
          product_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          abv_percent: number;
          abv_source_document_id?: string | null;
          beverage_type: Database['public']['Enums']['beverage_type'];
          created_at?: string;
          product_id: string;
          updated_at?: string;
        };
        Update: {
          abv_percent?: number;
          abv_source_document_id?: string | null;
          beverage_type?: Database['public']['Enums']['beverage_type'];
          created_at?: string;
          product_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'alcohol_attributes_abv_source_document_id_fkey';
            columns: ['abv_source_document_id'];
            isOneToOne: false;
            referencedRelation: 'source_documents';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'alcohol_attributes_product_id_fkey';
            columns: ['product_id'];
            isOneToOne: true;
            referencedRelation: 'products';
            referencedColumns: ['id'];
          },
        ];
      };
      alcohol_container_attributes: {
        Row: {
          container_type: Database['public']['Enums']['container_type'];
          container_volume_ml: number;
          created_at: string;
          labelled_standard_drinks: number | null;
          variant_id: string;
        };
        ComputedFields: never;
        Insert: {
          container_type: Database['public']['Enums']['container_type'];
          container_volume_ml: number;
          created_at?: string;
          labelled_standard_drinks?: number | null;
          variant_id: string;
        };
        Update: {
          container_type?: Database['public']['Enums']['container_type'];
          container_volume_ml?: number;
          created_at?: string;
          labelled_standard_drinks?: number | null;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'alcohol_container_attributes_variant_id_fkey';
            columns: ['variant_id'];
            isOneToOne: true;
            referencedRelation: 'product_variants';
            referencedColumns: ['id'];
          },
        ];
      };
      brands: {
        Row: {
          created_at: string;
          id: string;
          is_sample: boolean;
          name: string;
          slug: string;
          updated_at: string;
          website_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_sample?: boolean;
          name: string;
          slug: string;
          updated_at?: string;
          website_url?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_sample?: boolean;
          name?: string;
          slug?: string;
          updated_at?: string;
          website_url?: string | null;
        };
        Relationships: [];
      };
      components: {
        Row: {
          component_class: Database['public']['Enums']['component_class'];
          id: string;
          name: string;
          slug: string;
          vendor_id: string;
        };
        ComputedFields: never;
        Insert: {
          component_class: Database['public']['Enums']['component_class'];
          id?: string;
          name: string;
          slug: string;
          vendor_id: string;
        };
        Update: {
          component_class?: Database['public']['Enums']['component_class'];
          id?: string;
          name?: string;
          slug?: string;
          vendor_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'components_vendor_id_fkey';
            columns: ['vendor_id'];
            isOneToOne: false;
            referencedRelation: 'vendors';
            referencedColumns: ['id'];
          },
        ];
      };
      custom_foods: {
        Row: {
          brand_text: string | null;
          carbohydrate_g: number | null;
          created_at: string;
          energy_kcal: number | null;
          energy_kj: number | null;
          fat_saturated_g: number | null;
          fat_total_g: number | null;
          fibre_g: number | null;
          id: string;
          name: string;
          notes: string | null;
          protein_g: number | null;
          serving_description: string | null;
          serving_quantity: number;
          serving_unit: Database['public']['Enums']['serving_unit'];
          sodium_mg: number | null;
          sugars_g: number | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          brand_text?: string | null;
          carbohydrate_g?: number | null;
          created_at?: string;
          energy_kcal?: number | null;
          energy_kj?: number | null;
          fat_saturated_g?: number | null;
          fat_total_g?: number | null;
          fibre_g?: number | null;
          id?: string;
          name: string;
          notes?: string | null;
          protein_g?: number | null;
          serving_description?: string | null;
          serving_quantity: number;
          serving_unit: Database['public']['Enums']['serving_unit'];
          sodium_mg?: number | null;
          sugars_g?: number | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          brand_text?: string | null;
          carbohydrate_g?: number | null;
          created_at?: string;
          energy_kcal?: number | null;
          energy_kj?: number | null;
          fat_saturated_g?: number | null;
          fat_total_g?: number | null;
          fibre_g?: number | null;
          id?: string;
          name?: string;
          notes?: string | null;
          protein_g?: number | null;
          serving_description?: string | null;
          serving_quantity?: number;
          serving_unit?: Database['public']['Enums']['serving_unit'];
          sodium_mg?: number | null;
          sugars_g?: number | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      daily_targets: {
        Row: {
          budget_cents: number | null;
          carbohydrate_g: number | null;
          created_at: string;
          effective_from: string;
          energy_kj: number | null;
          fat_total_g: number | null;
          fibre_g: number | null;
          id: string;
          protein_g: number | null;
          sodium_mg: number | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          budget_cents?: number | null;
          carbohydrate_g?: number | null;
          created_at?: string;
          effective_from: string;
          energy_kj?: number | null;
          fat_total_g?: number | null;
          fibre_g?: number | null;
          id?: string;
          protein_g?: number | null;
          sodium_mg?: number | null;
          user_id: string;
        };
        Update: {
          budget_cents?: number | null;
          carbohydrate_g?: number | null;
          created_at?: string;
          effective_from?: string;
          energy_kj?: number | null;
          fat_total_g?: number | null;
          fibre_g?: number | null;
          id?: string;
          protein_g?: number | null;
          sodium_mg?: number | null;
          user_id?: string;
        };
        Relationships: [];
      };
      data_quality_issues: {
        Row: {
          created_at: string;
          details: Json | null;
          entity_id: string | null;
          entity_table: string | null;
          id: string;
          issue_code: string;
          message: string;
          resolution_note: string | null;
          resolved_at: string | null;
          resolved_by: string | null;
          run_id: string | null;
          severity: Database['public']['Enums']['issue_severity'];
          staging_record_id: string | null;
          status: Database['public']['Enums']['review_status'];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          details?: Json | null;
          entity_id?: string | null;
          entity_table?: string | null;
          id?: string;
          issue_code: string;
          message: string;
          resolution_note?: string | null;
          resolved_at?: string | null;
          resolved_by?: string | null;
          run_id?: string | null;
          severity: Database['public']['Enums']['issue_severity'];
          staging_record_id?: string | null;
          status?: Database['public']['Enums']['review_status'];
        };
        Update: {
          created_at?: string;
          details?: Json | null;
          entity_id?: string | null;
          entity_table?: string | null;
          id?: string;
          issue_code?: string;
          message?: string;
          resolution_note?: string | null;
          resolved_at?: string | null;
          resolved_by?: string | null;
          run_id?: string | null;
          severity?: Database['public']['Enums']['issue_severity'];
          staging_record_id?: string | null;
          status?: Database['public']['Enums']['review_status'];
        };
        Relationships: [
          {
            foreignKeyName: 'data_quality_issues_run_id_fkey';
            columns: ['run_id'];
            isOneToOne: false;
            referencedRelation: 'ingestion_runs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'data_quality_issues_staging_record_id_fkey';
            columns: ['staging_record_id'];
            isOneToOne: false;
            referencedRelation: 'staging_records';
            referencedColumns: ['id'];
          },
        ];
      };
      diary_entries: {
        Row: {
          carbohydrate_g: number | null;
          created_at: string;
          custom_food_id: string | null;
          energy_kcal: number | null;
          energy_kj: number | null;
          entry_date: string;
          fat_saturated_g: number | null;
          fat_total_g: number | null;
          fibre_g: number | null;
          generic_food_id: string | null;
          id: string;
          item_name: string;
          logged_at: string;
          meal_slot: Database['public']['Enums']['meal_slot'];
          menu_item_variant_id: string | null;
          price_cents: number | null;
          product_variant_id: string | null;
          protein_g: number | null;
          quantity: number;
          quantity_description: string | null;
          selections: NonNullable<Json>;
          snapshot_is_complete: boolean;
          snapshot_verification: Database['public']['Enums']['verification_status'];
          sodium_mg: number | null;
          standard_drinks: number | null;
          sugars_g: number | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          carbohydrate_g?: number | null;
          created_at?: string;
          custom_food_id?: string | null;
          energy_kcal?: number | null;
          energy_kj?: number | null;
          entry_date: string;
          fat_saturated_g?: number | null;
          fat_total_g?: number | null;
          fibre_g?: number | null;
          generic_food_id?: string | null;
          id?: string;
          item_name: string;
          logged_at?: string;
          meal_slot: Database['public']['Enums']['meal_slot'];
          menu_item_variant_id?: string | null;
          price_cents?: number | null;
          product_variant_id?: string | null;
          protein_g?: number | null;
          quantity: number;
          quantity_description?: string | null;
          selections?: NonNullable<Json>;
          snapshot_is_complete: boolean;
          snapshot_verification: Database['public']['Enums']['verification_status'];
          sodium_mg?: number | null;
          standard_drinks?: number | null;
          sugars_g?: number | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          carbohydrate_g?: number | null;
          created_at?: string;
          custom_food_id?: string | null;
          energy_kcal?: number | null;
          energy_kj?: number | null;
          entry_date?: string;
          fat_saturated_g?: number | null;
          fat_total_g?: number | null;
          fibre_g?: number | null;
          generic_food_id?: string | null;
          id?: string;
          item_name?: string;
          logged_at?: string;
          meal_slot?: Database['public']['Enums']['meal_slot'];
          menu_item_variant_id?: string | null;
          price_cents?: number | null;
          product_variant_id?: string | null;
          protein_g?: number | null;
          quantity?: number;
          quantity_description?: string | null;
          selections?: NonNullable<Json>;
          snapshot_is_complete?: boolean;
          snapshot_verification?: Database['public']['Enums']['verification_status'];
          sodium_mg?: number | null;
          standard_drinks?: number | null;
          sugars_g?: number | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'diary_entries_custom_food_id_user_id_fkey';
            columns: ['custom_food_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'custom_foods';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'diary_entries_generic_food_id_fkey';
            columns: ['generic_food_id'];
            isOneToOne: false;
            referencedRelation: 'generic_foods';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'diary_entries_menu_item_variant_id_fkey';
            columns: ['menu_item_variant_id'];
            isOneToOne: false;
            referencedRelation: 'menu_item_variants';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'diary_entries_product_variant_id_fkey';
            columns: ['product_variant_id'];
            isOneToOne: false;
            referencedRelation: 'product_variants';
            referencedColumns: ['id'];
          },
        ];
      };
      favourites: {
        Row: {
          created_at: string;
          custom_food_id: string | null;
          generic_food_id: string | null;
          id: string;
          label: string | null;
          menu_item_variant_id: string | null;
          product_variant_id: string | null;
          selections: NonNullable<Json>;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          custom_food_id?: string | null;
          generic_food_id?: string | null;
          id?: string;
          label?: string | null;
          menu_item_variant_id?: string | null;
          product_variant_id?: string | null;
          selections?: NonNullable<Json>;
          user_id: string;
        };
        Update: {
          created_at?: string;
          custom_food_id?: string | null;
          generic_food_id?: string | null;
          id?: string;
          label?: string | null;
          menu_item_variant_id?: string | null;
          product_variant_id?: string | null;
          selections?: NonNullable<Json>;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'favourites_custom_food_id_user_id_fkey';
            columns: ['custom_food_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'custom_foods';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'favourites_generic_food_id_fkey';
            columns: ['generic_food_id'];
            isOneToOne: false;
            referencedRelation: 'generic_foods';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'favourites_menu_item_variant_id_fkey';
            columns: ['menu_item_variant_id'];
            isOneToOne: false;
            referencedRelation: 'menu_item_variants';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'favourites_product_variant_id_fkey';
            columns: ['product_variant_id'];
            isOneToOne: false;
            referencedRelation: 'product_variants';
            referencedColumns: ['id'];
          },
        ];
      };
      generic_foods: {
        Row: {
          created_at: string;
          description: string | null;
          external_code: string;
          id: string;
          name: string;
          source_document_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string | null;
          external_code: string;
          id?: string;
          name: string;
          source_document_id: string;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          external_code?: string;
          id?: string;
          name?: string;
          source_document_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'generic_foods_source_document_id_fkey';
            columns: ['source_document_id'];
            isOneToOne: false;
            referencedRelation: 'source_documents';
            referencedColumns: ['id'];
          },
        ];
      };
      ingestion_run_events: {
        Row: {
          created_at: string;
          details: Json | null;
          id: number;
          message: string;
          run_id: string;
          severity: Database['public']['Enums']['issue_severity'];
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          details?: Json | null;
          id?: never;
          message: string;
          run_id: string;
          severity: Database['public']['Enums']['issue_severity'];
        };
        Update: {
          created_at?: string;
          details?: Json | null;
          id?: never;
          message?: string;
          run_id?: string;
          severity?: Database['public']['Enums']['issue_severity'];
        };
        Relationships: [
          {
            foreignKeyName: 'ingestion_run_events_run_id_fkey';
            columns: ['run_id'];
            isOneToOne: false;
            referencedRelation: 'ingestion_runs';
            referencedColumns: ['id'];
          },
        ];
      };
      ingestion_runs: {
        Row: {
          code_version: string | null;
          error_summary: string | null;
          finished_at: string | null;
          id: string;
          records_changed: number;
          records_checked: number;
          records_new: number;
          records_rejected: number;
          records_unchanged: number;
          requests_made: number;
          source_document_id: string | null;
          source_id: string;
          started_at: string;
          status: Database['public']['Enums']['run_status'];
          trigger: Database['public']['Enums']['run_trigger'];
          triggered_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          code_version?: string | null;
          error_summary?: string | null;
          finished_at?: string | null;
          id?: string;
          records_changed?: number;
          records_checked?: number;
          records_new?: number;
          records_rejected?: number;
          records_unchanged?: number;
          requests_made?: number;
          source_document_id?: string | null;
          source_id: string;
          started_at?: string;
          status?: Database['public']['Enums']['run_status'];
          trigger: Database['public']['Enums']['run_trigger'];
          triggered_by?: string | null;
        };
        Update: {
          code_version?: string | null;
          error_summary?: string | null;
          finished_at?: string | null;
          id?: string;
          records_changed?: number;
          records_checked?: number;
          records_new?: number;
          records_rejected?: number;
          records_unchanged?: number;
          requests_made?: number;
          source_document_id?: string | null;
          source_id?: string;
          started_at?: string;
          status?: Database['public']['Enums']['run_status'];
          trigger?: Database['public']['Enums']['run_trigger'];
          triggered_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'ingestion_runs_source_document_id_fkey';
            columns: ['source_document_id'];
            isOneToOne: false;
            referencedRelation: 'source_documents';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'ingestion_runs_source_id_fkey';
            columns: ['source_id'];
            isOneToOne: false;
            referencedRelation: 'sources';
            referencedColumns: ['id'];
          },
        ];
      };
      menu_categories: {
        Row: {
          id: string;
          name: string;
          slug: string;
          sort_order: number;
          vendor_id: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          name: string;
          slug: string;
          sort_order?: number;
          vendor_id: string;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: string;
          sort_order?: number;
          vendor_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'menu_categories_vendor_id_fkey';
            columns: ['vendor_id'];
            isOneToOne: false;
            referencedRelation: 'vendors';
            referencedColumns: ['id'];
          },
        ];
      };
      menu_configuration_options: {
        Row: {
          configuration_id: string;
          option_id: string;
          quantity: number;
        };
        ComputedFields: never;
        Insert: {
          configuration_id: string;
          option_id: string;
          quantity?: number;
        };
        Update: {
          configuration_id?: string;
          option_id?: string;
          quantity?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'menu_configuration_options_configuration_id_fkey';
            columns: ['configuration_id'];
            isOneToOne: false;
            referencedRelation: 'menu_configurations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'menu_configuration_options_option_id_fkey';
            columns: ['option_id'];
            isOneToOne: false;
            referencedRelation: 'modifier_options';
            referencedColumns: ['id'];
          },
        ];
      };
      menu_configurations: {
        Row: {
          created_at: string;
          id: string;
          is_standard: boolean;
          label: string;
          variant_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_standard?: boolean;
          label: string;
          variant_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_standard?: boolean;
          label?: string;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'menu_configurations_variant_id_fkey';
            columns: ['variant_id'];
            isOneToOne: false;
            referencedRelation: 'menu_item_variants';
            referencedColumns: ['id'];
          },
        ];
      };
      menu_item_variants: {
        Row: {
          created_at: string;
          data_version: number;
          id: string;
          is_default: boolean;
          menu_item_id: string;
          size_label: string;
          slug: string;
          status: Database['public']['Enums']['catalog_status'];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          data_version?: number;
          id?: string;
          is_default?: boolean;
          menu_item_id: string;
          size_label: string;
          slug: string;
          status?: Database['public']['Enums']['catalog_status'];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          data_version?: number;
          id?: string;
          is_default?: boolean;
          menu_item_id?: string;
          size_label?: string;
          slug?: string;
          status?: Database['public']['Enums']['catalog_status'];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'menu_item_variants_menu_item_id_fkey';
            columns: ['menu_item_id'];
            isOneToOne: false;
            referencedRelation: 'menu_items';
            referencedColumns: ['id'];
          },
        ];
      };
      menu_items: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          is_sample: boolean;
          menu_category_id: string | null;
          name: string;
          slug: string;
          status: Database['public']['Enums']['catalog_status'];
          updated_at: string;
          vendor_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: string;
          is_sample?: boolean;
          menu_category_id?: string | null;
          name: string;
          slug: string;
          status?: Database['public']['Enums']['catalog_status'];
          updated_at?: string;
          vendor_id: string;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          id?: string;
          is_sample?: boolean;
          menu_category_id?: string | null;
          name?: string;
          slug?: string;
          status?: Database['public']['Enums']['catalog_status'];
          updated_at?: string;
          vendor_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'menu_items_menu_category_id_fkey';
            columns: ['menu_category_id'];
            isOneToOne: false;
            referencedRelation: 'menu_categories';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'menu_items_vendor_id_fkey';
            columns: ['vendor_id'];
            isOneToOne: false;
            referencedRelation: 'vendors';
            referencedColumns: ['id'];
          },
        ];
      };
      modifier_groups: {
        Row: {
          id: string;
          max_select: number | null;
          min_select: number;
          name: string;
          slug: string;
          sort_order: number;
          variant_id: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          max_select?: number | null;
          min_select?: number;
          name: string;
          slug: string;
          sort_order?: number;
          variant_id: string;
        };
        Update: {
          id?: string;
          max_select?: number | null;
          min_select?: number;
          name?: string;
          slug?: string;
          sort_order?: number;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'modifier_groups_variant_id_fkey';
            columns: ['variant_id'];
            isOneToOne: false;
            referencedRelation: 'menu_item_variants';
            referencedColumns: ['id'];
          },
        ];
      };
      modifier_option_rules: {
        Row: {
          option_id: string;
          other_option_id: string;
          rule_type: Database['public']['Enums']['option_rule_type'];
        };
        ComputedFields: never;
        Insert: {
          option_id: string;
          other_option_id: string;
          rule_type: Database['public']['Enums']['option_rule_type'];
        };
        Update: {
          option_id?: string;
          other_option_id?: string;
          rule_type?: Database['public']['Enums']['option_rule_type'];
        };
        Relationships: [
          {
            foreignKeyName: 'modifier_option_rules_option_id_fkey';
            columns: ['option_id'];
            isOneToOne: false;
            referencedRelation: 'modifier_options';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'modifier_option_rules_other_option_id_fkey';
            columns: ['other_option_id'];
            isOneToOne: false;
            referencedRelation: 'modifier_options';
            referencedColumns: ['id'];
          },
        ];
      };
      modifier_options: {
        Row: {
          action: Database['public']['Enums']['modifier_action'];
          component_id: string | null;
          group_id: string;
          id: string;
          is_default: boolean;
          label: string;
          max_quantity: number;
          replaces_component_id: string | null;
          slug: string;
          sort_order: number;
          status: Database['public']['Enums']['catalog_status'];
        };
        ComputedFields: never;
        Insert: {
          action: Database['public']['Enums']['modifier_action'];
          component_id?: string | null;
          group_id: string;
          id?: string;
          is_default?: boolean;
          label: string;
          max_quantity?: number;
          replaces_component_id?: string | null;
          slug: string;
          sort_order?: number;
          status?: Database['public']['Enums']['catalog_status'];
        };
        Update: {
          action?: Database['public']['Enums']['modifier_action'];
          component_id?: string | null;
          group_id?: string;
          id?: string;
          is_default?: boolean;
          label?: string;
          max_quantity?: number;
          replaces_component_id?: string | null;
          slug?: string;
          sort_order?: number;
          status?: Database['public']['Enums']['catalog_status'];
        };
        Relationships: [
          {
            foreignKeyName: 'modifier_options_component_id_fkey';
            columns: ['component_id'];
            isOneToOne: false;
            referencedRelation: 'components';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'modifier_options_group_id_fkey';
            columns: ['group_id'];
            isOneToOne: false;
            referencedRelation: 'modifier_groups';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'modifier_options_replaces_component_id_fkey';
            columns: ['replaces_component_id'];
            isOneToOne: false;
            referencedRelation: 'components';
            referencedColumns: ['id'];
          },
        ];
      };
      nutrients: {
        Row: {
          code: string;
          name: string;
          sort_order: number;
          unit: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          name: string;
          sort_order?: number;
          unit: string;
        };
        Update: {
          code?: string;
          name?: string;
          sort_order?: number;
          unit?: string;
        };
        Relationships: [];
      };
      nutrition_profile_micronutrients: {
        Row: {
          amount: number;
          nutrient_code: string;
          profile_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          nutrient_code: string;
          profile_id: string;
        };
        Update: {
          amount?: number;
          nutrient_code?: string;
          profile_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'nutrition_profile_micronutrients_nutrient_code_fkey';
            columns: ['nutrient_code'];
            isOneToOne: false;
            referencedRelation: 'nutrients';
            referencedColumns: ['code'];
          },
          {
            foreignKeyName: 'nutrition_profile_micronutrients_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'nutrition_profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'nutrition_profile_micronutrients_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'preferred_nutrition_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      nutrition_profiles: {
        Row: {
          basis: Database['public']['Enums']['nutrition_basis'];
          carbohydrate_g: number | null;
          collected_at: string;
          created_at: string;
          derivation: Json | null;
          energy_kcal: number | null;
          energy_kcal_is_derived: boolean;
          energy_kj: number | null;
          fat_saturated_g: number | null;
          fat_total_g: number | null;
          fibre_g: number | null;
          generic_food_id: string | null;
          id: string;
          ingestion_run_id: string | null;
          item_weight_g: number | null;
          last_verified_at: string | null;
          menu_configuration_id: string | null;
          modifier_option_id: string | null;
          product_id: string | null;
          protein_g: number | null;
          serving_description: string | null;
          serving_quantity: number | null;
          serving_unit: Database['public']['Enums']['serving_unit'] | null;
          sodium_mg: number | null;
          source_document_id: string;
          source_locator: string | null;
          source_values: NonNullable<Json>;
          subject_id: string | null;
          sugars_g: number | null;
          valid_from: string;
          valid_to: string | null;
          verification_status: Database['public']['Enums']['verification_status'];
        };
        ComputedFields: never;
        Insert: {
          basis: Database['public']['Enums']['nutrition_basis'];
          carbohydrate_g?: number | null;
          collected_at?: string;
          created_at?: string;
          derivation?: Json | null;
          energy_kcal?: number | null;
          energy_kcal_is_derived?: boolean;
          energy_kj?: number | null;
          fat_saturated_g?: number | null;
          fat_total_g?: number | null;
          fibre_g?: number | null;
          generic_food_id?: string | null;
          id?: string;
          ingestion_run_id?: string | null;
          item_weight_g?: number | null;
          last_verified_at?: string | null;
          menu_configuration_id?: string | null;
          modifier_option_id?: string | null;
          product_id?: string | null;
          protein_g?: number | null;
          serving_description?: string | null;
          serving_quantity?: number | null;
          serving_unit?: Database['public']['Enums']['serving_unit'] | null;
          sodium_mg?: number | null;
          source_document_id: string;
          source_locator?: string | null;
          source_values?: NonNullable<Json>;
          subject_id?: never;
          sugars_g?: number | null;
          valid_from?: string;
          valid_to?: string | null;
          verification_status: Database['public']['Enums']['verification_status'];
        };
        Update: {
          basis?: Database['public']['Enums']['nutrition_basis'];
          carbohydrate_g?: number | null;
          collected_at?: string;
          created_at?: string;
          derivation?: Json | null;
          energy_kcal?: number | null;
          energy_kcal_is_derived?: boolean;
          energy_kj?: number | null;
          fat_saturated_g?: number | null;
          fat_total_g?: number | null;
          fibre_g?: number | null;
          generic_food_id?: string | null;
          id?: string;
          ingestion_run_id?: string | null;
          item_weight_g?: number | null;
          last_verified_at?: string | null;
          menu_configuration_id?: string | null;
          modifier_option_id?: string | null;
          product_id?: string | null;
          protein_g?: number | null;
          serving_description?: string | null;
          serving_quantity?: number | null;
          serving_unit?: Database['public']['Enums']['serving_unit'] | null;
          sodium_mg?: number | null;
          source_document_id?: string;
          source_locator?: string | null;
          source_values?: NonNullable<Json>;
          subject_id?: never;
          sugars_g?: number | null;
          valid_from?: string;
          valid_to?: string | null;
          verification_status?: Database['public']['Enums']['verification_status'];
        };
        Relationships: [
          {
            foreignKeyName: 'nutrition_profiles_generic_food_id_fkey';
            columns: ['generic_food_id'];
            isOneToOne: false;
            referencedRelation: 'generic_foods';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'nutrition_profiles_ingestion_run_id_fkey';
            columns: ['ingestion_run_id'];
            isOneToOne: false;
            referencedRelation: 'ingestion_runs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'nutrition_profiles_menu_configuration_id_fkey';
            columns: ['menu_configuration_id'];
            isOneToOne: false;
            referencedRelation: 'menu_configurations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'nutrition_profiles_modifier_option_id_fkey';
            columns: ['modifier_option_id'];
            isOneToOne: false;
            referencedRelation: 'modifier_options';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'nutrition_profiles_product_id_fkey';
            columns: ['product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'nutrition_profiles_source_document_id_fkey';
            columns: ['source_document_id'];
            isOneToOne: false;
            referencedRelation: 'source_documents';
            referencedColumns: ['id'];
          },
        ];
      };
      optimisation_results: {
        Row: {
          computed_at: string;
          constraints: NonNullable<Json>;
          constraints_hash: string;
          data_version: number;
          engine_version: string;
          id: string;
          menu_item_variant_id: string;
          objective: Database['public']['Enums']['optimisation_objective'];
          result: NonNullable<Json>;
          vendor_location_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          computed_at?: string;
          constraints: NonNullable<Json>;
          constraints_hash: string;
          data_version: number;
          engine_version: string;
          id?: string;
          menu_item_variant_id: string;
          objective: Database['public']['Enums']['optimisation_objective'];
          result: NonNullable<Json>;
          vendor_location_id?: string | null;
        };
        Update: {
          computed_at?: string;
          constraints?: NonNullable<Json>;
          constraints_hash?: string;
          data_version?: number;
          engine_version?: string;
          id?: string;
          menu_item_variant_id?: string;
          objective?: Database['public']['Enums']['optimisation_objective'];
          result?: NonNullable<Json>;
          vendor_location_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'optimisation_results_menu_item_variant_id_fkey';
            columns: ['menu_item_variant_id'];
            isOneToOne: false;
            referencedRelation: 'menu_item_variants';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'optimisation_results_vendor_location_id_fkey';
            columns: ['vendor_location_id'];
            isOneToOne: false;
            referencedRelation: 'vendor_locations';
            referencedColumns: ['id'];
          },
        ];
      };
      price_observations: {
        Row: {
          channel: Database['public']['Enums']['price_channel'];
          created_at: string;
          first_seen_at: string;
          id: string;
          ingestion_run_id: string | null;
          is_promotion: boolean;
          last_seen_at: string;
          menu_item_variant_id: string | null;
          modifier_option_id: string | null;
          price_cents: number;
          product_variant_id: string | null;
          promotion_label: string | null;
          source_document_id: string;
          subject_id: string | null;
          vendor_id: string;
          vendor_location_id: string | null;
          verification_status: Database['public']['Enums']['verification_status'];
        };
        ComputedFields: never;
        Insert: {
          channel: Database['public']['Enums']['price_channel'];
          created_at?: string;
          first_seen_at?: string;
          id?: string;
          ingestion_run_id?: string | null;
          is_promotion?: boolean;
          last_seen_at?: string;
          menu_item_variant_id?: string | null;
          modifier_option_id?: string | null;
          price_cents: number;
          product_variant_id?: string | null;
          promotion_label?: string | null;
          source_document_id: string;
          subject_id?: never;
          vendor_id: string;
          vendor_location_id?: string | null;
          verification_status: Database['public']['Enums']['verification_status'];
        };
        Update: {
          channel?: Database['public']['Enums']['price_channel'];
          created_at?: string;
          first_seen_at?: string;
          id?: string;
          ingestion_run_id?: string | null;
          is_promotion?: boolean;
          last_seen_at?: string;
          menu_item_variant_id?: string | null;
          modifier_option_id?: string | null;
          price_cents?: number;
          product_variant_id?: string | null;
          promotion_label?: string | null;
          source_document_id?: string;
          subject_id?: never;
          vendor_id?: string;
          vendor_location_id?: string | null;
          verification_status?: Database['public']['Enums']['verification_status'];
        };
        Relationships: [
          {
            foreignKeyName: 'price_observations_ingestion_run_id_fkey';
            columns: ['ingestion_run_id'];
            isOneToOne: false;
            referencedRelation: 'ingestion_runs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'price_observations_menu_item_variant_id_fkey';
            columns: ['menu_item_variant_id'];
            isOneToOne: false;
            referencedRelation: 'menu_item_variants';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'price_observations_modifier_option_id_fkey';
            columns: ['modifier_option_id'];
            isOneToOne: false;
            referencedRelation: 'modifier_options';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'price_observations_product_variant_id_fkey';
            columns: ['product_variant_id'];
            isOneToOne: false;
            referencedRelation: 'product_variants';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'price_observations_source_document_id_fkey';
            columns: ['source_document_id'];
            isOneToOne: false;
            referencedRelation: 'source_documents';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'price_observations_vendor_id_fkey';
            columns: ['vendor_id'];
            isOneToOne: false;
            referencedRelation: 'vendors';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'price_observations_vendor_location_id_fkey';
            columns: ['vendor_location_id'];
            isOneToOne: false;
            referencedRelation: 'vendor_locations';
            referencedColumns: ['id'];
          },
        ];
      };
      product_barcodes: {
        Row: {
          created_at: string;
          gtin: string;
          variant_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          gtin: string;
          variant_id: string;
        };
        Update: {
          created_at?: string;
          gtin?: string;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'product_barcodes_variant_id_fkey';
            columns: ['variant_id'];
            isOneToOne: false;
            referencedRelation: 'product_variants';
            referencedColumns: ['id'];
          },
        ];
      };
      product_categories: {
        Row: {
          id: string;
          name: string;
          parent_id: string | null;
          slug: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          name: string;
          parent_id?: string | null;
          slug: string;
          sort_order?: number;
        };
        Update: {
          id?: string;
          name?: string;
          parent_id?: string | null;
          slug?: string;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'product_categories_parent_id_fkey';
            columns: ['parent_id'];
            isOneToOne: false;
            referencedRelation: 'product_categories';
            referencedColumns: ['id'];
          },
        ];
      };
      product_variants: {
        Row: {
          created_at: string;
          id: string;
          net_quantity: number | null;
          pack_description: string;
          product_id: string;
          serving_quantity: number | null;
          serving_unit: Database['public']['Enums']['serving_unit'] | null;
          servings_per_pack: number | null;
          slug: string;
          status: Database['public']['Enums']['catalog_status'];
          unit_measure: Database['public']['Enums']['serving_unit'];
          unit_quantity: number;
          units_per_pack: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          net_quantity?: never;
          pack_description: string;
          product_id: string;
          serving_quantity?: number | null;
          serving_unit?: Database['public']['Enums']['serving_unit'] | null;
          servings_per_pack?: number | null;
          slug: string;
          status?: Database['public']['Enums']['catalog_status'];
          unit_measure: Database['public']['Enums']['serving_unit'];
          unit_quantity: number;
          units_per_pack?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          net_quantity?: never;
          pack_description?: string;
          product_id?: string;
          serving_quantity?: number | null;
          serving_unit?: Database['public']['Enums']['serving_unit'] | null;
          servings_per_pack?: number | null;
          slug?: string;
          status?: Database['public']['Enums']['catalog_status'];
          unit_measure?: Database['public']['Enums']['serving_unit'];
          unit_quantity?: number;
          units_per_pack?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'product_variants_product_id_fkey';
            columns: ['product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['id'];
          },
        ];
      };
      products: {
        Row: {
          brand_id: string;
          category_id: string | null;
          created_at: string;
          description: string | null;
          flavour: string | null;
          id: string;
          is_alcoholic: boolean;
          is_sample: boolean;
          name: string;
          slug: string;
          status: Database['public']['Enums']['catalog_status'];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          brand_id: string;
          category_id?: string | null;
          created_at?: string;
          description?: string | null;
          flavour?: string | null;
          id?: string;
          is_alcoholic?: boolean;
          is_sample?: boolean;
          name: string;
          slug: string;
          status?: Database['public']['Enums']['catalog_status'];
          updated_at?: string;
        };
        Update: {
          brand_id?: string;
          category_id?: string | null;
          created_at?: string;
          description?: string | null;
          flavour?: string | null;
          id?: string;
          is_alcoholic?: boolean;
          is_sample?: boolean;
          name?: string;
          slug?: string;
          status?: Database['public']['Enums']['catalog_status'];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'products_brand_id_fkey';
            columns: ['brand_id'];
            isOneToOne: false;
            referencedRelation: 'brands';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'products_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'product_categories';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          display_name: string | null;
          id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          display_name?: string | null;
          id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          display_name?: string | null;
          id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      refresh_requests: {
        Row: {
          handled_at: string | null;
          id: string;
          note: string | null;
          outcome: string | null;
          requested_at: string;
          requested_by: string | null;
          source_id: string;
          status: Database['public']['Enums']['refresh_request_status'];
        };
        ComputedFields: never;
        Insert: {
          handled_at?: string | null;
          id?: string;
          note?: string | null;
          outcome?: string | null;
          requested_at?: string;
          requested_by?: string | null;
          source_id: string;
          status?: Database['public']['Enums']['refresh_request_status'];
        };
        Update: {
          handled_at?: string | null;
          id?: string;
          note?: string | null;
          outcome?: string | null;
          requested_at?: string;
          requested_by?: string | null;
          source_id?: string;
          status?: Database['public']['Enums']['refresh_request_status'];
        };
        Relationships: [
          {
            foreignKeyName: 'refresh_requests_source_id_fkey';
            columns: ['source_id'];
            isOneToOne: false;
            referencedRelation: 'sources';
            referencedColumns: ['id'];
          },
        ];
      };
      saved_meal_items: {
        Row: {
          created_at: string;
          custom_food_id: string | null;
          generic_food_id: string | null;
          id: string;
          item_name: string;
          menu_item_variant_id: string | null;
          product_variant_id: string | null;
          quantity: number;
          saved_meal_id: string;
          selections: NonNullable<Json>;
          sort_order: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          custom_food_id?: string | null;
          generic_food_id?: string | null;
          id?: string;
          item_name: string;
          menu_item_variant_id?: string | null;
          product_variant_id?: string | null;
          quantity?: number;
          saved_meal_id: string;
          selections?: NonNullable<Json>;
          sort_order?: number;
          user_id: string;
        };
        Update: {
          created_at?: string;
          custom_food_id?: string | null;
          generic_food_id?: string | null;
          id?: string;
          item_name?: string;
          menu_item_variant_id?: string | null;
          product_variant_id?: string | null;
          quantity?: number;
          saved_meal_id?: string;
          selections?: NonNullable<Json>;
          sort_order?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'saved_meal_items_custom_food_id_user_id_fkey';
            columns: ['custom_food_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'custom_foods';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'saved_meal_items_generic_food_id_fkey';
            columns: ['generic_food_id'];
            isOneToOne: false;
            referencedRelation: 'generic_foods';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'saved_meal_items_menu_item_variant_id_fkey';
            columns: ['menu_item_variant_id'];
            isOneToOne: false;
            referencedRelation: 'menu_item_variants';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'saved_meal_items_product_variant_id_fkey';
            columns: ['product_variant_id'];
            isOneToOne: false;
            referencedRelation: 'product_variants';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'saved_meal_items_saved_meal_id_user_id_fkey';
            columns: ['saved_meal_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'saved_meals';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      saved_meals: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          notes: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          notes?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          notes?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      source_documents: {
        Row: {
          created_at: string;
          effective_date: string | null;
          id: string;
          is_current: boolean;
          notes: string | null;
          page_count: number | null;
          region: string;
          retrieved_at: string;
          sha256: string | null;
          source_id: string;
          superseded_by: string | null;
          title: string | null;
          url: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          effective_date?: string | null;
          id?: string;
          is_current?: boolean;
          notes?: string | null;
          page_count?: number | null;
          region?: string;
          retrieved_at?: string;
          sha256?: string | null;
          source_id: string;
          superseded_by?: string | null;
          title?: string | null;
          url?: string | null;
        };
        Update: {
          created_at?: string;
          effective_date?: string | null;
          id?: string;
          is_current?: boolean;
          notes?: string | null;
          page_count?: number | null;
          region?: string;
          retrieved_at?: string;
          sha256?: string | null;
          source_id?: string;
          superseded_by?: string | null;
          title?: string | null;
          url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'source_documents_source_id_fkey';
            columns: ['source_id'];
            isOneToOne: false;
            referencedRelation: 'sources';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'source_documents_superseded_by_fkey';
            columns: ['superseded_by'];
            isOneToOne: false;
            referencedRelation: 'source_documents';
            referencedColumns: ['id'];
          },
        ];
      };
      sources: {
        Row: {
          access_allowed: boolean;
          access_method: Database['public']['Enums']['access_method'];
          access_notes: string | null;
          attribution: string | null;
          brand_id: string | null;
          created_at: string;
          homepage_url: string | null;
          id: string;
          is_sample: boolean;
          name: string;
          robots_checked_at: string | null;
          slug: string;
          source_type: Database['public']['Enums']['source_type'];
          terms_reviewed_at: string | null;
          terms_url: string | null;
          updated_at: string;
          vendor_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          access_allowed?: boolean;
          access_method: Database['public']['Enums']['access_method'];
          access_notes?: string | null;
          attribution?: string | null;
          brand_id?: string | null;
          created_at?: string;
          homepage_url?: string | null;
          id?: string;
          is_sample?: boolean;
          name: string;
          robots_checked_at?: string | null;
          slug: string;
          source_type: Database['public']['Enums']['source_type'];
          terms_reviewed_at?: string | null;
          terms_url?: string | null;
          updated_at?: string;
          vendor_id?: string | null;
        };
        Update: {
          access_allowed?: boolean;
          access_method?: Database['public']['Enums']['access_method'];
          access_notes?: string | null;
          attribution?: string | null;
          brand_id?: string | null;
          created_at?: string;
          homepage_url?: string | null;
          id?: string;
          is_sample?: boolean;
          name?: string;
          robots_checked_at?: string | null;
          slug?: string;
          source_type?: Database['public']['Enums']['source_type'];
          terms_reviewed_at?: string | null;
          terms_url?: string | null;
          updated_at?: string;
          vendor_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'sources_brand_id_fkey';
            columns: ['brand_id'];
            isOneToOne: false;
            referencedRelation: 'brands';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sources_vendor_id_fkey';
            columns: ['vendor_id'];
            isOneToOne: false;
            referencedRelation: 'vendors';
            referencedColumns: ['id'];
          },
        ];
      };
      staging_records: {
        Row: {
          created_at: string;
          id: string;
          natural_key: string;
          payload: NonNullable<Json>;
          record_type: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          run_id: string;
          status: Database['public']['Enums']['staging_status'];
          validation_errors: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          natural_key: string;
          payload: NonNullable<Json>;
          record_type: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          run_id: string;
          status?: Database['public']['Enums']['staging_status'];
          validation_errors?: NonNullable<Json>;
        };
        Update: {
          created_at?: string;
          id?: string;
          natural_key?: string;
          payload?: NonNullable<Json>;
          record_type?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          run_id?: string;
          status?: Database['public']['Enums']['staging_status'];
          validation_errors?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: 'staging_records_run_id_fkey';
            columns: ['run_id'];
            isOneToOne: false;
            referencedRelation: 'ingestion_runs';
            referencedColumns: ['id'];
          },
        ];
      };
      sync_checks: {
        Row: {
          checked_at: string;
          failures: number;
          id: number;
          manual_due: number;
          sources_due: number;
          sources_run: number;
          trigger: Database['public']['Enums']['run_trigger'];
        };
        ComputedFields: never;
        Insert: {
          checked_at?: string;
          failures?: number;
          id?: never;
          manual_due?: number;
          sources_due?: number;
          sources_run?: number;
          trigger: Database['public']['Enums']['run_trigger'];
        };
        Update: {
          checked_at?: string;
          failures?: number;
          id?: never;
          manual_due?: number;
          sources_due?: number;
          sources_run?: number;
          trigger?: Database['public']['Enums']['run_trigger'];
        };
        Relationships: [];
      };
      sync_schedules: {
        Row: {
          enabled: boolean;
          interval_days: number;
          last_attempt_at: string | null;
          last_success_at: string | null;
          max_requests_per_run: number;
          max_retries: number;
          min_delay_ms: number;
          next_run_at: string | null;
          notes: string | null;
          source_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          enabled?: boolean;
          interval_days?: number;
          last_attempt_at?: string | null;
          last_success_at?: string | null;
          max_requests_per_run?: number;
          max_retries?: number;
          min_delay_ms?: number;
          next_run_at?: string | null;
          notes?: string | null;
          source_id: string;
          updated_at?: string;
        };
        Update: {
          enabled?: boolean;
          interval_days?: number;
          last_attempt_at?: string | null;
          last_success_at?: string | null;
          max_requests_per_run?: number;
          max_retries?: number;
          min_delay_ms?: number;
          next_run_at?: string | null;
          notes?: string | null;
          source_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'sync_schedules_source_id_fkey';
            columns: ['source_id'];
            isOneToOne: true;
            referencedRelation: 'sources';
            referencedColumns: ['id'];
          },
        ];
      };
      user_preferences: {
        Row: {
          default_vendor_location_ids: string[];
          dietary_flags: string[];
          energy_unit: Database['public']['Enums']['energy_unit'];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          default_vendor_location_ids?: string[];
          dietary_flags?: string[];
          energy_unit?: Database['public']['Enums']['energy_unit'];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          default_vendor_location_ids?: string[];
          dietary_flags?: string[];
          energy_unit?: Database['public']['Enums']['energy_unit'];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      variant_components: {
        Row: {
          component_id: string;
          is_removable: boolean;
          portion_quantity: number | null;
          portion_unit: Database['public']['Enums']['serving_unit'] | null;
          variant_id: string;
        };
        ComputedFields: never;
        Insert: {
          component_id: string;
          is_removable?: boolean;
          portion_quantity?: number | null;
          portion_unit?: Database['public']['Enums']['serving_unit'] | null;
          variant_id: string;
        };
        Update: {
          component_id?: string;
          is_removable?: boolean;
          portion_quantity?: number | null;
          portion_unit?: Database['public']['Enums']['serving_unit'] | null;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'variant_components_component_id_fkey';
            columns: ['component_id'];
            isOneToOne: false;
            referencedRelation: 'components';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'variant_components_variant_id_fkey';
            columns: ['variant_id'];
            isOneToOne: false;
            referencedRelation: 'menu_item_variants';
            referencedColumns: ['id'];
          },
        ];
      };
      vendor_locations: {
        Row: {
          created_at: string;
          external_store_id: string | null;
          id: string;
          is_active: boolean;
          name: string;
          postcode: string | null;
          state: string | null;
          suburb: string | null;
          updated_at: string;
          vendor_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          external_store_id?: string | null;
          id?: string;
          is_active?: boolean;
          name: string;
          postcode?: string | null;
          state?: string | null;
          suburb?: string | null;
          updated_at?: string;
          vendor_id: string;
        };
        Update: {
          created_at?: string;
          external_store_id?: string | null;
          id?: string;
          is_active?: boolean;
          name?: string;
          postcode?: string | null;
          state?: string | null;
          suburb?: string | null;
          updated_at?: string;
          vendor_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'vendor_locations_vendor_id_fkey';
            columns: ['vendor_id'];
            isOneToOne: false;
            referencedRelation: 'vendors';
            referencedColumns: ['id'];
          },
        ];
      };
      vendors: {
        Row: {
          created_at: string;
          id: string;
          is_sample: boolean;
          name: string;
          slug: string;
          updated_at: string;
          vendor_type: Database['public']['Enums']['vendor_type'];
          website_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          is_sample?: boolean;
          name: string;
          slug: string;
          updated_at?: string;
          vendor_type: Database['public']['Enums']['vendor_type'];
          website_url?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          is_sample?: boolean;
          name?: string;
          slug?: string;
          updated_at?: string;
          vendor_type?: Database['public']['Enums']['vendor_type'];
          website_url?: string | null;
        };
        Relationships: [];
      };
    };
    Views: {
      catalog_entries: {
        Row: {
          abv_percent: number | null;
          carbohydrate_g: number | null;
          category_name: string | null;
          category_slug: string | null;
          cost_per_10g_protein_cents: number | null;
          detail: string | null;
          energy_kcal: number | null;
          energy_kj: number | null;
          entry_id: string | null;
          fat_saturated_g: number | null;
          fat_total_g: number | null;
          fibre_g: number | null;
          is_sample: boolean | null;
          kcal_per_dollar: number | null;
          kind: Database['public']['Enums']['catalog_kind'] | null;
          maker_name: string | null;
          name: string | null;
          nutrition_checked_at: string | null;
          nutrition_is_scaled: boolean | null;
          nutrition_status: Database['public']['Enums']['verification_status'] | null;
          price_cents: number | null;
          price_channel: Database['public']['Enums']['price_channel'] | null;
          price_location_id: string | null;
          price_location_name: string | null;
          price_per_serving_cents: number | null;
          price_seen_at: string | null;
          price_status: Database['public']['Enums']['verification_status'] | null;
          protein_g: number | null;
          protein_per_dollar: number | null;
          search_text: string | null;
          serving_description: string | null;
          serving_quantity: number | null;
          serving_unit: Database['public']['Enums']['serving_unit'] | null;
          slug: string | null;
          sodium_mg: number | null;
          standard_drinks: number | null;
          standard_drinks_is_labelled: boolean | null;
          sugars_g: number | null;
          unit_price_cents: number | null;
          unit_price_measure: Database['public']['Enums']['serving_unit'] | null;
          vendor_slug: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      catalog_facets: {
        Row: {
          facet: string | null;
          kind: Database['public']['Enums']['catalog_kind'] | null;
          label: string | null;
          value: string | null;
        };
        ComputedFields: never;
        Relationships: [];
      };
      current_prices: {
        Row: {
          channel: Database['public']['Enums']['price_channel'];
          created_at: string;
          first_seen_at: string;
          id: string;
          ingestion_run_id: string | null;
          is_promotion: boolean;
          last_seen_at: string;
          menu_item_variant_id: string | null;
          modifier_option_id: string | null;
          price_cents: number;
          product_variant_id: string | null;
          promotion_label: string | null;
          source_document_id: string;
          subject_id: string | null;
          vendor_id: string;
          vendor_location_id: string | null;
          verification_status: Database['public']['Enums']['verification_status'];
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'price_observations_ingestion_run_id_fkey';
            columns: ['ingestion_run_id'];
            isOneToOne: false;
            referencedRelation: 'ingestion_runs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'price_observations_menu_item_variant_id_fkey';
            columns: ['menu_item_variant_id'];
            isOneToOne: false;
            referencedRelation: 'menu_item_variants';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'price_observations_modifier_option_id_fkey';
            columns: ['modifier_option_id'];
            isOneToOne: false;
            referencedRelation: 'modifier_options';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'price_observations_product_variant_id_fkey';
            columns: ['product_variant_id'];
            isOneToOne: false;
            referencedRelation: 'product_variants';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'price_observations_source_document_id_fkey';
            columns: ['source_document_id'];
            isOneToOne: false;
            referencedRelation: 'source_documents';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'price_observations_vendor_id_fkey';
            columns: ['vendor_id'];
            isOneToOne: false;
            referencedRelation: 'vendors';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'price_observations_vendor_location_id_fkey';
            columns: ['vendor_location_id'];
            isOneToOne: false;
            referencedRelation: 'vendor_locations';
            referencedColumns: ['id'];
          },
        ];
      };
      preferred_nutrition_profiles: {
        Row: {
          basis: Database['public']['Enums']['nutrition_basis'];
          carbohydrate_g: number | null;
          collected_at: string;
          created_at: string;
          derivation: Json | null;
          energy_kcal: number | null;
          energy_kcal_is_derived: boolean;
          energy_kj: number | null;
          fat_saturated_g: number | null;
          fat_total_g: number | null;
          fibre_g: number | null;
          generic_food_id: string | null;
          id: string;
          ingestion_run_id: string | null;
          item_weight_g: number | null;
          last_verified_at: string | null;
          menu_configuration_id: string | null;
          modifier_option_id: string | null;
          product_id: string | null;
          protein_g: number | null;
          serving_description: string | null;
          serving_quantity: number | null;
          serving_unit: Database['public']['Enums']['serving_unit'] | null;
          sodium_mg: number | null;
          source_document_id: string;
          source_locator: string | null;
          source_values: NonNullable<Json>;
          subject_id: string | null;
          sugars_g: number | null;
          valid_from: string;
          valid_to: string | null;
          verification_status: Database['public']['Enums']['verification_status'];
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: 'nutrition_profiles_generic_food_id_fkey';
            columns: ['generic_food_id'];
            isOneToOne: false;
            referencedRelation: 'generic_foods';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'nutrition_profiles_ingestion_run_id_fkey';
            columns: ['ingestion_run_id'];
            isOneToOne: false;
            referencedRelation: 'ingestion_runs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'nutrition_profiles_menu_configuration_id_fkey';
            columns: ['menu_configuration_id'];
            isOneToOne: false;
            referencedRelation: 'menu_configurations';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'nutrition_profiles_modifier_option_id_fkey';
            columns: ['modifier_option_id'];
            isOneToOne: false;
            referencedRelation: 'modifier_options';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'nutrition_profiles_product_id_fkey';
            columns: ['product_id'];
            isOneToOne: false;
            referencedRelation: 'products';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'nutrition_profiles_source_document_id_fkey';
            columns: ['source_document_id'];
            isOneToOne: false;
            referencedRelation: 'source_documents';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Functions: {
      record_price_observation: {
        Args: {
          p_channel: Database['public']['Enums']['price_channel'];
          p_ingestion_run_id?: string;
          p_is_promotion: boolean;
          p_price_cents: number;
          p_promotion_label: string;
          p_seen_at?: string;
          p_source_document_id: string;
          p_subject_column: string;
          p_subject_id: string;
          p_vendor_id: string;
          p_vendor_location_id: string;
          p_verification_status: Database['public']['Enums']['verification_status'];
        };
        Returns: string;
      };
    };
    Enums: {
      access_method: 'api' | 'document_download' | 'html_scrape' | 'browser_automation' | 'manual';
      beverage_type: 'beer' | 'cider' | 'wine' | 'spirit' | 'premix' | 'other';
      catalog_kind: 'restaurant' | 'grocery' | 'alcohol';
      catalog_status: 'active' | 'discontinued';
      component_class:
        | 'base'
        | 'protein'
        | 'vegetable'
        | 'legume'
        | 'sauce'
        | 'cheese'
        | 'topping'
        | 'bread'
        | 'side'
        | 'other';
      container_type: 'can' | 'bottle' | 'cask' | 'keg' | 'other';
      energy_unit: 'kj' | 'kcal';
      issue_severity: 'error' | 'warning' | 'info';
      meal_slot: 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'drink';
      modifier_action: 'select' | 'add' | 'remove' | 'swap';
      nutrition_basis: 'per_serving' | 'per_100g' | 'per_100ml' | 'delta';
      optimisation_objective:
        | 'max_protein_per_dollar'
        | 'max_protein_per_kcal'
        | 'max_protein_within_kcal'
        | 'min_kcal_with_protein'
        | 'min_cost_with_protein'
        | 'target_range'
        | 'balanced';
      option_rule_type: 'excludes' | 'requires';
      price_channel: 'in_store' | 'online_pickup' | 'online_delivery' | 'website_listing';
      refresh_request_status: 'pending' | 'handled' | 'cancelled';
      review_status: 'open' | 'accepted' | 'rejected' | 'resolved';
      run_status: 'running' | 'succeeded' | 'failed' | 'skipped_unchanged';
      run_trigger: 'schedule' | 'manual' | 'admin_request';
      serving_unit: 'g' | 'ml' | 'each';
      source_type:
        | 'official_pdf'
        | 'official_webpage'
        | 'official_ordering'
        | 'retailer_listing'
        | 'manufacturer'
        | 'licensed_database'
        | 'community_database'
        | 'manual_entry'
        | 'sample_fixture';
      staging_status: 'pending' | 'valid' | 'invalid' | 'promoted' | 'rejected';
      vendor_type: 'restaurant_chain' | 'supermarket' | 'liquor_retailer' | 'convenience';
      verification_status:
        | 'official'
        | 'official_derived'
        | 'third_party'
        | 'manually_collected'
        | 'manually_verified'
        | 'estimated'
        | 'unverified';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      access_method: ['api', 'document_download', 'html_scrape', 'browser_automation', 'manual'],
      beverage_type: ['beer', 'cider', 'wine', 'spirit', 'premix', 'other'],
      catalog_kind: ['restaurant', 'grocery', 'alcohol'],
      catalog_status: ['active', 'discontinued'],
      component_class: [
        'base',
        'protein',
        'vegetable',
        'legume',
        'sauce',
        'cheese',
        'topping',
        'bread',
        'side',
        'other',
      ],
      container_type: ['can', 'bottle', 'cask', 'keg', 'other'],
      energy_unit: ['kj', 'kcal'],
      issue_severity: ['error', 'warning', 'info'],
      meal_slot: ['breakfast', 'lunch', 'dinner', 'snack', 'drink'],
      modifier_action: ['select', 'add', 'remove', 'swap'],
      nutrition_basis: ['per_serving', 'per_100g', 'per_100ml', 'delta'],
      optimisation_objective: [
        'max_protein_per_dollar',
        'max_protein_per_kcal',
        'max_protein_within_kcal',
        'min_kcal_with_protein',
        'min_cost_with_protein',
        'target_range',
        'balanced',
      ],
      option_rule_type: ['excludes', 'requires'],
      price_channel: ['in_store', 'online_pickup', 'online_delivery', 'website_listing'],
      refresh_request_status: ['pending', 'handled', 'cancelled'],
      review_status: ['open', 'accepted', 'rejected', 'resolved'],
      run_status: ['running', 'succeeded', 'failed', 'skipped_unchanged'],
      run_trigger: ['schedule', 'manual', 'admin_request'],
      serving_unit: ['g', 'ml', 'each'],
      source_type: [
        'official_pdf',
        'official_webpage',
        'official_ordering',
        'retailer_listing',
        'manufacturer',
        'licensed_database',
        'community_database',
        'manual_entry',
        'sample_fixture',
      ],
      staging_status: ['pending', 'valid', 'invalid', 'promoted', 'rejected'],
      vendor_type: ['restaurant_chain', 'supermarket', 'liquor_retailer', 'convenience'],
      verification_status: [
        'official',
        'official_derived',
        'third_party',
        'manually_collected',
        'manually_verified',
        'estimated',
        'unverified',
      ],
    },
  },
} as const;
