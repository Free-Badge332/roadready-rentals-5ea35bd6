import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PageShell } from "@/components/site/PageShell";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/signin")({
  validateSearch: (s: Record<string, unknown>): { mode?: "signup" | undefined } => (s["mode"] === "signup" ? { mode: "signup" } : {}),
  head: () => ({
    meta: [
      { title: "Sign in or create an account — FaydaRent" },
      { name: "description", content: "Sign in to book rentals, manage your listings or administer the platform." },
      { property: "og:title", content: "Sign in or create an account — FaydaRent" },
      { property: "og:description", content: "Access your FaydaRent renter, owner or admin workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Page,
});

const DEMO_ACCOUNTS = [
  { role: "Admin", email: "admin@renta.demo", password: "Admin123!" },
  { role: "Owner", email: "owner@renta.demo", password: "Owner123!" },
  { role: "Renter", email: "renter@renta.demo", password: "Renter123!" },
] as const;

const f = "mt-1 h-11 w-full rounded-md border border-input bg-background px-3 text-sm";

function Page() {
  const { mode } = Route.useSearch();
  const signup = mode === "signup";
  const navigate = useNavigate();
  const { session } = useAuth();
  
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<"renter" | "owner">("renter");
  const [isSuccess, setIsSuccess] = useState(false); // Clean state for the email confirmation screen

  useEffect(() => { if (session) void navigate({ to: "/dashboard" }); }, [session, navigate]);

  const signIn = async (e: string, p: string) => {
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: e, password: p });
    setBusy(false);
    if (error) toast.error(error.message);
    else toast.success("Signed in");
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!signup) return signIn(email, pw);
    if (pw.length < 8) return toast.error("Password must be at least 8 characters");
    
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email, password: pw,
      options: { emailRedirectTo: window.location.origin, data: { full_name: name.trim().slice(0, 100), role } },
    });
    setBusy(false);
    
    if (error) return toast.error(error.message);
    if (!data.session) setIsSuccess(true); // Switch to the success screen cleanly
  };

  return (
    <PageShell>
      <div className="container-page grid max-w-5xl gap-8 py-14 lg:grid-cols-[1fr_22rem]">
        
        {/* MAIN FORM OR SUCCESS SCREEN */}
        <div className="rounded-xl border border-border bg-card p-8 shadow-card">
          {isSuccess ? (
            <div className="text-center py-8">
              <h1 className="text-2xl font-bold">Check your email</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                We sent a confirmation link to <strong>{email}</strong>. Please click the link to activate your account.
              </p>
              <Link to="/signin" search={{}} className="mt-6 block">
                <Button variant="accent" className="w-full">Go to Sign In</Button>
              </Link>
            </div>
          ) : (
            <>
              <h1 className="text-2xl font-bold">{signup ? "Create your account" : "Welcome back"}</h1>
              <p className="mt-1 text-sm text-muted-foreground">Browsing is always free — an account lets you book, list and manage rentals.</p>
              
              <form className="mt-6 space-y-4" onSubmit={submit}>
                {signup && (
                  <>
                    <label className="block text-sm font-medium">Full name<input required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className={f} /></label>
                    <fieldset>
                      <legend className="text-sm font-medium">I want to</legend>
                      <div className="mt-1 grid grid-cols-2 gap-2">
                        {(["renter", "owner"] as const).map((r) => (
                          <button key={r} type="button" onClick={() => setRole(r)} aria-pressed={role === r}
                            className={`rounded-md border p-3 text-left text-sm ${role === r ? "border-accent bg-accent-soft" : "border-input"}`}>
                            <p className="font-semibold">{r === "renter" ? "Rent things" : "List my items"}</p>
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  </>
                )}
                
                <label className="block text-sm font-medium">Email<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={f} /></label>
                <label className="block text-sm font-medium">Password<input type="password" required value={pw} onChange={(e) => setPw(e.target.value)} className={f} /></label>
                <Button type="submit" variant="accent" className="w-full" disabled={busy}>
                  {busy ? "Please wait…" : signup ? "Create account" : "Sign in"}
                </Button>
              </form>

              <p className="mt-6 text-center text-sm text-muted-foreground">
                {signup ? "Already have an account? " : "New here? "}
                <Link to="/signin" search={signup ? {} : { mode: "signup" }} className="font-semibold text-accent">
                  {signup ? "Sign in" : "Create an account"}
                </Link>
              </p>
            </>
          )}
        </div>

        <aside className="h-fit rounded-xl border border-border bg-card p-6 shadow-card">
          <h2 className="font-semibold">Demo accounts</h2>
          <p className="mt-1 text-xs text-muted-foreground">One click to sign in as each role.</p>
          <div className="mt-4 space-y-3">
            {DEMO_ACCOUNTS.map((a) => (
              <button key={a.role} type="button" disabled={busy}
                onClick={() => { setEmail(a.email); setPw(a.password); void signIn(a.email, a.password); }}
                className="block w-full rounded-lg border border-border p-3 text-left transition-colors hover:border-accent hover:bg-accent-soft disabled:opacity-60">
                <p className="text-sm font-semibold">{a.role}</p>
                <p className="mt-1 text-xs text-muted-foreground">{a.email} · {a.password}</p>
              </button>
            ))}
          </div>
        </aside>

      </div>
    </PageShell>
  );
}