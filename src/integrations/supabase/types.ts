export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];
type Table<Row> = { Row: Row; Insert: Partial<Row>; Update: Partial<Row>; Relationships: [] };
type TitleRow = {id:string;title:string;description:string|null;category:string;genres:string[];release_year:number|null;poster_url:string|null;backdrop_url:string|null;video_url:string|null;source_type:string|null;subtitle_url:string|null;is_african:boolean;is_featured:boolean;is_published:boolean;views:number;created_at:string;updated_at:string};
type EpisodeRow = {id:string;title_id:string;season:number;episode_number:number;name:string|null;description:string|null;video_url:string;source_type:string|null;subtitle_url:string|null;thumbnail_url:string|null;created_at:string};
type ChannelRow = {id:string;slug:string;name:string;description:string|null;logo_url:string|null;is_realtime:boolean;is_published:boolean;sort_order:number;created_at:string;schedule_started_at?:string|null};
type ChannelItemRow = {id:string;channel_id:string;title:string|null;video_url:string;source_type:string|null;position:number;created_at:string;duration_seconds?:number|null};
export interface Database {
 public: {
  Tables: {
   titles:Table<TitleRow>; episodes:Table<EpisodeRow>; channels:Table<ChannelRow>; channel_items:Table<ChannelItemRow>;
   user_roles:Table<{user_id:string;role:string;created_at:string}>;
   plum_analytics:Table<Record<string,Json>>; plum_site_sessions:Table<Record<string,Json>>; plum_auth_events:Table<Record<string,Json>>;
   support_messages:Table<Record<string,Json>>; user_subscriptions:Table<Record<string,Json>>;
  };
  Views: Record<string,never>;
  Functions: Record<string,{Args:any;Returns:any}> & {
   has_role:{Args:{_user_id:string;_role:string};Returns:boolean};
   admin_exists:{Args:Record<string,never>;Returns:boolean};
   record_view:{Args:{_title_id:string};Returns:undefined};
   viewer_authenticate:{Args:{_phone:string;_secret:string;_signup:boolean};Returns:Json};
   viewer_session:{Args:{_token:string;_logout:boolean};Returns:Json};
  };
  Enums: Record<string,never>;
  CompositeTypes: Record<string,never>;
 };
}
export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
