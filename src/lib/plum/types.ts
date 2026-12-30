export type Title={id:string;title:string;description:string;category:string;genres:string[];release_year:number|null;poster_url:string|null;backdrop_url:string|null;video_url:string|null;source_type:string|null;subtitle_url:string|null;is_african:boolean;is_featured:boolean;is_published:boolean;views:number;created_at:string;updated_at:string};
export type Episode={id:string;title_id:string;season:number;episode_number:number;name:string;description:string;video_url:string;source_type:string|null;subtitle_url:string|null;thumbnail_url:string|null;created_at:string};
export type Channel={id:string;slug:string;name:string;description:string;logo_url:string|null;is_realtime:boolean;is_published:boolean;sort_order:number;created_at:string;schedule_started_at?:string|null};
export type ChannelItem={id:string;channel_id:string;title:string;video_url:string;source_type:string|null;position:number;created_at:string;duration_seconds?:number|null};
export const CATEGORIES=["movie","series","drama","sports","shorts"] as const;
export type Category=(typeof CATEGORIES)[number];
export const CATEGORY_LABEL:Record<Category,string>={movie:"Movie",series:"Series",drama:"Drama",sports:"Sports",shorts:"Short"};
export const BROWSE={movies:{label:"Movies",category:"movie" as Category|null,african:false},series:{label:"Series",category:"series" as Category|null,african:false},african:{label:"African Movies",category:null as Category|null,african:true},drama:{label:"Drama",category:"drama" as Category|null,african:false},sports:{label:"Sports",category:"sports" as Category|null,african:false},shorts:{label:"Shorts",category:"shorts" as Category|null,african:false}} as const;
export type BrowseKey=keyof typeof BROWSE;
export const BROWSE_KEYS=Object.keys(BROWSE) as BrowseKey[];
export function isBrowseKey(v:string):v is BrowseKey{return v in BROWSE}
