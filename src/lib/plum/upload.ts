/** PLUM stores catalogue metadata in Neon. Neon is not object storage, so file uploads remain disabled until a media-storage provider is configured. */
export async function uploadMedia(_bucket:"posters"|"videos",_file:File,_onProgress?:(pct:number)=>void):Promise<string>{
 throw new Error("PLUM video storage is not connected yet. Neon stores movie records and video links, not large video files. Add a media-storage provider or use a public video URL.");
}
