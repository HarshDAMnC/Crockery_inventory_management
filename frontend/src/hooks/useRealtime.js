import { useEffect } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../contexts/AuthContext";
export function useRealtime(onChange) {
  const { session } = useAuth();
  useEffect(() => {
    if (!supabase || !session?.access_token || !onChange) return undefined;
    let timer; let active = true;
    supabase.realtime.setAuth(session.access_token);
    const channel = supabase.channel("store-data-changes")
      .on("postgres_changes", { event: "*", schema: "public", table: "products" }, () => {
        if (!active) return; clearTimeout(timer); timer = setTimeout(() => onChange("products"), 180);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "sales" }, () => {
        if (!active) return; clearTimeout(timer); timer = setTimeout(() => onChange("sales"), 180);
      }).subscribe();
    return () => { active = false; clearTimeout(timer); supabase.removeChannel(channel); };
  }, [session?.access_token, onChange]);
}