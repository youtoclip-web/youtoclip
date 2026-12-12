import { NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { apiError, apiSuccess, readJson } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
export const runtime="nodejs";
export async function POST(request:NextRequest){if(!await rateLimit(request,"login",10,60_000))return apiError("Too many login attempts. Try again shortly.",429,"RATE_LIMITED");const b=await readJson<{email:string;password:string}>(request);if(!b?.email||!b.password)return apiError("Enter an email and password.");const s=await createSupabaseServerClient();if(!s)return apiError("Supabase public URL and publishable key are not configured.",503,"SUPABASE_NOT_CONFIGURED");const {error}=await s.auth.signInWithPassword({email:b.email,password:b.password});if(error)return apiError("Email or password was not accepted.",401,"LOGIN_FAILED");return apiSuccess({message:"Signed in.",redirect:"/dashboard"});}
