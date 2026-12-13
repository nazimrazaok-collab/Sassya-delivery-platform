"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { getSupabase, isSupabaseConfigured } from "@/lib/supabaseClient";

export default function AuthPage() {
  const [msg, setMsg] = useState("");
  const [user, setUser] = useState<string | null>(null);
  const [role, setRole] = useState<string | null>(null);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    sb.auth.getUser().then(async ({ data }) => {
      setUser(data.user?.email ?? null);
      if (data.user) {
        const { data: p } = await sb.from("profiles").select("role").eq("id", data.user.id).single();
        setRole(p?.role ?? "no role yet — ask admin to set your role in profiles");
      }
    });
  }, []);

  if (!isSupabaseConfigured) {
    return (
      <main className="wrap"><div className="card">
        <h1>Sign in</h1>
        <p>Demo mode: Supabase is not configured, so there are no real logins yet.
          Add <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> (see README) to enable email/password auth.</p>
        <Link className="btn" href="/">Back to app</Link>
      </div></main>
    );
  }

  const submit = (mode: "in" | "up") => async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email")); const password = String(f.get("password"));
    const sb = getSupabase()!;
    const { error } = mode === "in"
      ? await sb.auth.signInWithPassword({ email, password })
      : await sb.auth.signUp({ email, password });
    setMsg(error ? error.message
      : mode === "in" ? "Signed in. Go back to the app."
      : "Account created. Confirm your email if asked, then ask admin to set your role (admin/company/rider).");
    if (!error && mode === "in") setUser(email);
  };

  return (
    <main className="wrap"><div className="card">
      <h1>Sign in</h1>
      {user && <p>Signed in as <strong>{user}</strong>{role && <> · role: <strong>{role}</strong></>}</p>}
      {msg && <div className="notice ok">{msg}</div>}
      <form onSubmit={submit("in")}>
        <label>Email</label><input name="email" type="email" required />
        <label>Password</label><input name="password" type="password" required minLength={8} />
        <button className="btn" type="submit">Sign in</button>
        <button className="btn alt" type="submit" formAction={undefined}
          onClick={(e) => { e.preventDefault(); const form = (e.target as HTMLElement).closest("form"); if (form) submit("up")({ preventDefault() {}, currentTarget: form } as unknown as React.FormEvent<HTMLFormElement>); }}>
          Create account
        </button>
      </form>
      <p><Link href="/">← Back to app</Link></p>
    </div></main>
  );
}
