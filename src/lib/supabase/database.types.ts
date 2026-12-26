
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"entity": string,"entity_id": string | null,"id": number,"meta": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"entity": string,"entity_id"?: string | null,"id"?: never,"meta"?: NonNullable<Json>
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"entity"?: string,"entity_id"?: string | null,"id"?: never,"meta"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"collection_items": {
                  Row: {
                    "collection_id": string,"position": number,"work_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "collection_id": string,"position": number,"work_id": string
                  }
                  Update: {
                    "collection_id"?: string,"position"?: number,"work_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "collection_items_collection_id_fkey"
      columns: ["collection_id"]
isOneToOne: false
      referencedRelation: "collections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "collection_items_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "works"
      referencedColumns: ["id"]
    }
                  ]
                },"collections": {
                  Row: {
                    "cover_media_id": string | null,"created_at": string,"description": string | null,"id": string,"kind": Database["public"]['Enums']["collection_kind"],"lang": Database["public"]['Enums']["content_lang"],"published_at": string | null,"slug": string,"status": Database["public"]['Enums']["publish_state"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cover_media_id"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["collection_kind"],"lang": Database["public"]['Enums']["content_lang"],"published_at"?: string | null,"slug": string,"status"?: Database["public"]['Enums']["publish_state"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "cover_media_id"?: string | null,"created_at"?: string,"description"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["collection_kind"],"lang"?: Database["public"]['Enums']["content_lang"],"published_at"?: string | null,"slug"?: string,"status"?: Database["public"]['Enums']["publish_state"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "collections_cover_media_id_fkey"
      columns: ["cover_media_id"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["id"]
    }
                  ]
                },"comment_reports": {
                  Row: {
                    "comment_id": string,"created_at": string,"reason": string,"reporter_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "comment_id": string,"created_at"?: string,"reason": string,"reporter_id"?: string
                  }
                  Update: {
                    "comment_id"?: string,"created_at"?: string,"reason"?: string,"reporter_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "comment_reports_comment_id_fkey"
      columns: ["comment_id"]
isOneToOne: false
      referencedRelation: "comments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comment_reports_reporter_id_fkey"
      columns: ["reporter_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"comments": {
                  Row: {
                    "body": string,"created_at": string,"edited_at": string | null,"id": string,"moderated_at": string | null,"moderated_by": string | null,"parent_id": string | null,"section_id": string | null,"status": Database["public"]['Enums']["comment_status"],"user_id": string,"work_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"edited_at"?: string | null,"id"?: string,"moderated_at"?: string | null,"moderated_by"?: string | null,"parent_id"?: string | null,"section_id"?: string | null,"status"?: Database["public"]['Enums']["comment_status"],"user_id"?: string,"work_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"edited_at"?: string | null,"id"?: string,"moderated_at"?: string | null,"moderated_by"?: string | null,"parent_id"?: string | null,"section_id"?: string | null,"status"?: Database["public"]['Enums']["comment_status"],"user_id"?: string,"work_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "comments_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "comments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comments_section_id_fkey"
      columns: ["section_id"]
isOneToOne: false
      referencedRelation: "work_sections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comments_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comments_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "works"
      referencedColumns: ["id"]
    }
                  ]
                },"editor_recovery_keys": {
                  Row: {
                    "created_at": string,"key": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"key"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"key"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"media": {
                  Row: {
                    "alt_text_en": string | null,"alt_text_ne": string | null,"bytes": number,"created_at": string,"filename": string | null,"height": number | null,"id": string,"kind": Database["public"]['Enums']["media_kind"],"mime": string,"original_id": string | null,"pages": number | null,"private_path": string,"role": Database["public"]['Enums']["media_role"],"sha256": string,"updated_at": string,"variants": NonNullable<Json>,"width": number | null,"work_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alt_text_en"?: string | null,"alt_text_ne"?: string | null,"bytes": number,"created_at"?: string,"filename"?: string | null,"height"?: number | null,"id"?: string,"kind": Database["public"]['Enums']["media_kind"],"mime": string,"original_id"?: string | null,"pages"?: number | null,"private_path": string,"role"?: Database["public"]['Enums']["media_role"],"sha256": string,"updated_at"?: string,"variants"?: NonNullable<Json>,"width"?: number | null,"work_id"?: string | null
                  }
                  Update: {
                    "alt_text_en"?: string | null,"alt_text_ne"?: string | null,"bytes"?: number,"created_at"?: string,"filename"?: string | null,"height"?: number | null,"id"?: string,"kind"?: Database["public"]['Enums']["media_kind"],"mime"?: string,"original_id"?: string | null,"pages"?: number | null,"private_path"?: string,"role"?: Database["public"]['Enums']["media_role"],"sha256"?: string,"updated_at"?: string,"variants"?: NonNullable<Json>,"width"?: number | null,"work_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "media_original_id_fkey"
      columns: ["original_id"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "media_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "works"
      referencedColumns: ["id"]
    }
                  ]
                },"profile_settings": {
                  Row: {
                    "preferred_locale": string,"preferred_theme": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "preferred_locale"?: string,"preferred_theme"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "preferred_locale"?: string,"preferred_theme"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profile_settings_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"created_at": string,"display_name": string,"id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"created_at"?: string,"display_name": string,"id": string,"updated_at"?: string
                  }
                  Update: {
                    "avatar_path"?: string | null,"created_at"?: string,"display_name"?: string,"id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"reactions": {
                  Row: {
                    "created_at": string,"kind": Database["public"]['Enums']["reaction_kind"],"shown_as": string | null,"user_id": string,"work_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"kind": Database["public"]['Enums']["reaction_kind"],"shown_as"?: string | null,"user_id"?: string,"work_id": string
                  }
                  Update: {
                    "created_at"?: string,"kind"?: Database["public"]['Enums']["reaction_kind"],"shown_as"?: string | null,"user_id"?: string,"work_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reactions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reactions_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "works"
      referencedColumns: ["id"]
    }
                  ]
                },"user_roles": {
                  Row: {
                    "granted_at": string,"role": Database["public"]['Enums']["app_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "granted_at"?: string,"role": Database["public"]['Enums']["app_role"],"user_id": string
                  }
                  Update: {
                    "granted_at"?: string,"role"?: Database["public"]['Enums']["app_role"],"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"work_drafts": {
                  Row: {
                    "doc": NonNullable<Json>,"excerpt": string | null,"subtitle": string | null,"title": string,"updated_at": string,"version": number,"work_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "doc"?: NonNullable<Json>,"excerpt"?: string | null,"subtitle"?: string | null,"title": string,"updated_at"?: string,"version"?: number,"work_id": string
                  }
                  Update: {
                    "doc"?: NonNullable<Json>,"excerpt"?: string | null,"subtitle"?: string | null,"title"?: string,"updated_at"?: string,"version"?: number,"work_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_drafts_work_id_fkey"
      columns: ["work_id"]
isOneToOne: true
      referencedRelation: "works"
      referencedColumns: ["id"]
    }
                  ]
                },"work_engagement": {
                  Row: {
                    "beautiful": number,"comments": number,"emotional": number,"heartbreaking": number,"loved": number,"thought_provoking": number,"updated_at": string,"work_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "beautiful"?: number,"comments"?: number,"emotional"?: number,"heartbreaking"?: number,"loved"?: number,"thought_provoking"?: number,"updated_at"?: string,"work_id": string
                  }
                  Update: {
                    "beautiful"?: number,"comments"?: number,"emotional"?: number,"heartbreaking"?: number,"loved"?: number,"thought_provoking"?: number,"updated_at"?: string,"work_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_engagement_work_id_fkey"
      columns: ["work_id"]
isOneToOne: true
      referencedRelation: "works"
      referencedColumns: ["id"]
    }
                  ]
                },"work_parts": {
                  Row: {
                    "cover_media_id": string | null,"created_at": string,"id": string,"position": number,"slug": string,"title": string,"updated_at": string,"work_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cover_media_id"?: string | null,"created_at"?: string,"id"?: string,"position": number,"slug": string,"title": string,"updated_at"?: string,"work_id": string
                  }
                  Update: {
                    "cover_media_id"?: string | null,"created_at"?: string,"id"?: string,"position"?: number,"slug"?: string,"title"?: string,"updated_at"?: string,"work_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_parts_cover_media_id_fkey"
      columns: ["cover_media_id"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_parts_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "works"
      referencedColumns: ["id"]
    }
                  ]
                },"work_revisions": {
                  Row: {
                    "created_at": string,"created_by": string | null,"doc": Json | null,"id": string,"manga_doc": Json | null,"reason": string,"section_id": string | null,"title": string | null,"work_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"doc"?: Json | null,"id"?: string,"manga_doc"?: Json | null,"reason": string,"section_id"?: string | null,"title"?: string | null,"work_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"doc"?: Json | null,"id"?: string,"manga_doc"?: Json | null,"reason"?: string,"section_id"?: string | null,"title"?: string | null,"work_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_revisions_section_id_fkey"
      columns: ["section_id"]
isOneToOne: false
      referencedRelation: "work_sections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_revisions_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "works"
      referencedColumns: ["id"]
    }
                  ]
                },"work_section_drafts": {
                  Row: {
                    "doc": NonNullable<Json>,"import_confirmed_at": string | null,"import_confirmed_by": string | null,"import_confirmed_sha256": string | null,"import_confirmed_version": number | null,"import_warnings_acknowledged": boolean,"manga_doc": Json | null,"section_id": string,"title": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "doc"?: NonNullable<Json>,"import_confirmed_at"?: string | null,"import_confirmed_by"?: string | null,"import_confirmed_sha256"?: string | null,"import_confirmed_version"?: number | null,"import_warnings_acknowledged"?: boolean,"manga_doc"?: Json | null,"section_id": string,"title": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "doc"?: NonNullable<Json>,"import_confirmed_at"?: string | null,"import_confirmed_by"?: string | null,"import_confirmed_sha256"?: string | null,"import_confirmed_version"?: number | null,"import_warnings_acknowledged"?: boolean,"manga_doc"?: Json | null,"section_id"?: string,"title"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_section_drafts_section_id_fkey"
      columns: ["section_id"]
isOneToOne: true
      referencedRelation: "work_sections"
      referencedColumns: ["id"]
    }
                  ]
                },"work_sections": {
                  Row: {
                    "cover_media_id": string | null,"created_at": string,"deleted_at": string | null,"id": string,"part_id": string | null,"position": number,"published_at": string | null,"published_doc": Json | null,"published_manga_doc": Json | null,"published_media_ids": (string)[],"reading_minutes": number | null,"slug": string,"status": Database["public"]['Enums']["publish_state"],"title": string | null,"updated_at": string,"work_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cover_media_id"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"part_id"?: string | null,"position": number,"published_at"?: string | null,"published_doc"?: Json | null,"published_manga_doc"?: Json | null,"published_media_ids"?: (string)[],"reading_minutes"?: number | null,"slug": string,"status"?: Database["public"]['Enums']["publish_state"],"title"?: string | null,"updated_at"?: string,"work_id": string
                  }
                  Update: {
                    "cover_media_id"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"id"?: string,"part_id"?: string | null,"position"?: number,"published_at"?: string | null,"published_doc"?: Json | null,"published_manga_doc"?: Json | null,"published_media_ids"?: (string)[],"reading_minutes"?: number | null,"slug"?: string,"status"?: Database["public"]['Enums']["publish_state"],"title"?: string | null,"updated_at"?: string,"work_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_sections_cover_media_id_fkey"
      columns: ["cover_media_id"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_sections_part_fkey"
      columns: ["part_id","work_id"]
isOneToOne: false
      referencedRelation: "work_parts"
      referencedColumns: ["id","work_id"]
    },{
      foreignKeyName: "work_sections_work_id_fkey"
      columns: ["work_id"]
isOneToOne: false
      referencedRelation: "works"
      referencedColumns: ["id"]
    }
                  ]
                },"works": {
                  Row: {
                    "access_level": Database["public"]['Enums']["access_level"],"comments_enabled": boolean,"completion": string | null,"cover_media_id": string | null,"created_at": string,"deleted_at": string | null,"excerpt": string | null,"featured_rank": number | null,"id": string,"kind": Database["public"]['Enums']["work_kind"],"lang": Database["public"]['Enums']["content_lang"],"pdf_download_allowed": boolean,"pdf_media_id": string | null,"published_at": string | null,"published_doc": Json | null,"published_media_ids": (string)[],"published_version": number | null,"reading_direction": string,"reading_minutes": number | null,"scheduled_for": string | null,"search_tsv": unknown,"slug": string,"status": Database["public"]['Enums']["work_status"],"subtitle": string | null,"title": string | null,"translation_group": string | null,"updated_at": string,"word_count": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "access_level"?: Database["public"]['Enums']["access_level"],"comments_enabled"?: boolean,"completion"?: string | null,"cover_media_id"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"excerpt"?: string | null,"featured_rank"?: number | null,"id"?: string,"kind": Database["public"]['Enums']["work_kind"],"lang": Database["public"]['Enums']["content_lang"],"pdf_download_allowed"?: boolean,"pdf_media_id"?: string | null,"published_at"?: string | null,"published_doc"?: Json | null,"published_media_ids"?: (string)[],"published_version"?: number | null,"reading_direction"?: string,"reading_minutes"?: number | null,"scheduled_for"?: string | null,"search_tsv"?: unknown,"slug": string,"status"?: Database["public"]['Enums']["work_status"],"subtitle"?: string | null,"title"?: string | null,"translation_group"?: string | null,"updated_at"?: string,"word_count"?: number | null
                  }
                  Update: {
                    "access_level"?: Database["public"]['Enums']["access_level"],"comments_enabled"?: boolean,"completion"?: string | null,"cover_media_id"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"excerpt"?: string | null,"featured_rank"?: number | null,"id"?: string,"kind"?: Database["public"]['Enums']["work_kind"],"lang"?: Database["public"]['Enums']["content_lang"],"pdf_download_allowed"?: boolean,"pdf_media_id"?: string | null,"published_at"?: string | null,"published_doc"?: Json | null,"published_media_ids"?: (string)[],"published_version"?: number | null,"reading_direction"?: string,"reading_minutes"?: number | null,"scheduled_for"?: string | null,"search_tsv"?: unknown,"slug"?: string,"status"?: Database["public"]['Enums']["work_status"],"subtitle"?: string | null,"title"?: string | null,"translation_group"?: string | null,"updated_at"?: string,"word_count"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "works_cover_media_id_fkey"
      columns: ["cover_media_id"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "works_pdf_media_id_fkey"
      columns: ["pdf_media_id"]
isOneToOne: false
      referencedRelation: "media"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "add_collection_item":
{ Args: { "p_collection_id": string,"p_work_id": string }; Returns: number
                           },
"admin_media_details":
{ Args: { "p_ids": (string)[] }; Returns: {
              "filename": string,"id": string,"original_id": string,"private_path": string,"sha256": string,"work_id": string
            }[]
                           },
"admin_work_access":
{ Args: { "p_work_id": string }; Returns: {
              "access_level": Database["public"]['Enums']["access_level"],"active_grants": number,"has_key": boolean,"key_set_at": string,"key_version": number,"last_alert_at": string,"unlock_paused": boolean
            }[]
                           },
"admin_work_access_grants":
{ Args: { "p_work_id": string }; Returns: {
              "current": boolean,"display_name": string,"granted_at": string,"user_id": string
            }[]
                           },
"analytics_days":
{ Args: { "p_from": string,"p_to": string }; Returns: {
              "day": string,"reads": number,"views": number,"visitor_days": number
            }[]
                           },
"analytics_health":
{ Args: Record<PropertyKey, never>; Returns: {
              "ceiling_days": number,"oldest_salt": string,"salt_days": number,"today": string,"total_bytes": number,"visitor_rows": number
            }[]
                           },
"analytics_pages":
{ Args: { "p_from": string,"p_to": string }; Returns: {
              "collection_id": string,"locale": string,"page_kind": string,"views": number
            }[]
                           },
"analytics_referrers":
{ Args: { "p_from": string,"p_to": string }; Returns: {
              "host": string,"views": number
            }[]
                           },
"analytics_work_days":
{ Args: { "p_from": string,"p_to": string,"p_work_id": string }; Returns: {
              "day": string,"reads": number,"views": number,"visitor_days": number
            }[]
                           },
"analytics_works":
{ Args: { "p_from": string,"p_to": string }; Returns: {
              "reads": number,"views": number,"visitor_days": number,"work_id": string
            }[]
                           },
"catalogue_works":
{ Args: { "p_ids"?: (string)[],"p_slugs"?: (string)[] }; Returns: {
              "access_level": Database["public"]['Enums']["access_level"],"chapter_count": number,"completion": string,"excerpt": string,"featured_rank": number,"id": string,"kind": Database["public"]['Enums']["work_kind"],"lang": Database["public"]['Enums']["content_lang"],"opening_doc": Json,"published_at": string,"slug": string,"subtitle": string,"title": string,"translation_group": string
            }[]
                           },
"change_work_access_key":
{ Args: { "p_key": string,"p_work_id": string }; Returns: undefined
                           },
"confirm_manga_import":
{ Args: { "p_acknowledge_warnings": boolean,"p_expected_version": number,"p_section_id": string }; Returns: undefined
                           },
"create_part":
{ Args: { "p_cover_media_id": string,"p_slug": string,"p_title": string,"p_work_id": string }; Returns: string
                           },
"create_section":
{ Args: { "p_slug": string,"p_title": string,"p_work_id": string }; Returns: string
                           },
"create_work":
{ Args: { "p_kind": Database["public"]['Enums']["work_kind"],"p_lang": Database["public"]['Enums']["content_lang"],"p_slug": string,"p_title": string }; Returns: string
                           },
"custom_access_token_hook":
{ Args: { "event": Json }; Returns: Json
                           },
"delete_own_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"keep_unsaved_copy":
{ Args: { "p_doc": Json,"p_section_id": string,"p_title": string,"p_work_id": string }; Returns: string
                           },
"link_translation":
{ Args: { "p_original": string,"p_translation": string }; Returns: undefined
                           },
"media_storage_usage":
{ Args: Record<PropertyKey, never>; Returns: {
              "bucket": string,"bytes": number,"objects": number
            }[]
                           },
"move_collection_item":
{ Args: { "p_collection_id": string,"p_direction": number,"p_work_id": string }; Returns: boolean
                           },
"move_manga_page":
{ Args: { "p_direction": number,"p_expected_version": number,"p_page_id": string,"p_section_id": string }; Returns: boolean
                           },
"move_part":
{ Args: { "p_direction": number,"p_part_id": string }; Returns: boolean
                           },
"move_section":
{ Args: { "p_direction": number,"p_section_id": string }; Returns: boolean
                           },
"my_work_grants":
{ Args: Record<PropertyKey, never>; Returns: {
              "current": boolean,"granted_at": string,"slug": string,"title": string,"work_id": string
            }[]
                           },
"publish_collection":
{ Args: { "p_collection_id": string }; Returns: {
              "cover_media_id": string | null,
"created_at": string,
"description": string | null,
"id": string,
"kind": Database["public"]['Enums']["collection_kind"],
"lang": Database["public"]['Enums']["content_lang"],
"published_at": string | null,
"slug": string,
"status": Database["public"]['Enums']["publish_state"],
"title": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "collections"
        isOneToOne: true
        isSetofReturn: false
      } },
"publish_section":
{ Args: { "p_expected_version": number,"p_section_id": string }; Returns: {
              "cover_media_id": string | null,
"created_at": string,
"deleted_at": string | null,
"id": string,
"part_id": string | null,
"position": number,
"published_at": string | null,
"published_doc": Json | null,
"published_manga_doc": Json | null,
"published_media_ids": (string)[],
"reading_minutes": number | null,
"slug": string,
"status": Database["public"]['Enums']["publish_state"],
"title": string | null,
"updated_at": string,
"work_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "work_sections"
        isOneToOne: true
        isSetofReturn: false
      } },
"publish_work":
{ Args: { "p_expected_version": number,"p_work_id": string }; Returns: {
              "access_level": Database["public"]['Enums']["access_level"],
"comments_enabled": boolean,
"completion": string | null,
"cover_media_id": string | null,
"created_at": string,
"deleted_at": string | null,
"excerpt": string | null,
"featured_rank": number | null,
"id": string,
"kind": Database["public"]['Enums']["work_kind"],
"lang": Database["public"]['Enums']["content_lang"],
"pdf_download_allowed": boolean,
"pdf_media_id": string | null,
"published_at": string | null,
"published_doc": Json | null,
"published_media_ids": (string)[],
"published_version": number | null,
"reading_direction": string,
"reading_minutes": number | null,
"scheduled_for": string | null,
"search_tsv": unknown,
"slug": string,
"status": Database["public"]['Enums']["work_status"],
"subtitle": string | null,
"title": string | null,
"translation_group": string | null,
"updated_at": string,
"word_count": number | null
            }
                          SetofOptions: {
        from: "*"
        to: "works"
        isOneToOne: true
        isSetofReturn: false
      } },
"purge_section":
{ Args: { "p_confirm_slug": string,"p_section_id": string }; Returns: string
                           },
"purge_work":
{ Args: { "p_confirm_slug": string,"p_work_id": string }; Returns: string
                           },
"reaction_picture":
{ Args: { "p_ref": string }; Returns: string
                           },
"record_visit":
{ Args: { "p_collection_id"?: string,"p_event": string,"p_locale": string,"p_page_kind": string,"p_prehash": string,"p_referrer_host"?: string,"p_work_id"?: string }; Returns: undefined
                           },
"redeem_work_key":
{ Args: { "p_key": string,"p_work_id": string }; Returns: string
                           },
"remove_collection_item":
{ Args: { "p_collection_id": string,"p_work_id": string }; Returns: undefined
                           },
"restore_section":
{ Args: { "p_section_id": string }; Returns: {
              "cover_media_id": string | null,
"created_at": string,
"deleted_at": string | null,
"id": string,
"part_id": string | null,
"position": number,
"published_at": string | null,
"published_doc": Json | null,
"published_manga_doc": Json | null,
"published_media_ids": (string)[],
"reading_minutes": number | null,
"slug": string,
"status": Database["public"]['Enums']["publish_state"],
"title": string | null,
"updated_at": string,
"work_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "work_sections"
        isOneToOne: true
        isSetofReturn: false
      } },
"restore_section_revision":
{ Args: { "p_expected_version": number,"p_revision_id": string,"p_section_id": string }; Returns: {
              "new_version": number,"outcome": string,"saved_at": string
            }[]
                           },
"restore_work":
{ Args: { "p_work_id": string }; Returns: {
              "access_level": Database["public"]['Enums']["access_level"],
"comments_enabled": boolean,
"completion": string | null,
"cover_media_id": string | null,
"created_at": string,
"deleted_at": string | null,
"excerpt": string | null,
"featured_rank": number | null,
"id": string,
"kind": Database["public"]['Enums']["work_kind"],
"lang": Database["public"]['Enums']["content_lang"],
"pdf_download_allowed": boolean,
"pdf_media_id": string | null,
"published_at": string | null,
"published_doc": Json | null,
"published_media_ids": (string)[],
"published_version": number | null,
"reading_direction": string,
"reading_minutes": number | null,
"scheduled_for": string | null,
"search_tsv": unknown,
"slug": string,
"status": Database["public"]['Enums']["work_status"],
"subtitle": string | null,
"title": string | null,
"translation_group": string | null,
"updated_at": string,
"word_count": number | null
            }
                          SetofOptions: {
        from: "*"
        to: "works"
        isOneToOne: true
        isSetofReturn: false
      } },
"restore_work_revision":
{ Args: { "p_expected_version": number,"p_revision_id": string,"p_work_id": string }; Returns: {
              "new_version": number,"outcome": string,"saved_at": string
            }[]
                           },
"revoke_work_access_grant":
{ Args: { "p_user_id": string,"p_work_id": string }; Returns: undefined
                           },
"revoke_work_access_key":
{ Args: { "p_work_id": string }; Returns: undefined
                           },
"save_manga_draft":
{ Args: { "p_expected_version": number,"p_manga_doc": Json,"p_section_id": string,"p_title": string }; Returns: {
              "new_version": number,"outcome": string,"saved_at": string
            }[]
                           },
"save_section_draft":
{ Args: { "p_doc": Json,"p_expected_version": number,"p_mode": string,"p_section_id": string,"p_title": string }; Returns: {
              "new_version": number,"outcome": string,"saved_at": string
            }[]
                           },
"save_work_draft":
{ Args: { "p_doc": Json,"p_expected_version": number,"p_mode": string,"p_title": string,"p_work_id": string }; Returns: {
              "new_version": number,"outcome": string,"saved_at": string
            }[]
                           },
"set_chapter_details":
{ Args: { "p_cover_media_id": string,"p_part_id": string,"p_section_id": string,"p_work_id": string }; Returns: undefined
                           },
"set_featured_works":
{ Args: { "p_work_ids": (string)[] }; Returns: number
                           },
"set_work_access_level":
{ Args: { "p_acknowledge_copies"?: boolean,"p_key"?: string,"p_level": Database["public"]['Enums']["access_level"],"p_work_id": string }; Returns: undefined
                           },
"set_work_completion":
{ Args: { "p_state": string,"p_work_id": string }; Returns: string
                           },
"set_work_media":
{ Args: { "p_media_id": string,"p_slot": string,"p_work_id": string }; Returns: string
                           },
"set_work_pdf_download":
{ Args: { "p_allowed": boolean,"p_work_id": string }; Returns: string
                           },
"set_work_reading_direction":
{ Args: { "p_direction": string,"p_work_id": string }; Returns: string
                           },
"set_work_unlock_paused":
{ Args: { "p_paused": boolean,"p_work_id": string }; Returns: undefined
                           },
"trash_section":
{ Args: { "p_section_id": string }; Returns: {
              "cover_media_id": string | null,
"created_at": string,
"deleted_at": string | null,
"id": string,
"part_id": string | null,
"position": number,
"published_at": string | null,
"published_doc": Json | null,
"published_manga_doc": Json | null,
"published_media_ids": (string)[],
"reading_minutes": number | null,
"slug": string,
"status": Database["public"]['Enums']["publish_state"],
"title": string | null,
"updated_at": string,
"work_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "work_sections"
        isOneToOne: true
        isSetofReturn: false
      } },
"trash_work":
{ Args: { "p_work_id": string }; Returns: {
              "access_level": Database["public"]['Enums']["access_level"],
"comments_enabled": boolean,
"completion": string | null,
"cover_media_id": string | null,
"created_at": string,
"deleted_at": string | null,
"excerpt": string | null,
"featured_rank": number | null,
"id": string,
"kind": Database["public"]['Enums']["work_kind"],
"lang": Database["public"]['Enums']["content_lang"],
"pdf_download_allowed": boolean,
"pdf_media_id": string | null,
"published_at": string | null,
"published_doc": Json | null,
"published_media_ids": (string)[],
"published_version": number | null,
"reading_direction": string,
"reading_minutes": number | null,
"scheduled_for": string | null,
"search_tsv": unknown,
"slug": string,
"status": Database["public"]['Enums']["work_status"],
"subtitle": string | null,
"title": string | null,
"translation_group": string | null,
"updated_at": string,
"word_count": number | null
            }
                          SetofOptions: {
        from: "*"
        to: "works"
        isOneToOne: true
        isSetofReturn: false
      } },
"unlink_translation":
{ Args: { "p_work": string }; Returns: undefined
                           },
"unpublish_collection":
{ Args: { "p_collection_id": string }; Returns: {
              "cover_media_id": string | null,
"created_at": string,
"description": string | null,
"id": string,
"kind": Database["public"]['Enums']["collection_kind"],
"lang": Database["public"]['Enums']["content_lang"],
"published_at": string | null,
"slug": string,
"status": Database["public"]['Enums']["publish_state"],
"title": string,
"updated_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "collections"
        isOneToOne: true
        isSetofReturn: false
      } },
"unpublish_section":
{ Args: { "p_section_id": string }; Returns: {
              "cover_media_id": string | null,
"created_at": string,
"deleted_at": string | null,
"id": string,
"part_id": string | null,
"position": number,
"published_at": string | null,
"published_doc": Json | null,
"published_manga_doc": Json | null,
"published_media_ids": (string)[],
"reading_minutes": number | null,
"slug": string,
"status": Database["public"]['Enums']["publish_state"],
"title": string | null,
"updated_at": string,
"work_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "work_sections"
        isOneToOne: true
        isSetofReturn: false
      } },
"unpublish_work":
{ Args: { "p_work_id": string }; Returns: {
              "access_level": Database["public"]['Enums']["access_level"],
"comments_enabled": boolean,
"completion": string | null,
"cover_media_id": string | null,
"created_at": string,
"deleted_at": string | null,
"excerpt": string | null,
"featured_rank": number | null,
"id": string,
"kind": Database["public"]['Enums']["work_kind"],
"lang": Database["public"]['Enums']["content_lang"],
"pdf_download_allowed": boolean,
"pdf_media_id": string | null,
"published_at": string | null,
"published_doc": Json | null,
"published_media_ids": (string)[],
"published_version": number | null,
"reading_direction": string,
"reading_minutes": number | null,
"scheduled_for": string | null,
"search_tsv": unknown,
"slug": string,
"status": Database["public"]['Enums']["work_status"],
"subtitle": string | null,
"title": string | null,
"translation_group": string | null,
"updated_at": string,
"word_count": number | null
            }
                          SetofOptions: {
        from: "*"
        to: "works"
        isOneToOne: true
        isSetofReturn: false
      } },
"work_access_state":
{ Args: { "p_work_id": string }; Returns: string
                           },
"work_figure_media":
{ Args: { "p_section_id"?: string,"p_work_id": string }; Returns: {
              "height": number,"id": string,"original_id": string,"width": number
            }[]
                           },
"work_reactions":
{ Args: { "p_after"?: (string)[],"p_kind"?: Database["public"]['Enums']["reaction_kind"],"p_work_id": string }; Returns: {
              "display_name": string,"has_picture": boolean,"kind": Database["public"]['Enums']["reaction_kind"],"ref": string
            }[]
                           },
"work_served_media":
{ Args: { "p_work_id": string }; Returns: {
              "alt_text_en": string,"alt_text_ne": string,"bytes": number,"download": boolean,"height": number,"id": string,"kind": Database["public"]['Enums']["media_kind"],"mime": string,"pages": number,"slot": string,"width": number
            }[]
                           }
          }
          Enums: {
            "access_level": "public"|"protected","app_role": "admin","collection_kind": "collection"|"series","comment_status": "pending"|"approved"|"hidden"|"spam","content_lang": "ne"|"en"|"mixed","media_kind": "image"|"pdf"|"html"|"svg"|"page_tree","media_role": "original"|"variant"|"page_tree","publish_state": "draft"|"published","reaction_kind": "loved"|"heartbreaking"|"thought_provoking"|"beautiful"|"emotional","work_kind": "poem"|"story"|"essay"|"manga"|"illustrated"|"pdf","work_status": "draft"|"scheduled"|"published"|"archived"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "access_level": ["public", "protected"],"app_role": ["admin"],"collection_kind": ["collection", "series"],"comment_status": ["pending", "approved", "hidden", "spam"],"content_lang": ["ne", "en", "mixed"],"media_kind": ["image", "pdf", "html", "svg", "page_tree"],"media_role": ["original", "variant", "page_tree"],"publish_state": ["draft", "published"],"reaction_kind": ["loved", "heartbreaking", "thought_provoking", "beautiful", "emotional"],"work_kind": ["poem", "story", "essay", "manga", "illustrated", "pdf"],"work_status": ["draft", "scheduled", "published", "archived"]
          }
        }
} as const
