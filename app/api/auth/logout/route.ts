import {createSupabaseServerClient} from "@/lib/supabase/server";import {apiError,apiSuccess} from "@/lib/http";
export async function POST(){const s=await createSupabaseServerClient();if(!s)return apiError("Supabase is not configured.",503);await s.auth.signOut();return apiSuccess({redirect:"/"});}
