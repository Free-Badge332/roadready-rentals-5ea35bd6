import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { notificationTarget } from "@/lib/notification-link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Bell, Check, CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { PageShell, PageHeading } from "@/components/site/PageShell";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/notifications")({
  ssr: false,
  head: () => ({ meta: [{ title: "Notifications — FaydaRent" }, { name: "description", content: "Your private FaydaRent booking, payment, verification and account updates." }, { property: "og:title", content: "FaydaRent Notifications" }, { property: "og:description", content: "View your rental and account updates." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: NotificationsPage,
});

function NotificationsPage() {
  const { userId, loading } = useAuth();
  const qc = useQueryClient();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const openItem = async (item: { id: string; read: boolean; link: string | null }) => {
    if (!item.read && userId) {
      await supabase.from("notifications").update({ read: true }).eq("user_id", userId).eq("id", item.id);
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    }
    void navigate({ href: notificationTarget(item.link) });
  };
  const result = useQuery({ queryKey: ["notifications", "history", userId, unreadOnly, page], enabled: !!userId, queryFn: async () => {
    let query = supabase.from("notifications").select("*", { count: "exact" }).eq("user_id", userId ?? "").order("created_at", { ascending: false }).order("id").range(page * 20, page * 20 + 19);
    if (unreadOnly) query = query.eq("read", false);
    const { data, count, error } = await query;
    if (error) throw error;
    return { rows: data, count: count ?? 0 };
  } });
  const markRead = async (id?: string) => {
    if (!userId) return;
    setBusy(true);
    let query = supabase.from("notifications").update({ read: true }).eq("user_id", userId).eq("read", false);
    if (id) query = query.eq("id", id);
    const { error } = await query;
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    await qc.invalidateQueries({ queryKey: ["notifications"] });
  };
  return <PageShell><PageHeading eyebrow="Your account" title="Notifications" intro="Booking, payment and verification updates." />
    <div className="container-page max-w-4xl py-10">
      {loading ? <p>Loading…</p> : !userId ? <div className="py-12 text-center"><Bell className="mx-auto h-8 w-8 text-muted-foreground" /><h2 className="mt-4 text-xl font-semibold">Your updates are private</h2><Button asChild variant="accent" className="mt-5"><Link to="/signin">Sign in</Link></Button></div> : <>
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={unreadOnly} onChange={event => { setUnreadOnly(event.target.checked); setPage(0); }} />Unread only</label><Button variant="outline" disabled={busy} onClick={() => void markRead()}><CheckCheck />Mark all as read</Button></div>
        {result.isPending ? <p className="py-12">Loading…</p> : result.error ? <div role="alert" className="py-12"><p className="text-destructive">Your notifications could not be loaded.</p><Button variant="outline" className="mt-4" onClick={() => void result.refetch()}>Try again</Button></div> : <>
          {result.data.rows.map(item => <article key={item.id} className={`flex min-w-0 gap-4 border-b border-border py-6 ${item.read ? "" : "bg-accent-soft/40"}`}>
            <button type="button" onClick={() => void openItem(item)} className="flex min-w-0 flex-1 gap-4 text-left hover:opacity-80"><Bell className="mt-1 h-5 w-5 shrink-0 text-accent" /><div className="min-w-0 flex-1"><h2 className="break-words font-semibold">{item.title}</h2><p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground">{item.body}</p><time dateTime={item.created_at} className="mt-3 block text-xs text-muted-foreground">{new Date(item.created_at).toLocaleString()}</time><span className="mt-3 inline-block text-sm font-medium text-accent">View update</span></div></button>
            {!item.read && <Button variant="ghost" size="icon" title="Mark as read" aria-label="Mark as read" disabled={busy} onClick={() => void markRead(item.id)}><Check /></Button>}
          </article>)}
          {!result.data.rows.length && <div className="py-16 text-center"><Bell className="mx-auto h-8 w-8 text-muted-foreground" /><h2 className="mt-4 text-xl font-semibold">{unreadOnly ? "You're all caught up" : "No notifications yet"}</h2><p className="mt-2 text-sm text-muted-foreground">Your account updates will appear here.</p></div>}
          <div className="mt-6 flex items-center justify-between"><Button variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button><span className="text-sm text-muted-foreground">Page {page + 1}</span><Button variant="outline" disabled={(page + 1) * 20 >= result.data.count} onClick={() => setPage(page + 1)}>Next</Button></div>
        </>}
      </>}
    </div>
  </PageShell>;
}