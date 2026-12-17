import { createWriteStream, existsSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { pipeline } from "node:stream/promises";
import type { Readable } from "node:stream";
import ffmpegBin from "ffmpeg-static";
import ffprobe from "ffprobe-static";
import OpenAI from "openai";
import { AbortMultipartUploadCommand } from "@aws-sdk/client-s3";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { serverEnv, hasAiConfig, hasR2Config } from "@/lib/env";
import { deleteMediaObject, downloadMediaObject, getR2Client, uploadMediaFile } from "@/lib/storage/r2";
import { isOwnedJobClipObjectKey, isOwnedOriginalObjectKey, mediaCleanupCutoff } from "@/lib/worker/retention";

const execFileAsync=promisify(execFile);
type Segment={start:number;end:number;text:string};
type Moment={start:number;end:number;title:string;reason:string};
type VisualNote={timestamp:number;observation:string};
type QueuedJob={id:string;user_id:string;upload_id:string;entitlement_id:string;output_format:"captions"|"split_70_30";requested_clip_count:number;attempts:number};
const ffmpeg=serverEnv.ffmpegPath||ffmpegBin||undefined;const ffprobePath=serverEnv.ffprobePath||ffprobe.path;
function tools(){if(!ffmpeg||!existsSync(ffmpeg)||!ffprobePath||!existsSync(ffprobePath))throw new Error("FFmpeg and FFprobe binaries are unavailable on this worker host.");if(!hasAiConfig())throw new Error("OPENAI_API_KEY is not configured; generation was not simulated.");if(!hasR2Config())throw new Error("Private R2 credentials are not configured on this worker.");const db=createSupabaseAdminClient();if(!db)throw new Error("Supabase server credentials are not configured on this worker.");return{db,ai:new OpenAI({apiKey:serverEnv.openAiApiKey})};}
async function run(bin:string,args:string[]){try{return await execFileAsync(bin,args,{maxBuffer:8*1024*1024});}catch(e){const err=e as Error&{stderr?:string};throw new Error((err.stderr||err.message).slice(-1500));}}
async function setStage(db:NonNullable<ReturnType<typeof createSupabaseAdminClient>>,job:QueuedJob,status:string,stage:string,progress:number){const {error}=await db.rpc("worker_set_job_stage",{p_job_id:job.id,p_status:status,p_stage:stage,p_progress:progress});if(error)throw new Error("Could not update worker job stage.");}
function assText(value:string){return value.replace(/[{}]/g,"").replace(/\\/g,"\\\\").replace(/\r?\n/g,"\\N").slice(0,500);}
function assTime(seconds:number){const cs=Math.max(0,Math.round(seconds*100));return `${Math.floor(cs/360000) }:${String(Math.floor(cs%360000/6000)).padStart(2,"0")}:${String(Math.floor(cs%6000/100)).padStart(2,"0")}.${String(cs%100).padStart(2,"0")}`;}
function filterPath(path:string){return path.replace(/\\/g,"/").replace(/:/g,"\\:").replace(/'/g,"\\'");}

async function transcribe(audioPath:string, offset:number, ai:OpenAI):Promise<Segment[]>{const response=await ai.audio.transcriptions.create({file:(await import("node:fs")).createReadStream(audioPath),model:serverEnv.transcriptionModel,response_format:"verbose_json",timestamp_granularities:["segment"]});const segments=(response as unknown as {segments?:Array<{start:number;end:number;text:string}>}).segments||[];return segments.map(s=>({start:s.start+offset,end:s.end+offset,text:s.text.trim()})).filter(s=>s.end>s.start&&s.text);}
async function transcribeVideo(video:string,duration:number,workdir:string,ai:OpenAI,progress:(value:number)=>Promise<void>){const segments:Segment[]=[];const block=600;const count=Math.ceil(duration/block);for(let i=0;i<count;i++){const start=i*block;const audio=join(workdir,`speech-${i}.mp3`);await run(ffmpeg!,["-hide_banner","-loglevel","error","-y","-ss",String(start),"-t",String(Math.min(block,duration-start)),"-i",video,"-vn","-ac","1","-ar","16000","-b:a","48k","-f","mp3",audio]);segments.push(...await transcribe(audio,start,ai));await rm(audio,{force:true});await progress(20+Math.round(28*(i+1)/count));}if(!segments.length)throw new Error("Speech transcription returned no timestamped speech segments.");return segments;}

async function analyzeVisualMoments(video:string,duration:number,workdir:string,ai:OpenAI):Promise<VisualNote[]>{const sampleCount=Math.min(60,Math.max(1,Math.ceil(duration/30)));const stride=duration/sampleCount;const content:Array<{type:"text";text:string}|{type:"image_url";image_url:{url:string;detail:"low"}}>=[];for(let i=0;i<sampleCount;i++){const timestamp=Math.min(duration-0.1,i*stride+stride/2);const frame=join(workdir,`scene-${i}.jpg`);await run(ffmpeg!,["-hide_banner","-loglevel","error","-y","-ss",String(timestamp),"-i",video,"-frames:v","1","-vf","scale=320:-2","-q:v","8",frame]);const base64=(await readFile(frame)).toString("base64");content.push({type:"text",text:`Frame timestamp ${timestamp.toFixed(2)} seconds`},{type:"image_url",image_url:{url:`data:image/jpeg;base64,${base64}`,detail:"low"}});await rm(frame,{force:true});}const response=await ai.chat.completions.create({model:serverEnv.momentModel,temperature:0.1,response_format:{type:"json_object"},messages:[{role:"system",content:"Review these sampled video frames in timestamp order. Return concise visual observations that help locate meaningful moments: speaker changes, visible reactions, demonstrations, scene/action changes, or expressive moments. Do not infer audio or invent events. Return JSON {observations:[{timestamp:number,observation:string}]}. Omit ordinary frames."},{role:"user",content} ]});let parsed:{observations?:VisualNote[]};try{parsed=JSON.parse(response.choices[0]?.message.content||"");}catch{throw new Error("AI visual analysis returned invalid structured output.");}return Array.isArray(parsed.observations)?parsed.observations.filter(n=>Number.isFinite(n.timestamp)&&typeof n.observation==="string").slice(0,120):[];}

async function chooseMoments(segments:Segment[],visual:VisualNote[],duration:number,count:number,ai:OpenAI):Promise<Moment[]>{const transcript=segments.map(s=>`[${s.start.toFixed(2)}-${s.end.toFixed(2)}] ${s.text}`).join("\n");const visualContext=visual.map(n=>`[${n.timestamp.toFixed(2)}] ${n.observation}`).join("\n");const response=await ai.chat.completions.create({model:serverEnv.momentModel,temperature:0.2,response_format:{type:"json_object"},messages:[{role:"system",content:"You select a small number of contextually valuable short video moments using the transcript and visual observations. Prefer complete explanations, meaningful statements, emotion, humor, visible reactions, useful conversations, or clear story beats. Do not return arbitrary/equal intervals. Do not invent speech or events. Keep each moment between 12 and 60 seconds, preserving surrounding sentence context. Return JSON {moments:[{start:number,end:number,title:string,reason:string}]}; rank strongest first. Return fewer if the source has fewer genuinely strong moments."},{role:"user",content:`Video duration: ${duration.toFixed(2)} seconds. Maximum requested clips: ${count}. Timestamped transcript:\n${transcript}\n\nTimestamped visual observations:\n${visualContext}`} ]});const content=response.choices[0]?.message.content||"";let parsed:{moments?:Moment[]};try{parsed=JSON.parse(content);}catch{throw new Error("AI moment selection returned invalid structured output.");}return Array.isArray(parsed.moments)?parsed.moments.slice(0,count):[];}

function refineMoment(moment:Moment,segments:Segment[],duration:number):Moment|null{let start=Number(moment.start),end=Number(moment.end);if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||start>=duration)return null;start=Math.max(0,start-0.4);end=Math.min(duration,end+0.6);if(end-start>60)end=start+60;const nearby=segments.filter(s=>s.end>start&&s.start<end);if(nearby.length){start=Math.max(0,Math.min(start,nearby[0].start));end=Math.min(duration,Math.max(end,nearby.at(-1)!.end));if(end-start>60)end=start+60;}if(end-start<8){end=Math.min(duration,start+Math.min(60,Math.max(12,end-start)));}if(end<=start||end-start>60.01)return null;return{start,end,title:String(moment.title||"Selected moment").slice(0,100),reason:String(moment.reason||"").slice(0,300)};}

async function writeCaptions(path:string,segments:Segment[],start:number,end:number){const lines=["[Script Info]","ScriptType: v4.00+","PlayResX: 1080","PlayResY: 1920","WrapStyle: 2","ScaledBorderAndShadow: yes","","[V4+ Styles]","Format: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding","Style: Default,Arial,58,&H00FFFFFF,&H000000FF,&H00101010,&H7A101010,-1,0,0,0,100,100,0,0,1,4,1,2,80,80,190,1","","[Events]","Format: Layer,Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text"];for(const s of segments.filter(s=>s.end>start&&s.start<end)){const a=Math.max(0,s.start-start),b=Math.min(end-start,s.end-start);if(b<=a)continue;lines.push(`Dialogue: 0,${assTime(a)},${assTime(b)},Default,,0,0,0,,${assText(s.text)}`);}await writeFile(path,lines.join("\n"),"utf8");}
async function renderClip(video:string,moment:Moment,segments:Segment[],format:string,output:string,workdir:string){const args=["-hide_banner","-loglevel","error","-y","-i",video,"-ss",String(moment.start),"-t",String(moment.end-moment.start),"-map","0:v:0","-map","0:a:0","-vf",format==="captions"?"scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920":"split=2[main][support];[main]scale=1080:1344:force_original_aspect_ratio=increase,crop=1080:1344[top];[support]scale=1080:576:force_original_aspect_ratio=increase,crop=1080:576[bottom];[top][bottom]vstack=inputs=2" ];if(format==="captions"){const captionPath=join(workdir,`${basename(output)}.ass`);await writeCaptions(captionPath,segments,moment.start,moment.end);args[args.indexOf("-vf")+1]+=` ,subtitles='${filterPath(captionPath)}'`;args[args.indexOf("-vf")+1]=args[args.indexOf("-vf")+1].replace(" ,",",");}args.push("-c:v","libx264","-preset","veryfast","-crf","20","-c:a","aac","-b:a","160k","-movflags","+faststart","-shortest",output);await run(ffmpeg!,args);}

async function downloadOriginal(key:string,path:string){const response=await downloadMediaObject(key);if(!response.Body||!("pipe" in response.Body))throw new Error("R2 returned no readable media body.");await pipeline(response.Body as Readable,createWriteStream(path));}
async function inspectVideo(path:string){const {stdout}=await run(ffprobePath,["-v","error","-show_entries","format=duration:stream=codec_type,width,height","-of","json",path]);const parsed=JSON.parse(stdout) as {format?:{duration?:string};streams?:Array<{codec_type:string;width?:number;height?:number}>};const duration=Number(parsed.format?.duration);if(!Number.isFinite(duration)||duration<=0)throw new Error("FFprobe could not read a valid video duration.");if(!parsed.streams?.some(s=>s.codec_type==="video")||!parsed.streams?.some(s=>s.codec_type==="audio"))throw new Error("Video must contain both a video stream and original audio track.");return duration;}

export async function processJob(job:QueuedJob){const {db,ai}=tools();const workdir=await mkdtemp(join(tmpdir(),"youtoclip-job-"));const uploadedKeys:string[]=[];try{
 const {data:upload,error:loadError}=await db.from("uploads").select("original_object_key,original_name,size_bytes,duration_seconds,output_format,requested_clip_count").eq("id",job.upload_id).single();if(loadError||!upload)throw new Error("Job upload metadata is unavailable.");
 const {data:ent}=await db.from("entitlements").select("plan_code").eq("id",job.entitlement_id).single();const {data:plan}=ent?await db.from("plan_catalog").select("rules").eq("code",ent.plan_code).single():{data:null};if(!plan)throw new Error("Plan configuration is unavailable.");
 await setStage(db,job,"preparing","Preparing video",7);const input=join(workdir,"original-media");await downloadOriginal(upload.original_object_key,input);const actualDuration=await inspectVideo(input);const maxDuration=Number(plan.rules.max_video_seconds);if(!Number.isFinite(maxDuration)||actualDuration>maxDuration)throw new Error("The verified video duration exceeds the active plan limit.");if(actualDuration>3600)throw new Error("Worker duration hard ceiling of 60 minutes exceeded; configure a larger worker profile after review.");
 await db.from("uploads").update({duration_seconds:actualDuration}).eq("id",job.upload_id);
 await setStage(db,job,"transcribing","Transcribing original speech",14);const transcript=await transcribeVideo(input,actualDuration,workdir,ai,async p=>setStage(db,job,"transcribing","Transcribing original speech",p));
 await setStage(db,job,"selecting_moments","Reviewing scenes and speaker reactions",49);const visual=await analyzeVisualMoments(input,actualDuration,workdir,ai);await setStage(db,job,"selecting_moments","Finding the strongest moments",52);const raw=await chooseMoments(transcript,visual,actualDuration,job.requested_clip_count,ai);const moments=raw.map(m=>refineMoment(m,transcript,actualDuration)).filter((m):m is Moment=>Boolean(m));if(!moments.length)throw new Error("AI did not find a complete, useful moment to render; allowance will be restored.");
 const rows=[];for(let i=0;i<moments.length;i++){const m=moments[i];await setStage(db,job,"rendering",`Generating clip ${i+1} of ${moments.length}`,55+Math.round(40*i/moments.length));const path=join(workdir,`clip-${i+1}.mp4`);await renderClip(input,m,transcript,job.output_format,path,workdir);const key=`users/${job.user_id}/clips/${job.id}/${String(i+1).padStart(2,"0")}.mp4`;const {error:registryError}=await db.from("storage_objects").upsert({user_id:job.user_id,job_id:job.id,object_key:key,kind:"clip"},{onConflict:"object_key"});if(registryError)throw new Error("Could not register generated media before upload.");uploadedKeys.push(key);const bytes=await uploadMediaFile(key,path);const transcriptText=transcript.filter(s=>s.end>m.start&&s.start<m.end).map(s=>s.text).join(" ").slice(0,12000);rows.push({object_key:key,title:m.title,start_seconds:m.start,end_seconds:m.end,duration_seconds:m.end-m.start,transcript:transcriptText,captions:job.output_format==="captions",size_bytes:bytes});}
 await setStage(db,job,"finalizing","Finalizing private clips",97);const {error:finishError}=await db.rpc("worker_complete_job",{p_job_id:job.id,p_clip_rows:rows});if(finishError)throw new Error("Generated clips could not be registered safely.");return;
 }catch(error){for(const key of uploadedKeys){try{await deleteMediaObject(key);await db.from("storage_objects").update({deleted_at:new Date().toISOString()}).eq("object_key",key);}catch{}}throw error;
 }finally{await rm(workdir,{recursive:true,force:true});}}

async function cleanupRetainedOriginal(db:NonNullable<ReturnType<typeof createSupabaseAdminClient>>,upload:{id:string;user_id:string;original_object_key:string},status:"complete"|"failed"){
 if(!isOwnedOriginalObjectKey(upload.user_id,upload.original_object_key)){console.error(JSON.stringify({event:"original_retention_key_rejected",code:"UNSAFE_OBJECT_KEY"}));return;}
 try{
  await deleteMediaObject(upload.original_object_key);
  const deletedAt=new Date().toISOString();
  const {error:metadataError}=await db.from("storage_objects").update({deleted_at:deletedAt}).eq("upload_id",upload.id).eq("user_id",upload.user_id).eq("object_key",upload.original_object_key).eq("kind","original").is("deleted_at",null);
  if(metadataError)throw new Error("Original storage metadata could not be updated.");
  const {error:uploadError}=await db.from("uploads").update({upload_status:"deleted"}).eq("id",upload.id).eq("user_id",upload.user_id).eq("upload_status",status);
  if(uploadError)throw new Error("Original upload status could not be updated.");
 }catch{console.error(JSON.stringify({event:"original_retention_cleanup_failed",code:"MEDIA_CLEANUP_FAILED"}));}
}

async function cleanupExpiredOriginals(db:NonNullable<ReturnType<typeof createSupabaseAdminClient>>){
 const {data,error}=await db.from("uploads").select("id,user_id,original_object_key").eq("upload_status","complete").lt("completed_at",mediaCleanupCutoff()).limit(100);
 if(error)throw new Error("Could not inspect completed uploads for retention cleanup.");
 for(const upload of data||[])await cleanupRetainedOriginal(db,upload,"complete");
}

async function cleanupExpiredFailedJobMedia(db:NonNullable<ReturnType<typeof createSupabaseAdminClient>>){
 const {data:jobs,error}=await db.from("processing_jobs").select("id,user_id,upload_id").eq("status","failed").lt("finished_at",mediaCleanupCutoff()).limit(50);
 if(error)throw new Error("Could not inspect failed jobs for retention cleanup.");
 for(const job of jobs||[]){
  const {data:upload,error:uploadError}=await db.from("uploads").select("id,user_id,original_object_key").eq("id",job.upload_id).eq("user_id",job.user_id).eq("upload_status","failed").maybeSingle();
  if(uploadError)throw new Error("Could not inspect failed upload media.");
  if(upload)await cleanupRetainedOriginal(db,upload,"failed");
  const {data:objects,error:objectsError}=await db.from("storage_objects").select("object_key").eq("job_id",job.id).eq("user_id",job.user_id).eq("kind","clip").is("deleted_at",null).limit(50);
  if(objectsError)throw new Error("Could not inspect failed job output media.");
  for(const object of objects||[]){
   if(!isOwnedJobClipObjectKey(job.user_id,job.id,object.object_key)){console.error(JSON.stringify({event:"failed_clip_retention_key_rejected",code:"UNSAFE_OBJECT_KEY"}));continue;}
   try{
    await deleteMediaObject(object.object_key);
    const {error:metadataError}=await db.from("storage_objects").update({deleted_at:new Date().toISOString()}).eq("job_id",job.id).eq("user_id",job.user_id).eq("object_key",object.object_key).eq("kind","clip").is("deleted_at",null);
    if(metadataError)throw new Error("Failed clip metadata could not be updated.");
   }catch{console.error(JSON.stringify({event:"failed_clip_retention_cleanup_failed",code:"MEDIA_CLEANUP_FAILED"}));}
  }
 }
}

export async function cleanupExpired(){
 const {db}=tools();
 const {data,error}=await db.rpc("worker_due_cleanup",{p_limit:100});
 if(error)throw new Error("Could not load expired media cleanup records.");
 for(const row of data||[]){
  let failure:string|null=null;
  try{await deleteMediaObject(row.object_key);}catch(e){failure=e instanceof Error?e.message:"R2 deletion failed";}
  const {error:markError}=await db.rpc("worker_mark_cleanup",{p_queue_id:row.queue_id,p_error:failure});
  if(markError)throw new Error("Could not update expired media cleanup status.");
 }
 await cleanupExpiredOriginals(db);
 await cleanupExpiredFailedJobMedia(db);
}

export async function cleanupAbandonedMultipart(){const {db}=tools();const before=new Date(Date.now()-24*60*60*1000).toISOString();const {data,error}=await db.from("uploads").select("id,user_id,original_object_key,multipart_upload_id").eq("upload_status","uploading").not("multipart_upload_id","is",null).lt("created_at",before).limit(50);if(error)throw new Error("Could not inspect abandoned multipart uploads.");for(const upload of data||[]){try{await getR2Client().send(new AbortMultipartUploadCommand({Bucket:serverEnv.r2BucketName,Key:upload.original_object_key,UploadId:upload.multipart_upload_id}));await deleteMediaObject(upload.original_object_key);const {data:job}=await db.from("processing_jobs").select("id").eq("upload_id",upload.id).maybeSingle();if(job)await db.rpc("worker_fail_job",{p_job_id:job.id,p_code:"UPLOAD_ABANDONED",p_message:"The multipart upload was abandoned for more than 24 hours."});await db.from("storage_objects").update({deleted_at:new Date().toISOString()}).eq("object_key",upload.original_object_key);}catch{console.error(JSON.stringify({event:"abandoned_upload_cleanup_failed",code:"MEDIA_CLEANUP_FAILED"}));}}}

export async function workerCycle(){const {db}=tools();await cleanupExpired();await cleanupAbandonedMultipart();const {data,error}=await db.rpc("worker_claim_next_job");if(error)throw new Error("Could not claim a background video job.");const job=(Array.isArray(data)?data[0]:data) as QueuedJob|undefined;if(!job)return false;try{await processJob(job);}catch{const message="Video processing failed. Retry later or contact support.";console.error(JSON.stringify({event:"video_job_attempt_failed",attempt:job.attempts,code:"PROCESSING_FAILED"}));if(job.attempts<3){await db.rpc("worker_retry_job",{p_job_id:job.id,p_error:message});}else{await db.rpc("worker_fail_job",{p_job_id:job.id,p_code:"PROCESSING_FAILED",p_message:message});}}return true;}
