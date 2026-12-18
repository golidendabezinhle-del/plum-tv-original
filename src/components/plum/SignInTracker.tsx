import { useEffect, useRef } from "react";
import { useLocation } from "@tanstack/react-router";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

const storageKey = (userId: string) => `plumtv.signin-session.${userId}`;

function storedId(storage: Storage, key: string): string {
  try {
    const existing = storage.getItem(key);
    if (existing) return existing;
    const created = crypto.randomUUID();
    storage.setItem(key, created);
    return created;
  } catch {
    return crypto.randomUUID();
  }
}

function fallbackSessionId(userId: string): string {
  const key = storageKey(userId);
  try {
    const saved = window.localStorage.getItem(key);
    if (saved) return saved;
    const created = crypto.randomUUID();
    window.localStorage.setItem(key, created);
    return created;
  } catch {
    return crypto.randomUUID();
  }
}

export function SignInTracker() {
  const lastUserId = useRef<string | null>(null);
  const { pathname } = useLocation();

  useEffect(() => {
    const visitorId = storedId(window.localStorage, "plumtv.analytics.visitor");
    const sessionId = storedId(window.sessionStorage, "plumtv.analytics.session");
    const record = (countPageview: boolean) => {
      void supabase.rpc("record_site_visit", {
        _visitor_id: visitorId,
        _session_id: sessionId,
        _path: pathname,
        _count_pageview: countPageview,
      }).then(({ error }) => {
        if (error) console.warn("PLUM TV visitor count unavailable:", error.message);
      });
    };
    record(true);
    // Keep the visitor's last-seen time fresh without adding extra page views.
    const heartbeat = window.setInterval(() => record(false), 60_000);
    return () => window.clearInterval(heartbeat);
  }, [pathname]);

  useEffect(() => {
    const record = async (session: Session) => {
      const userId = session.user.id;
      lastUserId.current = userId;
      const { error } = await supabase.rpc("record_signin_session_v2", {
        _session_id: fallbackSessionId(userId),
      });
      if (error) console.warn("PLUM TV sign-in count unavailable:", error.message);
    };
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void record(data.session);
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) {
        window.setTimeout(() => void record(session), 0);
      }
      if (event === "SIGNED_OUT") {
        if (lastUserId.current) {
          try { window.localStorage.removeItem(storageKey(lastUserId.current)); } catch { /* Storage may be unavailable. */ }
        }
        lastUserId.current = null;
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return null;
}