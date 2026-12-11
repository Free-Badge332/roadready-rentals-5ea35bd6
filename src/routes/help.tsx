import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Search, Plus, Pencil, Trash2, Save, X, HelpCircle } from "lucide-react";
import { toast } from "sonner";
import { PageShell, PageHeading } from "@/components/site/PageShell";
import { Button } from "@/components/ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/database.types";
import { publicCloudRequest } from "@/lib/cloud-api.functions";
import { useAuth } from "@/lib/auth";
import { useI18n } from "@/lib/i18n";

type Article = Database["public"]["Tables"]["help_articles"]["Row"];
const articlesQuery = queryOptions({ queryKey: ["help", "public"], queryFn: async () => await publicCloudRequest({ data: { path: "/api/v1/help", method: "GET" } }) as Article[], staleTime: 60000 });
export const Route = createFileRoute("/help")({
  loader: ({ context }) => context.queryClient.ensureQueryData(articlesQuery),
  head: () => ({ meta: [
    { title: "Help Center — FaydaRent" }, { name: "description", content: "Answers about FaydaRent bookings, payments, cancellations, identity verification, listings and accounts." },
    { property: "og:title", content: "FaydaRent Help Center" }, { property: "og:description", content: "Get help with your rental, payments, verification and account." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }), component: HelpPage,
});
const emptyDraft = { category: "Booking", question: "", answer: "", question_am: "", answer_am: "", published: true, sort: 0 };
const field = "mt-1 w-full rounded-md border border-input bg-background p-3 text-sm";

function HelpPage() {
  const { data: publicArticles } = useSuspenseQuery(articlesQuery);
  const { role, userId } = useAuth();
  const { lang } = useI18n();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All topics");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState(emptyDraft);
  const [busy, setBusy] = useState(false);
  const admin = role === "admin";
  const all = useQuery({ queryKey: ["help", "admin", userId], enabled: admin, queryFn: async () => {
    const { data, error } = await supabase.from("help_articles").select("*").order("sort").limit(200);
    if (error) throw error;
    return data;
  } });
  const articles = admin ? (all.data ?? publicArticles) : publicArticles;
  const categories = ["All topics", ...new Set(articles.map(article => article.category))];
  const visible = articles.filter(article => (category === "All topics" || category === article.category) && `${article.question} ${article.answer} ${article.question_am} ${article.answer_am}`.toLowerCase().includes(search.trim().toLowerCase()));
  const refresh = () => qc.invalidateQueries({ queryKey: ["help"] });
  const save = async () => {
    if (!draft.question.trim() || !draft.answer.trim() || !draft.category.trim()) { toast.error("Add a topic, question and answer."); return; }
    setBusy(true);
    const values = { ...draft, question: draft.question.trim(), answer: draft.answer.trim(), updated_at: new Date().toISOString() };
    const result = editing === "new" ? await supabase.from("help_articles").insert(values) : await supabase.from("help_articles").update(values).eq("id", editing ?? "");
    setBusy(false);
    if (result.error) { toast.error(result.error.message); return; }
    setEditing(null); await refresh(); toast.success("Help article saved.");
  };
  const remove = async (article: Article) => {
    if (!window.confirm(`Delete “${article.question}”?`)) return;
    const { error } = await supabase.from("help_articles").delete().eq("id", article.id);
    if (error) { toast.error(error.message); return; }
    await refresh(); toast.success("Help article deleted.");
  };
  return <PageShell>
    <PageHeading eyebrow={lang === "am" ? "እገዛ" : "Support"} title={lang === "am" ? "የእገዛ ማዕከል" : "Help Center"} intro={lang === "am" ? "ስለ ኪራይ፣ ክፍያ እና መለያዎ መልሶች።" : "Answers for every step of your rental."} />
    <div className="container-page max-w-5xl py-10">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-0 flex-1"><Search className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" /><input aria-label="Search help" placeholder={lang === "am" ? "እገዛ ፈልግ" : "Search questions…"} value={search} onChange={event => setSearch(event.target.value)} className="h-11 w-full rounded-md border border-input bg-card pl-10 pr-3" /></label>
        <select aria-label="Help topic" value={category} onChange={event => setCategory(event.target.value)} className="h-11 max-w-full rounded-md border border-input bg-card px-3">{categories.map(value => <option key={value}>{value}</option>)}</select>
        {admin && <Button variant="accent" onClick={() => { setDraft(emptyDraft); setEditing("new"); }}><Plus />New article</Button>}
      </div>
      {all.error && <p role="alert" className="mt-4 text-destructive">Unable to load unpublished articles. Please try again.</p>}
      {editing && <section className="my-6 border-y border-border py-6">
        <h2 className="text-xl font-semibold">{editing === "new" ? "New help article" : "Edit help article"}</h2>
        <form onSubmit={event => { event.preventDefault(); void save(); }} className="mt-4 grid gap-4 sm:grid-cols-2">
          <label>Topic<input required maxLength={100} value={draft.category} onChange={event => setDraft({ ...draft, category: event.target.value })} className={field} /></label>
          <label>Order<input type="number" value={draft.sort} onChange={event => setDraft({ ...draft, sort: Number(event.target.value) })} className={field} /></label>
          <label>Question (English)<input required maxLength={500} value={draft.question} onChange={event => setDraft({ ...draft, question: event.target.value })} className={field} /></label>
          <label>Question (Amharic)<input maxLength={500} value={draft.question_am} onChange={event => setDraft({ ...draft, question_am: event.target.value })} className={field} /></label>
          <label>Answer (English)<textarea required maxLength={10000} rows={5} value={draft.answer} onChange={event => setDraft({ ...draft, answer: event.target.value })} className={field} /></label>
          <label>Answer (Amharic)<textarea maxLength={10000} rows={5} value={draft.answer_am} onChange={event => setDraft({ ...draft, answer_am: event.target.value })} className={field} /></label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={draft.published} onChange={event => setDraft({ ...draft, published: event.target.checked })} />Published</label>
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setEditing(null)}><X />Cancel</Button><Button variant="accent" disabled={busy}><Save />{busy ? "Saving…" : "Save article"}</Button></div>
        </form>
      </section>}
      <Accordion type="multiple" className="mt-7">
        {visible.map(article => <AccordionItem key={article.id} value={article.id}>
          <AccordionTrigger className="text-left">{lang === "am" && article.question_am ? article.question_am : article.question}{!article.published && <span className="ml-2 text-xs text-muted-foreground">Draft</span>}</AccordionTrigger>
          <AccordionContent><p className="whitespace-pre-wrap text-sm leading-7 text-muted-foreground">{lang === "am" && article.answer_am ? article.answer_am : article.answer}</p>{admin && <div className="mt-4 flex gap-2"><Button size="sm" variant="outline" onClick={() => { setEditing(article.id); setDraft({ category: article.category, question: article.question, answer: article.answer, question_am: article.question_am, answer_am: article.answer_am, published: article.published, sort: article.sort }); }}><Pencil />Edit</Button><Button size="sm" variant="outline" onClick={() => void remove(article)}><Trash2 />Delete</Button></div>}</AccordionContent>
        </AccordionItem>)}
      </Accordion>
      {!visible.length && <div className="py-16 text-center"><HelpCircle className="mx-auto h-8 w-8 text-muted-foreground" /><h2 className="mt-4 text-xl font-semibold">No matching questions</h2><Button variant="outline" className="mt-4" onClick={() => { setSearch(""); setCategory("All topics"); }}>Clear search</Button></div>}
      <div className="mt-12 flex flex-wrap gap-3 border-t border-border pt-6"><Button asChild variant="outline"><Link to="/rentals">Browse rentals</Link></Button><Button asChild variant="outline"><Link to="/dashboard">Your account</Link></Button></div>
    </div>
  </PageShell>;
}