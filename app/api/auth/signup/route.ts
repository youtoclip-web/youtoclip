import { NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { apiError, apiSuccess, readJson } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { publicEnv } from "@/lib/public-env";
export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  if (!await rateLimit(request,"signup",5,60_000)) return apiError("Too many attempts. Try again shortly.",429,"RATE_LIMITED");
  const body=await readJson<{email:string;password:string;phone:string}>(request); if(!body?.email||!body.password||body.password.length<10||!/^\+[1-9]\d{7,14}$/.test(body.phone||"")) return apiError("Enter a valid email, a password of at least 10 characters, and an international mobile number.");
  const supabase=await createSupabaseServerClient(); if(!supabase) return apiError("Supabase public URL and publishable key are not configured.",503,"SUPABASE_NOT_CONFIGURED");
  const {error}=await supabase.auth.signUp({email:body.email,password:body.password,options:{emailRedirectTo:`${publicEnv.appUrl}/auth/callback?next=/dashboard`,data:{pending_phone:body.phone}}});
  if(error) return apiError("Account creation could not be completed. Check the details or try logging in.",400,"SIGNUP_FAILED");
  return apiSuccess({message:"Check your email for the confirmation link. After confirming, log in and verify your mobile number.",redirect:"/login"},201);
}
