// 작성: 2026-12-13 14:45 (KST)
import { createClient } from "@/lib/supabase/server";

export type Profile = { user_id: string; display_name: string; role: "setter" | "player" };

export async function getSession() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  let profile: Profile | null = null;
  if (user) {
    const { data: p } = await supabase.rpc("qz_my_profile");
    profile = (p as Profile | null) ?? null;
  }
  return { supabase, user, profile };
}
