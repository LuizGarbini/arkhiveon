export type Json =
	| string
	| number
	| boolean
	| null
	| { [key: string]: Json | undefined }
	| Json[];

export type Database = {
	// Allows to automatically instantiate createClient with right options
	// instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
	__InternalSupabase: {
		PostgrestVersion: "14.15";
	};
	public: {
		Tables: {
			ammo_consumptions: {
				Row: {
					campaign_id: string;
					character_id: string;
					consumption_id: string;
					created_at: string;
					inventory_entry_id: string;
					roll: Json | null;
					snapshot: Json;
					user_id: string;
				};
				Insert: {
					campaign_id: string;
					character_id: string;
					consumption_id: string;
					created_at?: string;
					inventory_entry_id: string;
					roll?: Json | null;
					snapshot: Json;
					user_id: string;
				};
				Update: {
					campaign_id?: string;
					character_id?: string;
					consumption_id?: string;
					created_at?: string;
					inventory_entry_id?: string;
					roll?: Json | null;
					snapshot?: Json;
					user_id?: string;
				};
				Relationships: [
					{
						foreignKeyName: "ammo_consumptions_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: false;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
					{
						foreignKeyName: "ammo_consumptions_character_id_fkey";
						columns: ["character_id"];
						isOneToOne: false;
						referencedRelation: "characters";
						referencedColumns: ["id"];
					},
				];
			};
			activity_log: {
				Row: {
					action: string;
					campaign_id: string;
					created_at: string;
					created_by: string;
					entity_id: string;
					entity_kind: string;
					entity_name: string;
					id: string;
					user_id: string;
				};
				Insert: {
					action: string;
					campaign_id: string;
					created_at?: string;
					created_by?: string;
					entity_id: string;
					entity_kind: string;
					entity_name?: string;
					id?: string;
					user_id?: string;
				};
				Update: {
					action?: string;
					campaign_id?: string;
					created_at?: string;
					created_by?: string;
					entity_id?: string;
					entity_kind?: string;
					entity_name?: string;
					id?: string;
					user_id?: string;
				};
				Relationships: [
					{
						foreignKeyName: "activity_log_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: false;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
				];
			};
			campaign_imports: {
				Row: {
					assets: Json;
					campaign_id: string;
					created_at: string;
					expected: Json;
					extras: Json;
					finished_at: string | null;
					id: string;
					owner_id: string;
					pack_sha256: string;
					status: string;
					title: string;
					updated_at: string;
					world_created: boolean;
					world_id: string;
					world_rows: string[];
				};
				Insert: {
					assets?: Json;
					campaign_id: string;
					created_at?: string;
					expected?: Json;
					extras?: Json;
					finished_at?: string | null;
					id: string;
					owner_id?: string;
					pack_sha256: string;
					status?: string;
					title: string;
					updated_at?: string;
					world_created: boolean;
					world_id: string;
					world_rows?: string[];
				};
				Update: {
					assets?: Json;
					campaign_id?: string;
					created_at?: string;
					expected?: Json;
					extras?: Json;
					finished_at?: string | null;
					id?: string;
					owner_id?: string;
					pack_sha256?: string;
					status?: string;
					title?: string;
					updated_at?: string;
					world_created?: boolean;
					world_id?: string;
					world_rows?: string[];
				};
				Relationships: [];
			};
			campaign_library_files: {
				Row: {
					campaign_id: string;
					content_type: string;
					created_at: string;
					id: string;
					r2_key: string;
					ready_at: string | null;
					size_bytes: number;
					status: string;
					title: string;
					uploaded_by: string | null;
				};
				Insert: {
					campaign_id: string;
					content_type?: string;
					created_at?: string;
					id?: string;
					r2_key: string;
					ready_at?: string | null;
					size_bytes: number;
					status?: string;
					title: string;
					uploaded_by?: string | null;
				};
				Update: {
					campaign_id?: string;
					content_type?: string;
					created_at?: string;
					id?: string;
					r2_key?: string;
					ready_at?: string | null;
					size_bytes?: number;
					status?: string;
					title?: string;
					uploaded_by?: string | null;
				};
				Relationships: [
					{
						foreignKeyName: "campaign_library_files_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: false;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
				];
			};
			campaign_library_form_values: {
				Row: {
					field_values: Json;
					file_id: string;
					updated_at: string;
					user_id: string;
				};
				Insert: {
					field_values?: Json;
					file_id: string;
					updated_at?: string;
					user_id?: string;
				};
				Update: {
					field_values?: Json;
					file_id?: string;
					updated_at?: string;
					user_id?: string;
				};
				Relationships: [
					{
						foreignKeyName: "campaign_library_form_values_file_id_fkey";
						columns: ["file_id"];
						isOneToOne: false;
						referencedRelation: "campaign_library_files";
						referencedColumns: ["id"];
					},
				];
			};
			campaign_library_pilot_campaigns: {
				Row: {
					campaign_id: string;
					created_at: string;
				};
				Insert: {
					campaign_id: string;
					created_at?: string;
				};
				Update: {
					campaign_id?: string;
					created_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "campaign_library_pilot_campaigns_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: true;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
				];
			};
			campaigns: {
				Row: {
					created_at: string;
					current_feed_session_id: string | null;
					data: Json;
					description: string;
					id: string;
					member_limit: number;
					name: string;
					owner_id: string;
					spotify_jam_link: string | null;
					system: string | null;
					updated_at: string;
					world_id: string;
				};
				Insert: {
					created_at?: string;
					current_feed_session_id?: string | null;
					data?: Json;
					description?: string;
					id?: string;
					member_limit?: number;
					name?: string;
					owner_id?: string;
					spotify_jam_link?: string | null;
					system?: string | null;
					updated_at?: string;
					world_id: string;
				};
				Update: {
					created_at?: string;
					current_feed_session_id?: string | null;
					data?: Json;
					description?: string;
					id?: string;
					member_limit?: number;
					name?: string;
					owner_id?: string;
					spotify_jam_link?: string | null;
					system?: string | null;
					updated_at?: string;
					world_id?: string;
				};
				Relationships: [
					{
						foreignKeyName: "campaigns_world_id_fkey";
						columns: ["world_id"];
						isOneToOne: false;
						referencedRelation: "worlds";
						referencedColumns: ["id"];
					},
				];
			};
			characters: {
				Row: {
					campaign_id: string;
					created_at: string;
					created_by: string;
					data: Json;
					id: string;
					name: string;
					system: string;
					updated_at: string;
					user_id: string;
				};
				Insert: {
					campaign_id: string;
					created_at?: string;
					created_by?: string;
					data?: Json;
					id?: string;
					name?: string;
					system?: string;
					updated_at?: string;
					user_id?: string;
				};
				Update: {
					campaign_id?: string;
					created_at?: string;
					created_by?: string;
					data?: Json;
					id?: string;
					name?: string;
					system?: string;
					updated_at?: string;
					user_id?: string;
				};
				Relationships: [
					{
						foreignKeyName: "characters_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: false;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
				];
			};
			custom_templates: {
				Row: {
					campaign_id: string | null;
					created_at: string | null;
					created_by: string;
					data: Json;
					description: string | null;
					id: string;
					name: string;
					updated_at: string | null;
					user_id: string;
				};
				Insert: {
					campaign_id?: string | null;
					created_at?: string | null;
					created_by?: string;
					data?: Json;
					description?: string | null;
					id: string;
					name: string;
					updated_at?: string | null;
					user_id?: string;
				};
				Update: {
					campaign_id?: string | null;
					created_at?: string | null;
					created_by?: string;
					data?: Json;
					description?: string | null;
					id?: string;
					name?: string;
					updated_at?: string | null;
					user_id?: string;
				};
				Relationships: [
					{
						foreignKeyName: "custom_templates_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: false;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
				];
			};
			faction_reputations: {
				Row: {
					campaign_id: string;
					created_at: string;
					faction_id: string;
					id: string;
					status: string;
					updated_at: string;
				};
				Insert: {
					campaign_id: string;
					created_at?: string;
					faction_id: string;
					id?: string;
					status?: string;
					updated_at?: string;
				};
				Update: {
					campaign_id?: string;
					created_at?: string;
					faction_id?: string;
					id?: string;
					status?: string;
					updated_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "faction_reputations_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: false;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
					{
						foreignKeyName: "faction_reputations_faction_id_fkey";
						columns: ["faction_id"];
						isOneToOne: false;
						referencedRelation: "factions";
						referencedColumns: ["id"];
					},
				];
			};
			factions: {
				Row: {
					alignment: string;
					created_at: string;
					data: Json;
					description: string;
					goals: string;
					id: string;
					image_url: string;
					influence: string;
					leader: string;
					name: string;
					seat: string;
					updated_at: string;
					world_id: string;
				};
				Insert: {
					alignment?: string;
					created_at?: string;
					data?: Json;
					description?: string;
					goals?: string;
					id?: string;
					image_url?: string;
					influence?: string;
					leader?: string;
					name?: string;
					seat?: string;
					updated_at?: string;
					world_id: string;
				};
				Update: {
					alignment?: string;
					created_at?: string;
					data?: Json;
					description?: string;
					goals?: string;
					id?: string;
					image_url?: string;
					influence?: string;
					leader?: string;
					name?: string;
					seat?: string;
					updated_at?: string;
					world_id?: string;
				};
				Relationships: [
					{
						foreignKeyName: "factions_world_id_fkey";
						columns: ["world_id"];
						isOneToOne: false;
						referencedRelation: "worlds";
						referencedColumns: ["id"];
					},
				];
			};
			feats: {
				Row: {
					ability_increase: string;
					category: string;
					created_at: string;
					description: string;
					id: string;
					is_homebrew: boolean;
					name: string;
					prerequisites: string;
					source: string;
					system: string;
					updated_at: string;
					user_id: string | null;
				};
				Insert: {
					ability_increase?: string;
					category?: string;
					created_at?: string;
					description?: string;
					id?: string;
					is_homebrew?: boolean;
					name: string;
					prerequisites?: string;
					source?: string;
					system?: string;
					updated_at?: string;
					user_id?: string | null;
				};
				Update: {
					ability_increase?: string;
					category?: string;
					created_at?: string;
					description?: string;
					id?: string;
					is_homebrew?: boolean;
					name?: string;
					prerequisites?: string;
					source?: string;
					system?: string;
					updated_at?: string;
					user_id?: string | null;
				};
				Relationships: [];
			};
			ia_mesa_pilot_campaigns: {
				Row: {
					campaign_id: string;
					created_at: string;
				};
				Insert: {
					campaign_id: string;
					created_at?: string;
				};
				Update: {
					campaign_id?: string;
					created_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "ia_mesa_pilot_campaigns_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: true;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
				];
			};
			image_assets: {
				Row: {
					campaign_id: string;
					created_at: string;
					created_by: string;
					height: number | null;
					id: string;
					is_private: boolean;
					visible_to_co_gms: boolean;
					visible_to_players: boolean;
					visible_user_ids?: string[];
					mime_type: string;
					name: string;
					size_bytes: number;
					storage_bucket: string;
					storage_key: string | null;
					updated_at: string;
					url: string;
					width: number | null;
					world_id: string | null;
				};
				Insert: {
					campaign_id: string;
					created_at?: string;
					created_by?: string;
					height?: number | null;
					id?: string;
					is_private?: boolean;
					visible_to_co_gms?: boolean;
					visible_to_players?: boolean;
					visible_user_ids?: string[];
					mime_type?: string;
					name?: string;
					size_bytes?: number;
					storage_bucket?: string;
					storage_key?: string | null;
					updated_at?: string;
					url: string;
					width?: number | null;
					world_id?: string | null;
				};
				Update: {
					campaign_id?: string;
					created_at?: string;
					created_by?: string;
					height?: number | null;
					id?: string;
					is_private?: boolean;
					visible_to_co_gms?: boolean;
					visible_to_players?: boolean;
					visible_user_ids?: string[];
					mime_type?: string;
					name?: string;
					size_bytes?: number;
					storage_bucket?: string;
					storage_key?: string | null;
					updated_at?: string;
					url?: string;
					width?: number | null;
					world_id?: string | null;
				};
				Relationships: [
					{
						foreignKeyName: "image_assets_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: false;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
					{
						foreignKeyName: "image_assets_world_id_fkey";
						columns: ["world_id"];
						isOneToOne: false;
						referencedRelation: "worlds";
						referencedColumns: ["id"];
					},
				];
			};
			invites: {
				Row: {
					campaign_id: string;
					created_at: string;
					email: string;
					id: string;
					invited_by: string;
					role: string;
					status: string;
				};
				Insert: {
					campaign_id: string;
					created_at?: string;
					email: string;
					id?: string;
					invited_by: string;
					role?: string;
					status?: string;
				};
				Update: {
					campaign_id?: string;
					created_at?: string;
					email?: string;
					id?: string;
					invited_by?: string;
					role?: string;
					status?: string;
				};
				Relationships: [
					{
						foreignKeyName: "invites_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: false;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
				];
			};
			items: {
				Row: {
					campaign_id: string;
					campaign_ids: string[];
					created_at: string;
					created_by: string;
					data: Json;
					id: string;
					item_type: string;
					name: string;
					publication_scope: string;
					rarity: string;
					updated_at: string;
					user_id: string;
					visibility: string;
					world_id: string;
				};
				Insert: {
					campaign_id: string;
					campaign_ids?: string[];
					created_at?: string;
					created_by?: string;
					data?: Json;
					id?: string;
					item_type?: string;
					name?: string;
					publication_scope?: string;
					rarity?: string;
					updated_at?: string;
					user_id?: string;
					visibility?: string;
					world_id: string;
				};
				Update: {
					campaign_id?: string;
					campaign_ids?: string[];
					created_at?: string;
					created_by?: string;
					data?: Json;
					id?: string;
					item_type?: string;
					name?: string;
					publication_scope?: string;
					rarity?: string;
					updated_at?: string;
					user_id?: string;
					visibility?: string;
					world_id?: string;
				};
				Relationships: [
					{
						foreignKeyName: "items_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: false;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
					{
						foreignKeyName: "items_world_id_fkey";
						columns: ["world_id"];
						isOneToOne: false;
						referencedRelation: "worlds";
						referencedColumns: ["id"];
					},
				];
			};
			locations: {
				Row: {
					campaign_id: string;
					campaign_ids: string[];
					created_at: string;
					created_by: string;
					data: Json;
					id: string;
					location_type: string;
					name: string;
					publication_scope: string;
					region: string;
					updated_at: string;
					user_id: string;
					visibility: string;
					world_id: string;
				};
				Insert: {
					campaign_id: string;
					campaign_ids?: string[];
					created_at?: string;
					created_by?: string;
					data?: Json;
					id?: string;
					location_type?: string;
					name?: string;
					publication_scope?: string;
					region?: string;
					updated_at?: string;
					user_id?: string;
					visibility?: string;
					world_id: string;
				};
				Update: {
					campaign_id?: string;
					campaign_ids?: string[];
					created_at?: string;
					created_by?: string;
					data?: Json;
					id?: string;
					location_type?: string;
					name?: string;
					publication_scope?: string;
					region?: string;
					updated_at?: string;
					user_id?: string;
					visibility?: string;
					world_id?: string;
				};
				Relationships: [
					{
						foreignKeyName: "locations_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: false;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
					{
						foreignKeyName: "locations_world_id_fkey";
						columns: ["world_id"];
						isOneToOne: false;
						referencedRelation: "worlds";
						referencedColumns: ["id"];
					},
				];
			};
			lores: {
				Row: {
					campaign_id: string;
					campaign_ids: string[];
					category: string;
					created_at: string;
					created_by: string;
					data: Json;
					id: string;
					importance: string;
					is_secret: boolean;
					publication_scope: string;
					title: string;
					updated_at: string;
					user_id: string;
					visibility: string;
					world_id: string;
				};
				Insert: {
					campaign_id: string;
					campaign_ids?: string[];
					category?: string;
					created_at?: string;
					created_by?: string;
					data?: Json;
					id?: string;
					importance?: string;
					is_secret?: boolean;
					publication_scope?: string;
					title?: string;
					updated_at?: string;
					user_id?: string;
					visibility?: string;
					world_id: string;
				};
				Update: {
					campaign_id?: string;
					campaign_ids?: string[];
					category?: string;
					created_at?: string;
					created_by?: string;
					data?: Json;
					id?: string;
					importance?: string;
					is_secret?: boolean;
					publication_scope?: string;
					title?: string;
					updated_at?: string;
					user_id?: string;
					visibility?: string;
					world_id?: string;
				};
				Relationships: [
					{
						foreignKeyName: "lores_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: false;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
					{
						foreignKeyName: "lores_world_id_fkey";
						columns: ["world_id"];
						isOneToOne: false;
						referencedRelation: "worlds";
						referencedColumns: ["id"];
					},
				];
			};
			memberships: {
				Row: {
					campaign_id: string;
					created_at: string;
					id: string;
					role: string;
					user_id: string;
				};
				Insert: {
					campaign_id: string;
					created_at?: string;
					id?: string;
					role?: string;
					user_id: string;
				};
				Update: {
					campaign_id?: string;
					created_at?: string;
					id?: string;
					role?: string;
					user_id?: string;
				};
				Relationships: [
					{
						foreignKeyName: "memberships_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: false;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
				];
			};
			news_comments: {
				Row: {
					author_id: string | null;
					body: string;
					created_at: string;
					id: string;
					news_id: string;
					parent_id: string | null;
					updated_at: string;
				};
				Insert: {
					author_id?: string | null;
					body?: string;
					created_at?: string;
					id?: string;
					news_id: string;
					parent_id?: string | null;
					updated_at?: string;
				};
				Update: {
					author_id?: string | null;
					body?: string;
					created_at?: string;
					id?: string;
					news_id?: string;
					parent_id?: string | null;
					updated_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "news_comments_news_id_fkey";
						columns: ["news_id"];
						isOneToOne: false;
						referencedRelation: "world_news";
						referencedColumns: ["id"];
					},
					{
						foreignKeyName: "news_comments_parent_id_fkey";
						columns: ["parent_id"];
						isOneToOne: false;
						referencedRelation: "news_comments";
						referencedColumns: ["id"];
					},
				];
			};
			npcs: {
				Row: {
					campaign_id: string;
					campaign_ids: string[];
					created_at: string;
					created_by: string;
					data: Json;
					id: string;
					importance: string;
					name: string;
					publication_scope: string;
					updated_at: string;
					user_id: string;
					visibility: string;
					world_id: string;
				};
				Insert: {
					campaign_id: string;
					campaign_ids?: string[];
					created_at?: string;
					created_by?: string;
					data?: Json;
					id?: string;
					importance?: string;
					name?: string;
					publication_scope?: string;
					updated_at?: string;
					user_id?: string;
					visibility?: string;
					world_id: string;
				};
				Update: {
					campaign_id?: string;
					campaign_ids?: string[];
					created_at?: string;
					created_by?: string;
					data?: Json;
					id?: string;
					importance?: string;
					name?: string;
					publication_scope?: string;
					updated_at?: string;
					user_id?: string;
					visibility?: string;
					world_id?: string;
				};
				Relationships: [
					{
						foreignKeyName: "npcs_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: false;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
					{
						foreignKeyName: "npcs_world_id_fkey";
						columns: ["world_id"];
						isOneToOne: false;
						referencedRelation: "worlds";
						referencedColumns: ["id"];
					},
				];
			};
			campaign_loot: {
				Row: {
					campaign_id: string;
					created_at: string;
					created_by: string | null;
					data: Json;
					id: string;
					updated_at: string;
				};
				Insert: {
					campaign_id: string;
					created_at?: string;
					created_by?: string | null;
					data?: Json;
					id?: string;
					updated_at?: string;
				};
				Update: {
					campaign_id?: string;
					created_at?: string;
					created_by?: string | null;
					data?: Json;
					id?: string;
					updated_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "campaign_loot_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: false;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
				];
			};
			campaign_quests: {
				Row: {
					campaign_id: string;
					created_at: string;
					created_by: string | null;
					data: Json;
					id: string;
					updated_at: string;
				};
				Insert: {
					campaign_id: string;
					created_at?: string;
					created_by?: string | null;
					data?: Json;
					id?: string;
					updated_at?: string;
				};
				Update: {
					campaign_id?: string;
					created_at?: string;
					created_by?: string | null;
					data?: Json;
					id?: string;
					updated_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "campaign_quests_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: false;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
				];
			};
			session_dm_notes: {
				Row: {
					notes: string;
					session_id: string;
					updated_at: string;
				};
				Insert: {
					notes: string;
					session_id: string;
					updated_at?: string;
				};
				Update: {
					notes?: string;
					session_id?: string;
					updated_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "session_dm_notes_session_id_fkey";
						columns: ["session_id"];
						isOneToOne: true;
						referencedRelation: "sessions";
						referencedColumns: ["id"];
					},
				];
			};
			sessions: {
				Row: {
					campaign_id: string;
					created_at: string;
					created_by: string;
					data: Json;
					id: string;
					session_date: string;
					session_number: number;
					title: string;
					updated_at: string;
					user_id: string;
				};
				Insert: {
					campaign_id: string;
					created_at?: string;
					created_by?: string;
					data?: Json;
					id?: string;
					session_date?: string;
					session_number?: number;
					title?: string;
					updated_at?: string;
					user_id?: string;
				};
				Update: {
					campaign_id?: string;
					created_at?: string;
					created_by?: string;
					data?: Json;
					id?: string;
					session_date?: string;
					session_number?: number;
					title?: string;
					updated_at?: string;
					user_id?: string;
				};
				Relationships: [
					{
						foreignKeyName: "sessions_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: false;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
				];
			};
			spells: {
				Row: {
					casting_time: string;
					catalog_key: string | null;
					components: string;
					created_at: string;
					description: string;
					duration: string;
					id: string;
					is_homebrew: boolean;
					level: number;
					name: string;
					range: string;
					school: string;
					system: string;
					updated_at: string;
					user_id: string | null;
				};
				Insert: {
					casting_time?: string;
					catalog_key?: string | null;
					components?: string;
					created_at?: string;
					description?: string;
					duration?: string;
					id?: string;
					is_homebrew?: boolean;
					level?: number;
					name: string;
					range?: string;
					school?: string;
					system?: string;
					updated_at?: string;
					user_id?: string | null;
				};
				Update: {
					casting_time?: string;
					catalog_key?: string | null;
					components?: string;
					created_at?: string;
					description?: string;
					duration?: string;
					id?: string;
					is_homebrew?: boolean;
					level?: number;
					name?: string;
					range?: string;
					school?: string;
					system?: string;
					updated_at?: string;
					user_id?: string | null;
				};
				Relationships: [];
			};
			storage_objects: {
				Row: {
					bucket: string;
					campaign_id: string | null;
					created_at: string;
					id: string;
					kind: string;
					owner_id: string;
					r2_key: string;
					ready_at: string | null;
					size_bytes: number;
					status: string;
					uploaded_by: string | null;
				};
				Insert: {
					bucket: string;
					campaign_id?: string | null;
					created_at?: string;
					id?: string;
					kind: string;
					owner_id: string;
					r2_key: string;
					ready_at?: string | null;
					size_bytes: number;
					status?: string;
					uploaded_by?: string | null;
				};
				Update: {
					bucket?: string;
					campaign_id?: string | null;
					created_at?: string;
					id?: string;
					kind?: string;
					owner_id?: string;
					r2_key?: string;
					ready_at?: string | null;
					size_bytes?: number;
					status?: string;
					uploaded_by?: string | null;
				};
				Relationships: [
					{
						foreignKeyName: "storage_objects_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: false;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
				];
			};
			user_plans: {
				Row: {
					created_at: string;
					current_period_end: string | null;
					over_limit_since: string | null;
					stripe_customer_id: string | null;
					stripe_subscription_id: string | null;
					subscription_status: string | null;
					last_upload_time: string | null;
					plan: string;
					storage_used_bytes: number;
					updated_at: string;
					user_id: string;
				};
				Insert: {
					created_at?: string;
					current_period_end?: string | null;
					over_limit_since?: string | null;
					stripe_customer_id?: string | null;
					stripe_subscription_id?: string | null;
					subscription_status?: string | null;
					last_upload_time?: string | null;
					plan?: string;
					storage_used_bytes?: number;
					updated_at?: string;
					user_id?: string;
				};
				Update: {
					created_at?: string;
					current_period_end?: string | null;
					over_limit_since?: string | null;
					stripe_customer_id?: string | null;
					stripe_subscription_id?: string | null;
					subscription_status?: string | null;
					last_upload_time?: string | null;
					plan?: string;
					storage_used_bytes?: number;
					updated_at?: string;
					user_id?: string;
				};
				Relationships: [];
			};
			vtt_combatants: {
				Row: {
					created_at: string;
					dex: number | null;
					id: string;
					initiative: number | null;
					scene_id: string;
					sort_key: number;
					token_id: string;
					updated_at: string;
				};
				Insert: {
					created_at?: string;
					dex?: number | null;
					id?: string;
					initiative?: number | null;
					scene_id: string;
					sort_key: number;
					token_id: string;
					updated_at?: string;
				};
				Update: {
					created_at?: string;
					dex?: number | null;
					id?: string;
					initiative?: number | null;
					scene_id?: string;
					sort_key?: number;
					token_id?: string;
					updated_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "vtt_combatants_scene_id_fkey";
						columns: ["scene_id"];
						isOneToOne: false;
						referencedRelation: "vtt_scenes";
						referencedColumns: ["id"];
					},
					{
						foreignKeyName: "vtt_combatants_token_id_fkey";
						columns: ["token_id"];
						isOneToOne: false;
						referencedRelation: "vtt_tokens";
						referencedColumns: ["id"];
					},
				];
			};
			vtt_fog_states: {
				Row: {
					created_at: string;
					id: string;
					revealed_paths: Json;
					scene_id: string;
					updated_at: string;
				};
				Insert: {
					created_at?: string;
					id?: string;
					revealed_paths?: Json;
					scene_id: string;
					updated_at?: string;
				};
				Update: {
					created_at?: string;
					id?: string;
					revealed_paths?: Json;
					scene_id?: string;
					updated_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "vtt_fog_states_scene_id_fkey";
						columns: ["scene_id"];
						isOneToOne: true;
						referencedRelation: "vtt_scenes";
						referencedColumns: ["id"];
					},
				];
			};
			vtt_notes: {
				Row: {
					author_id: string;
					body: string;
					campaign_id: string;
					created_at: string;
					id: string;
					title: string;
					updated_at: string;
				};
				Insert: {
					author_id?: string;
					body?: string;
					campaign_id: string;
					created_at?: string;
					id?: string;
					title?: string;
					updated_at?: string;
				};
				Update: {
					author_id?: string;
					body?: string;
					campaign_id?: string;
					created_at?: string;
					id?: string;
					title?: string;
					updated_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "vtt_notes_author_id_fkey";
						columns: ["author_id"];
						isOneToOne: false;
						referencedRelation: "users";
						referencedColumns: ["id"];
					},
					{
						foreignKeyName: "vtt_notes_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: false;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
				];
			};
			vtt_scene_folders: {
				Row: {
					campaign_id: string;
					created_at: string;
					id: string;
					name: string;
					order_index: number;
					updated_at: string;
				};
				Insert: {
					campaign_id: string;
					created_at?: string;
					id?: string;
					name: string;
					order_index?: number;
					updated_at?: string;
				};
				Update: {
					campaign_id?: string;
					created_at?: string;
					id?: string;
					name?: string;
					order_index?: number;
					updated_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "vtt_scene_folders_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: false;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
				];
			};
			vtt_scenes: {
				Row: {
					ambience_preset: string | null;
					combat_ambience_preset: string | null;
					arrival_text: string | null;
					arrival_x_ratio: number | null;
					arrival_y_ratio: number | null;
					studio_entry_x_ratio: number | null;
					studio_entry_y_ratio: number | null;
					campaign_id: string;
					folder_id: string | null;
					combat_id: string | null;
					combat_round: number | null;
					combat_turn_id: string | null;
					created_at: string;
					fog_enabled: boolean;
					fog_exploration: boolean;
					light_level: string;
					grid_color: string;
					grid_offset_x: number;
					grid_offset_y: number;
					grid_opacity: number;
					grid_scale_distance: number;
					grid_scale_unit: string;
					grid_size: number;
					grid_type: string;
					height: number;
					id: string;
					is_active: boolean;
					map_image_url: string | null;
					studio_environment: string | null;
					studio_crypt_floor: Json | null;
					studio_furniture: Json | null;
					studio_surface_effects: Json | null;
					studio_water: Json | null;
					map_scale: number;
					name: string;
					order_index: number;
					updated_at: string;
					width: number;
				};
				Insert: {
					ambience_preset?: string | null;
					combat_ambience_preset?: string | null;
					arrival_text?: string | null;
					arrival_x_ratio?: number | null;
					arrival_y_ratio?: number | null;
					studio_entry_x_ratio?: number | null;
					studio_entry_y_ratio?: number | null;
					campaign_id: string;
					folder_id?: string | null;
					combat_id?: string | null;
					combat_round?: number | null;
					combat_turn_id?: string | null;
					created_at?: string;
					fog_enabled?: boolean;
					fog_exploration?: boolean;
					light_level?: string;
					grid_color?: string;
					grid_offset_x?: number;
					grid_offset_y?: number;
					grid_opacity?: number;
					grid_scale_distance?: number;
					grid_scale_unit?: string;
					grid_size?: number;
					grid_type?: string;
					height?: number;
					id?: string;
					is_active?: boolean;
					map_image_url?: string | null;
					studio_environment?: string | null;
					studio_crypt_floor?: Json | null;
					studio_furniture?: Json | null;
					studio_surface_effects?: Json | null;
					studio_water?: Json | null;
					map_scale?: number;
					name?: string;
					order_index?: number;
					updated_at?: string;
					width?: number;
				};
				Update: {
					ambience_preset?: string | null;
					combat_ambience_preset?: string | null;
					arrival_text?: string | null;
					arrival_x_ratio?: number | null;
					arrival_y_ratio?: number | null;
					studio_entry_x_ratio?: number | null;
					studio_entry_y_ratio?: number | null;
					campaign_id?: string;
					folder_id?: string | null;
					combat_id?: string | null;
					combat_round?: number | null;
					combat_turn_id?: string | null;
					created_at?: string;
					fog_enabled?: boolean;
					fog_exploration?: boolean;
					light_level?: string;
					grid_color?: string;
					grid_offset_x?: number;
					grid_offset_y?: number;
					grid_opacity?: number;
					grid_scale_distance?: number;
					grid_scale_unit?: string;
					grid_size?: number;
					grid_type?: string;
					height?: number;
					id?: string;
					is_active?: boolean;
					map_image_url?: string | null;
					studio_environment?: string | null;
					studio_crypt_floor?: Json | null;
					studio_furniture?: Json | null;
					studio_surface_effects?: Json | null;
					studio_water?: Json | null;
					map_scale?: number;
					name?: string;
					order_index?: number;
					updated_at?: string;
					width?: number;
				};
				Relationships: [
					{
						foreignKeyName: "vtt_scenes_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: false;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
					{
						foreignKeyName: "vtt_scenes_folder_id_fkey";
						columns: ["folder_id"];
						isOneToOne: false;
						referencedRelation: "vtt_scene_folders";
						referencedColumns: ["id"];
					},
				];
			};
			vtt_token_size_presets: {
				Row: {
					campaign_id: string;
					colossal: number;
					gargantuan: number;
					huge: number;
					large: number;
					medium: number;
					small: number;
					tiny: number;
				};
				Insert: {
					campaign_id: string;
					colossal: number;
					gargantuan: number;
					huge: number;
					large: number;
					medium: number;
					small: number;
					tiny: number;
				};
				Update: {
					campaign_id?: string;
					colossal?: number;
					gargantuan?: number;
					huge?: number;
					large?: number;
					medium?: number;
					small?: number;
					tiny?: number;
				};
				Relationships: [
					{
						foreignKeyName: "vtt_token_size_presets_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: true;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
				];
			};
			vtt_spell_events: {
				Row: {
					id: string;
					scene_id: string;
					caster_token_id: string;
					target_token_ids: string[];
					spell_key: string | null;
					slot_level: number | null;
					created_at: string;
				};
				Insert: never;
				Update: never;
				Relationships: [];
			};
			vtt_token_sheets: {
				Row: {
					token_id: string;
					scene_id: string;
					data: Json;
					updated_at: string;
				};
				Insert: {
					token_id: string;
					scene_id: string;
					data: Json;
					updated_at?: string;
				};
				Update: { data?: Json; updated_at?: string };
				Relationships: [];
			};
			vtt_tokens: {
				Row: {
					has_independent_sheet?: boolean;
					auras: Json;
					avatar_url: string | null;
					miniature_style: string | null;
					character_id: string | null;
					conditions: Json;
					controlled_by: Json;
					created_at: string;
					elevation: number;
					hp_current: number | null;
					hp_max: number | null;
					temp_hp: number | null;
					placed_by: string | null;
					id: string;
					is_hidden: boolean;
					is_locked: boolean;
					layer: string;
					name: string;
					npc_id: string | null;
					rotation: number;
					scene_id: string;
					size_cells: number;
					updated_at: string;
					vision_range: number;
					x: number;
					y: number;
				};
				Insert: {
					has_independent_sheet?: boolean;
					auras?: Json;
					avatar_url?: string | null;
					miniature_style?: string | null;
					character_id?: string | null;
					conditions?: Json;
					controlled_by?: Json;
					created_at?: string;
					elevation?: number;
					hp_current?: number | null;
					hp_max?: number | null;
					temp_hp?: number | null;
					placed_by?: string | null;
					id?: string;
					is_hidden?: boolean;
					is_locked?: boolean;
					layer?: string;
					name?: string;
					npc_id?: string | null;
					rotation?: number;
					scene_id: string;
					size_cells?: number;
					updated_at?: string;
					vision_range?: number;
					x?: number;
					y?: number;
				};
				Update: {
					has_independent_sheet?: boolean;
					auras?: Json;
					avatar_url?: string | null;
					miniature_style?: string | null;
					character_id?: string | null;
					conditions?: Json;
					controlled_by?: Json;
					created_at?: string;
					elevation?: number;
					hp_current?: number | null;
					hp_max?: number | null;
					temp_hp?: number | null;
					placed_by?: string | null;
					id?: string;
					is_hidden?: boolean;
					is_locked?: boolean;
					layer?: string;
					name?: string;
					npc_id?: string | null;
					rotation?: number;
					scene_id?: string;
					size_cells?: number;
					updated_at?: string;
					vision_range?: number;
					x?: number;
					y?: number;
				};
				Relationships: [
					{
						foreignKeyName: "vtt_tokens_character_id_fkey";
						columns: ["character_id"];
						isOneToOne: false;
						referencedRelation: "characters";
						referencedColumns: ["id"];
					},
					{
						foreignKeyName: "vtt_tokens_npc_id_fkey";
						columns: ["npc_id"];
						isOneToOne: false;
						referencedRelation: "npcs";
						referencedColumns: ["id"];
					},
					{
						foreignKeyName: "vtt_tokens_scene_id_fkey";
						columns: ["scene_id"];
						isOneToOne: false;
						referencedRelation: "vtt_scenes";
						referencedColumns: ["id"];
					},
				];
			};
			vtt_token_moves: {
				Row: {
					author_id: string;
					author_name: string | null;
					created_at: string;
					distance: number;
					from_x: number;
					from_y: number;
					id: string;
					kind: string;
					combat_id: string | null;
					round: number | null;
					scene_id: string;
					to_x: number;
					to_y: number;
					token_id: string;
					token_name: string;
					unit: string;
				};
				Insert: {
					author_id?: string;
					author_name?: string | null;
					created_at?: string;
					distance?: number;
					from_x: number;
					from_y: number;
					id?: string;
					kind?: string;
					combat_id?: string | null;
					round?: number | null;
					scene_id: string;
					to_x: number;
					to_y: number;
					token_id: string;
					token_name: string;
					unit?: string;
				};
				Update: {
					author_id?: string;
					author_name?: string | null;
					created_at?: string;
					distance?: number;
					from_x?: number;
					from_y?: number;
					id?: string;
					kind?: string;
					combat_id?: string | null;
					round?: number | null;
					scene_id?: string;
					to_x?: number;
					to_y?: number;
					token_id?: string;
					token_name?: string;
					unit?: string;
				};
				Relationships: [
					{
						foreignKeyName: "vtt_token_moves_author_id_fkey";
						columns: ["author_id"];
						isOneToOne: false;
						referencedRelation: "users";
						referencedColumns: ["id"];
					},
					{
						foreignKeyName: "vtt_token_moves_scene_id_fkey";
						columns: ["scene_id"];
						isOneToOne: false;
						referencedRelation: "vtt_scenes";
						referencedColumns: ["id"];
					},
				];
			};
			vtt_passage_requests: {
				Row: {
					id: string;
					scene_id: string;
					passage_id: string;
					requester_id: string;
					requested_at: string;
				};
				Insert: {
					id?: string;
					scene_id: string;
					passage_id: string;
					requester_id: string;
					requested_at?: string;
				};
				Update: {
					id?: string;
					scene_id?: string;
					passage_id?: string;
					requester_id?: string;
					requested_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "vtt_passage_requests_scene_id_fkey";
						columns: ["scene_id"];
						isOneToOne: false;
						referencedRelation: "vtt_scenes";
						referencedColumns: ["id"];
					},
					{
						foreignKeyName: "vtt_passage_requests_passage_id_fkey";
						columns: ["passage_id"];
						isOneToOne: false;
						referencedRelation: "vtt_scene_passages";
						referencedColumns: ["id"];
					},
				];
			};
			vtt_second_gms: {
				Row: { campaign_id: string; user_id: string | null };
				Insert: { campaign_id: string; user_id?: string | null };
				Update: { campaign_id?: string; user_id?: string | null };
				Relationships: [
					{
						foreignKeyName: "vtt_second_gms_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: true;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
				];
			};
			vtt_scene_passages: {
				Row: {
					id: string;
					scene_id: string;
					destination_scene_id: string;
					label: string;
					player_visible: boolean;
					x_ratio: number;
					y_ratio: number;
				};
				Insert: {
					id?: string;
					scene_id: string;
					destination_scene_id: string;
					label: string;
					player_visible?: boolean;
					x_ratio: number;
					y_ratio: number;
				};
				Update: {
					destination_scene_id?: string;
					label?: string;
					player_visible?: boolean;
				};
				Relationships: [
					{
						foreignKeyName: "vtt_scene_passages_scene_id_fkey";
						columns: ["scene_id"];
						isOneToOne: false;
						referencedRelation: "vtt_scenes";
						referencedColumns: ["id"];
					},
					{
						foreignKeyName: "vtt_scene_passages_destination_scene_id_fkey";
						columns: ["destination_scene_id"];
						isOneToOne: false;
						referencedRelation: "vtt_scenes";
						referencedColumns: ["id"];
					},
				];
			};
			vtt_scene_discoveries: {
				Row: {
					body: string;
					created_at: string;
					difficulty: number;
					entity_links: Json;
					kind: string;
					reward_item_id: string | null;
					reward_name: string | null;
					reward_quantity: number;
					trap_consequence: string | null;
					trap_damage: number | null;
					hint: string;
					id: string;
					label: string;
					radius_cells: number;
					scene_id: string;
					shared_letter: Json | null;
					skill: string;
					title: string;
					x_ratio: number;
					y_ratio: number;
				};
				Insert: {
					body: string;
					created_at?: string;
					difficulty: number;
					entity_links?: Json;
					kind?: string;
					reward_item_id?: string | null;
					reward_name?: string | null;
					reward_quantity?: number;
					trap_consequence?: string | null;
					trap_damage?: number | null;
					hint?: string;
					id?: string;
					label: string;
					radius_cells?: number;
					scene_id: string;
					shared_letter?: Json | null;
					skill: string;
					title: string;
					x_ratio: number;
					y_ratio: number;
				};
				Update: {
					body?: string;
					created_at?: string;
					difficulty?: number;
					entity_links?: Json;
					kind?: string;
					reward_item_id?: string | null;
					reward_name?: string | null;
					reward_quantity?: number;
					trap_consequence?: string | null;
					trap_damage?: number | null;
					hint?: string;
					id?: string;
					label?: string;
					radius_cells?: number;
					scene_id?: string;
					shared_letter?: Json | null;
					skill?: string;
					title?: string;
					x_ratio?: number;
					y_ratio?: number;
				};
				Relationships: [
					{
						foreignKeyName: "vtt_scene_discoveries_scene_id_fkey";
						columns: ["scene_id"];
						isOneToOne: false;
						referencedRelation: "vtt_scenes";
						referencedColumns: ["id"];
					},
				];
			};
			vtt_campaign_letter_revisions: {
				Row: { id: string; campaign_id: string; revision: number };
				Insert: { id?: string; campaign_id: string; revision?: number };
				Update: { id?: string; campaign_id?: string; revision?: number };
				Relationships: [
					{
						foreignKeyName: "vtt_campaign_letter_revisions_campaign_id_fkey";
						columns: ["campaign_id"];
						isOneToOne: true;
						referencedRelation: "campaigns";
						referencedColumns: ["id"];
					},
				];
			};
			vtt_scene_discovery_revisions: {
				Row: {
					revision: number;
					scene_id: string;
				};
				Insert: {
					revision?: number;
					scene_id: string;
				};
				Update: {
					revision?: number;
					scene_id?: string;
				};
				Relationships: [
					{
						foreignKeyName: "vtt_scene_discovery_revisions_scene_id_fkey";
						columns: ["scene_id"];
						isOneToOne: true;
						referencedRelation: "vtt_scenes";
						referencedColumns: ["id"];
					},
				];
			};
			vtt_scene_discovery_activity_revisions: {
				Row: { id: string; scene_id: string; revision: number };
				Insert: { id?: string; scene_id: string; revision?: number };
				Update: { id?: string; scene_id?: string; revision?: number };
				Relationships: [
					{
						foreignKeyName: "vtt_scene_discovery_activity_revisions_scene_id_fkey";
						columns: ["scene_id"];
						isOneToOne: true;
						referencedRelation: "vtt_scenes";
						referencedColumns: ["id"];
					},
				];
			};
			vtt_discovery_attempts: {
				Row: {
					actor_name: string | null;
					attempted_at: string | null;
					scene_id: string | null;
					die: number | null;
					discovery_id: string;
					found: boolean;
					triggered_body: string | null;
					trap_damage: number | null;
					trap_damage_applied: boolean;
					reward_claimed: boolean;
					total: number;
					user_id: string;
				};
				Insert: {
					actor_name?: string | null;
					attempted_at?: string | null;
					scene_id?: string | null;
					die?: number | null;
					discovery_id: string;
					found: boolean;
					triggered_body?: string | null;
					trap_damage?: number | null;
					trap_damage_applied?: boolean;
					reward_claimed?: boolean;
					total: number;
					user_id: string;
				};
				Update: {
					actor_name?: string | null;
					attempted_at?: string | null;
					scene_id?: string | null;
					die?: number | null;
					discovery_id?: string;
					found?: boolean;
					triggered_body?: string | null;
					trap_damage?: number | null;
					trap_damage_applied?: boolean;
					reward_claimed?: boolean;
					total?: number;
					user_id?: string;
				};
				Relationships: [
					{
						foreignKeyName: "vtt_discovery_attempts_scene_id_fkey";
						columns: ["scene_id"];
						isOneToOne: false;
						referencedRelation: "vtt_scenes";
						referencedColumns: ["id"];
					},
					{
						foreignKeyName: "vtt_discovery_attempts_discovery_id_fkey";
						columns: ["discovery_id"];
						isOneToOne: false;
						referencedRelation: "vtt_scene_discoveries";
						referencedColumns: ["id"];
					},
				];
			};
			vtt_light_zones: {
				Row: {
					created_at: string;
					created_by: string | null;
					geometry: Json;
					id: string;
					level: string;
					scene_id: string;
					shape: string;
					updated_at: string;
				};
				Insert: {
					created_at?: string;
					created_by?: string | null;
					geometry: Json;
					id?: string;
					level: string;
					scene_id: string;
					shape: string;
					updated_at?: string;
				};
				Update: {
					created_at?: string;
					created_by?: string | null;
					geometry?: Json;
					id?: string;
					level?: string;
					scene_id?: string;
					shape?: string;
					updated_at?: string;
				};
				Relationships: [
					{
						foreignKeyName: "vtt_light_zones_scene_id_fkey";
						columns: ["scene_id"];
						isOneToOne: false;
						referencedRelation: "vtt_scenes";
						referencedColumns: ["id"];
					},
				];
			};
			vtt_walls: {
				Row: {
					created_at: string;
					created_by: string | null;
					id: string;
					is_open: boolean;
					kind: string;
					scene_id: string;
					updated_at: string;
					x1: number;
					x2: number;
					y1: number;
					y2: number;
				};
				Insert: {
					created_at?: string;
					created_by?: string | null;
					id?: string;
					is_open?: boolean;
					kind?: string;
					scene_id: string;
					updated_at?: string;
					x1: number;
					x2: number;
					y1: number;
					y2: number;
				};
				Update: {
					created_at?: string;
					created_by?: string | null;
					id?: string;
					is_open?: boolean;
					kind?: string;
					scene_id?: string;
					updated_at?: string;
					x1?: number;
					x2?: number;
					y1?: number;
					y2?: number;
				};
				Relationships: [
					{
						foreignKeyName: "vtt_walls_scene_id_fkey";
						columns: ["scene_id"];
						isOneToOne: false;
						referencedRelation: "vtt_scenes";
						referencedColumns: ["id"];
					},
				];
			};
			world_news: {
				Row: {
					audience: string;
					author_id: string | null;
					body: string;
					campaign_ids: string[];
					category: string;
					comments_locked: boolean;
					created_at: string;
					id: string;
					title: string;
					updated_at: string;
					visibility: string;
					world_id: string;
				};
				Insert: {
					audience?: string;
					author_id?: string | null;
					body?: string;
					campaign_ids?: string[];
					category?: string;
					comments_locked?: boolean;
					created_at?: string;
					id?: string;
					title?: string;
					updated_at?: string;
					visibility?: string;
					world_id: string;
				};
				Update: {
					audience?: string;
					author_id?: string | null;
					body?: string;
					campaign_ids?: string[];
					category?: string;
					comments_locked?: boolean;
					created_at?: string;
					id?: string;
					title?: string;
					updated_at?: string;
					visibility?: string;
					world_id?: string;
				};
				Relationships: [
					{
						foreignKeyName: "world_news_world_id_fkey";
						columns: ["world_id"];
						isOneToOne: false;
						referencedRelation: "worlds";
						referencedColumns: ["id"];
					},
				];
			};
			worlds: {
				Row: {
					created_at: string;
					id: string;
					is_default: boolean;
					name: string;
					owner_user_id: string;
					updated_at: string;
				};
				Insert: {
					created_at?: string;
					id?: string;
					is_default?: boolean;
					name?: string;
					owner_user_id: string;
					updated_at?: string;
				};
				Update: {
					created_at?: string;
					id?: string;
					is_default?: boolean;
					name?: string;
					owner_user_id?: string;
					updated_at?: string;
				};
				Relationships: [];
			};
			vtt_feed_sessions: {
				Row: {
					campaign_id: string;
					id: string;
					started_at: string;
					started_by: string | null;
				};
				Insert: {
					campaign_id: string;
					id?: string;
					started_at?: string;
					started_by?: string | null;
				};
				Update: {
					campaign_id?: string;
					id?: string;
					started_at?: string;
					started_by?: string | null;
				};
				Relationships: [];
			};
			vtt_save_area_footprints: {
				Row: { scene_id: string; batch_id: string; footprint: Json };
				Insert: never;
				Update: never;
				Relationships: [];
			};
			vtt_save_requests: {
				Row: {
					id: string;
					batch_id: string;
					scene_id: string;
					token_id: string;
					requested_by: string | null;
					ability: string;
					dc: number;
					label: string;
					roll_id: string | null;
					total: number | null;
					damage_applied: number | null;
					concentration_damage: number | null;
					physical: boolean;
					cancelled: boolean;
					created_at: string;
				};
				Insert: never;
				Update: never;
				Relationships: [];
			};
			vtt_roll_results: {
				Row: {
					details: Json;
					roll_id: string;
					total: number;
				};
				Insert: {
					details: Json;
					roll_id: string;
					total: number;
				};
				Update: {
					details?: Json;
					roll_id?: string;
					total?: number;
				};
				Relationships: [];
			};
			vtt_rolls: {
				Row: {
					author_id: string;
					campaign_id: string;
					character_id: string | null;
					client_key: string | null;
					created_at: string;
					formula: string | null;
					id: string;
					is_secret: boolean;
					kind: string;
					label: string | null;
					message: string | null;
					scene_id: string | null;
					session_id: string;
				};
				Insert: {
					author_id: string;
					campaign_id: string;
					character_id?: string | null;
					client_key?: string | null;
					created_at?: string;
					formula?: string | null;
					id?: string;
					is_secret?: boolean;
					kind: string;
					label?: string | null;
					message?: string | null;
					scene_id?: string | null;
					session_id: string;
				};
				Update: {
					author_id?: string;
					campaign_id?: string;
					character_id?: string | null;
					client_key?: string | null;
					created_at?: string;
					formula?: string | null;
					id?: string;
					is_secret?: boolean;
					kind?: string;
					label?: string | null;
					message?: string | null;
					scene_id?: string | null;
					session_id?: string;
				};
				Relationships: [];
			};
			vtt_whispers: {
				Row: {
					author_id: string;
					campaign_id: string;
					character_id: string | null;
					client_key: string;
					created_at: string;
					id: string;
					message: string;
					recipient_ids: string[];
					scene_id: string | null;
					session_id: string;
				};
				Insert: never;
				Update: never;
				Relationships: [];
			};
		};
		Views: {
			[_ in never]: never;
		};
		Functions: {
			set_vtt_second_gm: {
				Args: { p_campaign_id: string; p_user_id: string | null };
				Returns: undefined;
			};
			is_vtt_gm: { Args: { p_campaign_id: string }; Returns: boolean };
			vtt_limited_editor: { Args: { p_campaign_id: string }; Returns: boolean };
			apply_vtt_save_area_damage: {
				Args: {
					p_scene_id: string;
					p_batch_id: string;
					p_damage: number;
					p_on_success: string;
				};
				Returns: number;
			};
			request_vtt_saves: {
				Args: {
					p_scene_id: string;
					p_batch_id: string;
					p_ids: string[];
					p_ability: string;
					p_dc: number;
					p_label: string;
					p_footprint?: Json;
				};
				Returns: undefined;
			};
			answer_vtt_physical_save: {
				Args: { p_request_id: string; p_total: number };
				Returns: Json;
			};
			answer_vtt_save: {
				Args: { p_request_id: string; p_modifier: number; p_mode?: string };
				Returns: Json;
			};
			cancel_vtt_saves: {
				Args: { p_scene_id: string; p_batch_id: string };
				Returns: undefined;
			};
			vtt_set_player_light: {
				Args: {
					p_scene_id: string;
					p_light_id: string;
					p_token_id: string;
					p_lit: boolean;
				};
				Returns: boolean;
			};
			vtt_scene_open_chests: {
				Args: { p_scene_id: string };
				Returns: Json;
			};
			request_vtt_passage: {
				Args: { p_scene_id: string; p_token_id: string; p_passage_id: string };
				Returns: boolean;
			};
			vtt_player_passages: {
				Args: { p_scene_id: string; p_token_id: string };
				Returns: {
					id: string;
					label: string;
					x_ratio: number;
					y_ratio: number;
				}[];
			};
			vtt_discoveries_for_player: {
				Args: { p_scene_id: string; p_token_id?: string };
				Returns: Json;
			};
			assign_character_player: {
				Args: { p_character_id: string; p_player_id?: string };
				Returns: string;
			};
			claim_open_seat: {
				Args: { p_character_id: string };
				Returns: string;
			};
			close_campaign_session: {
				Args: {
					p_session_id: string;
					p_campaign_id: string;
					p_session: Json;
					p_xp: Json;
					p_deliveries: Json;
				};
				Returns: Json;
			};
			deliver_campaign_loot: {
				Args: { p_campaign_id: string; p_deliveries: Json };
				Returns: number;
			};
			vtt_campaign_letters: {
				Args: { p_campaign_id: string };
				Returns: {
					id: string;
					title: string;
					body: string;
					entity_links: Json;
					shared_at: string | null;
				}[];
			};
			vtt_share_discovery_letter: {
				Args: {
					p_scene_id: string;
					p_discovery_id: string;
					p_title: string;
					p_body: string;
				};
				Returns: boolean;
			};
			vtt_claim_discovery_reward: {
				Args: {
					p_scene_id: string;
					p_discovery_id: string;
					p_token_id: string;
				};
				Returns: Json;
			};
			vtt_allow_discovery_retry: {
				Args: {
					p_scene_id: string;
					p_discovery_id: string;
					p_user_id: string;
				};
				Returns: boolean;
			};
			vtt_talk_discovery: {
				Args: {
					p_scene_id: string;
					p_discovery_id: string;
					p_token_id: string;
				};
				Returns: Json;
			};
			vtt_open_discovery_chest: {
				Args: {
					p_scene_id: string;
					p_discovery_id: string;
					p_token_id: string;
				};
				Returns: Json;
			};
			vtt_attempt_discovery: {
				Args: {
					p_scene_id: string;
					p_discovery_id: string;
					p_token_id: string;
					p_total?: number;
					p_modifier?: number;
				};
				Returns: Json;
			};
			complete_ammo_consumption_roll: {
				Args: {
					p_campaign_id: string;
					p_character_id: string;
					p_consumption_id: string;
					p_inventory_entry_id: string;
					p_label?: string | null;
					p_scene_id?: string | null;
					p_secret?: boolean;
				};
				Returns: Json;
			};
			consume_ammo: {
				Args: {
					p_campaign_id: string;
					p_character_id: string;
					p_consumption_id: string;
					p_inventory_entry_id: string;
					p_merged_formula?: string | null;
				};
				Returns: Json;
			};
			get_ammo_consumption: {
				Args: {
					p_campaign_id: string;
					p_character_id: string;
					p_consumption_id: string;
					p_inventory_entry_id: string;
				};
				Returns: Json;
			};
			set_ammo_quantity: {
				Args: {
					p_campaign_id: string;
					p_character_id: string;
					p_expected: number;
					p_inventory_entry_id: string;
					p_new: number;
				};
				Returns: Json;
			};
			can_attach_campaign_to_world: {
				Args: { p_world_id: string };
				Returns: boolean;
			};
			can_fill_library_file: { Args: { p_file_id: string }; Returns: boolean };
			can_view_image_asset: {
				Args: {
					p_campaign_id: string;
					p_is_private: boolean;
					p_world_id: string;
				};
				Returns: boolean;
			};
			get_campaign_members: {
				Args: { p_campaign_id: string };
				Returns: {
					created_at: string;
					display_name: string | null;
					email: string | null;
					membership_id: string;
					role: string;
					user_id: string;
				}[];
			};
			get_user_accessible_campaigns: {
				Args: never;
				Returns: {
					created_at: string;
					description: string;
					id: string;
					member_limit: number;
					my_role: string;
					name: string;
					owner_id: string;
					system: string;
					updated_at: string;
					world_id: string;
				}[];
			};
			get_user_accessible_worlds: {
				Args: never;
				Returns: {
					created_at: string;
					id: string;
					is_default: boolean;
					name: string;
					owner_user_id: string;
					updated_at: string;
				}[];
			};
			join_campaign_via_link: {
				Args: { p_campaign_id: string };
				Returns: {
					campaign_name: string;
					role: string;
				}[];
			};
			promote_orphan_restricted_scopes: {
				Args: { p_campaign_id: string; p_world_id: string };
				Returns: undefined;
			};
			post_table_message_once: {
				Args: {
					p_client_key: string;
					p_campaign_id: string;
					p_character_id?: string | null;
					p_message: string;
					p_scene_id: string | null;
				};
				Returns: string;
			};
			send_table_whisper: {
				Args: {
					p_client_key: string;
					p_campaign_id: string;
					p_character_id?: string | null;
					p_message: string;
					p_recipient_ids: string[];
					p_scene_id: string | null;
				};
				Returns: string;
			};
			post_table_message: {
				Args: {
					p_campaign_id: string;
					p_character_id?: string | null;
					p_message: string;
					p_scene_id: string | null;
				};
				Returns: string;
			};
			publish_scene: { Args: { p_scene_id: string }; Returns: string };
			publish_scene_at: {
				Args: { p_scene_id: string; p_arrival_x: number; p_arrival_y: number };
				Returns: string;
			};
			vtt_publish_passage_party: {
				Args: {
					p_source_id: string;
					p_scene_id: string;
					p_arrival_x: number;
					p_arrival_y: number;
					p_positions: Json;
				};
				Returns: string;
			};
			vtt_player_end_turn: {
				Args: {
					p_scene_id: string;
					p_combat_id: string;
					p_round: number;
					p_turn_id: string;
				};
				Returns: boolean;
			};
			vtt_roll_initiative: {
				Args: { p_scene_id: string; p_tokens: Json };
				Returns: Database["public"]["Tables"]["vtt_combatants"]["Row"][];
			};
			vtt_remove_combatant: {
				Args: { p_combatant_id: string; p_scene_id: string };
				Returns: { round: number | null; turn_id: string | null }[];
			};
			vtt_place_token: {
				Args: {
					p_scene_id: string;
					p_character_id?: string | null;
					p_landing?: Json;
					p_npc_id?: string | null;
					p_x?: number;
					p_y?: number;
				};
				Returns: Database["public"]["Tables"]["vtt_tokens"]["Row"];
			};
			scale_scene_geometry: {
				Args: { p_factor: number; p_scene_id: string };
				Returns: undefined;
			};
			roll_dice_once: {
				Args: {
					p_client_key: string;
					p_campaign_id: string;
					p_character_id?: string | null;
					p_formula: string;
					p_label: string | null;
					p_scene_id: string | null;
					p_secret: boolean;
				};
				Returns: Json;
			};
			roll_dice: {
				Args: {
					p_campaign_id: string;
					p_character_id?: string | null;
					p_formula: string;
					p_label: string | null;
					p_scene_id: string | null;
					p_secret: boolean;
				};
				Returns: Json;
			};
			roll_vtt_targeted_attack: {
				Args: {
					p_campaign_id: string;
					p_scene_id: string;
					p_attacker_id: string;
					p_target_id: string;
					p_formula: string;
					p_label: string | null;
					p_secret: boolean;
					p_character_id?: string | null;
					p_projectile?: boolean;
					p_projectile_kind?: string;
				};
				Returns: Json;
			};
			roll_vtt_targeted_damage: {
				Args: {
					p_campaign_id: string;
					p_scene_id: string;
					p_attacker_id: string;
					p_target_id: string;
					p_formula: string;
					p_label: string | null;
					p_secret: boolean;
					p_character_id?: string | null;
				};
				Returns: Json;
			};
			apply_vtt_targeted_damage: {
				Args: { p_roll_id: string };
				Returns: Json;
			};
			start_feed_session: {
				Args: { p_campaign_id: string };
				Returns: string;
			};
			set_character_equipment: {
				Args: { p_character_id: string; p_changes: Json };
				Returns: Json;
			};
			patch_character_saving_throw_bonuses: {
				Args: { p_character_id: string; p_changes: Json };
				Returns: Json;
			};
			patch_own_character_sheet: {
				Args: {
					p_character_id: string;
					p_campaign_id: string;
					p_changes: Json;
					p_removed_keys: string[];
				};
				Returns: Json;
			};
			can_read_vtt_scene: { Args: { p_scene_id: string }; Returns: boolean };
			change_hp: {
				Args: {
					p_event_id: string;
					p_delta: number;
					p_character_id?: string;
					p_token_id?: string;
				};
				Returns: Json;
			};
			undo_hp_change: { Args: { p_event_id: string }; Returns: Json };
			take_long_rest: {
				Args: {
					p_event_id: string;
					p_character_id?: string;
					p_token_id?: string;
					p_initial_slots?: Json;
					p_hit_dice_recovered?: number;
				};
				Returns: Json;
			};
			undo_long_rest: { Args: { p_event_id: string }; Returns: Json };
			change_spell_slots: {
				Args: {
					p_event_id: string;
					p_action: string;
					p_character_id?: string;
					p_token_id?: string;
					p_slot?: string;
					p_spell_level?: number;
					p_initial_slots?: Json;
					p_hit_dice_recovered?: number;
				};
				Returns: Json;
			};
			cast_vtt_spell: {
				Args: {
					p_event_id: string;
					p_spell_level: number;
					p_slot?: string;
					p_character_id?: string;
					p_token_id?: string;
					p_initial_slots?: Json;
					p_scene_id?: string;
					p_caster_token_id?: string;
					p_target_token_ids?: string[];
					p_spell_key?: string;
					p_share?: boolean;
				};
				Returns: Json;
			};
			set_character_resources: {
				Args: { p_character_id: string; p_changes: Json };
				Returns: Json;
			};
			toggle_wall_door: {
				Args: { p_wall_id: string; p_open: boolean };
				Returns: boolean;
			};
			create_vtt_token_clone: {
				Args: { p_token: Json; p_sheet: Json; p_retry_id?: string };
				Returns: Database["public"]["Tables"]["vtt_tokens"]["Row"][];
			};
			patch_vtt_token_sheet: {
				Args: { p_token_id: string; p_patch: Json; p_removed_keys: string[] };
				Returns: Database["public"]["Tables"]["vtt_token_sheets"]["Row"][];
			};
			set_character_vision: {
				Args: {
					p_character_id: string;
					p_vision: number | null;
					p_darkvision: number | null;
				};
				Returns: Json;
			};
			get_scene_explored: {
				Args: { p_scene_id: string };
				Returns: {
					cell_px: number;
					cols: number;
					rows: number;
					bits: string;
					updated_at: string;
				}[];
			};
			explore_scene_cells: {
				Args: {
					p_scene_id: string;
					p_cell_px: number;
					p_cols: number;
					p_rows: number;
					p_cells: number[];
				};
				Returns: undefined;
			};
			unexplore_scene_cells: {
				Args: {
					p_scene_id: string;
					p_cell_px: number;
					p_cols: number;
					p_rows: number;
					p_cells: number[];
				};
				Returns: undefined;
			};
			reset_scene_explored: {
				Args: { p_scene_id: string };
				Returns: undefined;
			};
			set_character_hp: {
				Args: { p_character_id: string; p_current: number; p_max?: number };
				Returns: Json;
			};
			transfer_campaign_ownership: {
				Args: { p_campaign_id: string; p_new_owner_id: string };
				Returns: {
					campaign_id: string;
					new_owner_id: string;
					previous_owner_id: string;
				}[];
			};
			campaign_import_asset: {
				Args: { p_id: string; p_sha256: string; p_url: string };
				Returns: string;
			};
			campaign_import_finish: {
				Args: { p_id: string };
				Returns: Database["public"]["Tables"]["campaign_imports"]["Row"];
			};
			campaign_import_start: {
				Args: {
					p_campaign_id: string;
					p_description: string;
					p_expected: Json;
					p_extras: Json;
					p_id: string;
					p_new_world_name: string | null;
					p_pack_sha256: string;
					p_system: string;
					p_title: string;
					p_world_id: string;
					p_world_rows: string[];
				};
				Returns: Database["public"]["Tables"]["campaign_imports"]["Row"];
			};
			campaign_import_undo: {
				Args: { p_id: string };
				Returns: Database["public"]["Tables"]["campaign_imports"]["Row"];
			};
			campaign_import_write: {
				Args: { p_id: string; p_rows: Json; p_table: string };
				Returns: number;
			};
			campaign_storage_summary: {
				Args: { p_campaign_id: string };
				Returns: Json;
			};
			my_storage_context: {
				Args: { p_campaign_id?: string | null };
				Returns: Json;
			};
			storage_limit: { Args: { p_plan: string }; Returns: number };
			storage_payer: {
				Args: { p_campaign_id: string };
				Returns: string | null;
			};
			user_campaign_role: { Args: { p_campaign_id: string }; Returns: string };
			user_scene_campaign_role: {
				Args: { p_scene_id: string };
				Returns: string;
			};
		};
		Enums: {
			[_ in never]: never;
		};
		CompositeTypes: {
			[_ in never]: never;
		};
	};
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
	keyof Database,
	"public"
>];

export type Tables<
	DefaultSchemaTableNameOrOptions extends
		| keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
		| { schema: keyof DatabaseWithoutInternals },
	TableName extends DefaultSchemaTableNameOrOptions extends {
		schema: keyof DatabaseWithoutInternals;
	}
		? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
				DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
		: never = never,
> = DefaultSchemaTableNameOrOptions extends {
	schema: keyof DatabaseWithoutInternals;
}
	? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
			DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
			Row: infer R;
		}
		? R
		: never
	: DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
				DefaultSchema["Views"])
		? (DefaultSchema["Tables"] &
				DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
				Row: infer R;
			}
			? R
			: never
		: never;

export type TablesInsert<
	DefaultSchemaTableNameOrOptions extends
		| keyof DefaultSchema["Tables"]
		| { schema: keyof DatabaseWithoutInternals },
	TableName extends DefaultSchemaTableNameOrOptions extends {
		schema: keyof DatabaseWithoutInternals;
	}
		? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
		: never = never,
> = DefaultSchemaTableNameOrOptions extends {
	schema: keyof DatabaseWithoutInternals;
}
	? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
			Insert: infer I;
		}
		? I
		: never
	: DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
		? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
				Insert: infer I;
			}
			? I
			: never
		: never;

export type TablesUpdate<
	DefaultSchemaTableNameOrOptions extends
		| keyof DefaultSchema["Tables"]
		| { schema: keyof DatabaseWithoutInternals },
	TableName extends DefaultSchemaTableNameOrOptions extends {
		schema: keyof DatabaseWithoutInternals;
	}
		? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
		: never = never,
> = DefaultSchemaTableNameOrOptions extends {
	schema: keyof DatabaseWithoutInternals;
}
	? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
			Update: infer U;
		}
		? U
		: never
	: DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
		? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
				Update: infer U;
			}
			? U
			: never
		: never;

export type Enums<
	DefaultSchemaEnumNameOrOptions extends
		| keyof DefaultSchema["Enums"]
		| { schema: keyof DatabaseWithoutInternals },
	EnumName extends DefaultSchemaEnumNameOrOptions extends {
		schema: keyof DatabaseWithoutInternals;
	}
		? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
		: never = never,
> = DefaultSchemaEnumNameOrOptions extends {
	schema: keyof DatabaseWithoutInternals;
}
	? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
	: DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
		? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
		: never;

export type CompositeTypes<
	PublicCompositeTypeNameOrOptions extends
		| keyof DefaultSchema["CompositeTypes"]
		| { schema: keyof DatabaseWithoutInternals },
	CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
		schema: keyof DatabaseWithoutInternals;
	}
		? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
		: never = never,
> = PublicCompositeTypeNameOrOptions extends {
	schema: keyof DatabaseWithoutInternals;
}
	? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
	: PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
		? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
		: never;

export const Constants = {
	public: {
		Enums: {},
	},
} as const;
