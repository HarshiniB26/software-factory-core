import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, CircleDot, Clock3, GitBranch, Plus, RefreshCw, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useSession } from "@/components/shell";
import { formatWhen, repoLabel, statusTone } from "@/lib/format";
import { cn } from "@/lib/cn";

const FILTERS = [
  { id: "all", label: "All runs", statuses: [] },
  { id: "active", label: "In progress", statuses: ["running", "created"] },
  { id: "input", label: "Needs input", statuses: ["parked", "awaiting_approval"] },
  { id: "completed", label: "Completed", statuses: ["completed"] },
  { id: "failed", label: "Stopped", statuses: ["failed", "killed"] },
];

export function RunsPage() {
  const { runs, refresh } = useSession();
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const counts = useMemo(() => ({
    active: runs.filter((run) => ["running", "created"].includes(run.status)).length,
    input: runs.filter((run) => ["parked", "awaiting_approval"].includes(run.status)).length,
    completed: runs.filter((run) => run.status === "completed").length,
  }), [runs]);
  const visible = useMemo(() => {
    const selected = FILTERS.find((item) => item.id === filter)!;
    const text = query.trim().toLowerCase();
    return runs.filter((run) =>
      (!selected.statuses.length || selected.statuses.includes(run.status)) &&
      `${run.title} ${run.target ?? ""} ${run.id}`.toLowerCase().includes(text),
    );
  }, [runs, filter, query]);

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">Execution history</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Runs</h1>
          <p className="mt-2 text-sm text-zinc-500">Follow each request from repository discovery to verified delivery.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" aria-label="Refresh runs" disabled={refreshing} onClick={async () => {
            setRefreshing(true); setError(null);
            try { await refresh(); } catch (err) { setError(err instanceof Error ? err.message : "Could not refresh runs"); }
            finally { setRefreshing(false); }
          }}><RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin motion-reduce:animate-none")} />Refresh</Button>
          <Button asChild><Link to="/"><Plus className="h-4 w-4" />New request</Link></Button>
        </div>
      </div>
      {error && <p role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">{error}</p>}

      <div className="mt-8 grid grid-cols-2 overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--card)] sm:grid-cols-4">
        {[
          { label: "Total requests", value: runs.length, icon: GitBranch },
          { label: "In progress", value: counts.active, icon: CircleDot },
          { label: "Needs your input", value: counts.input, icon: Clock3 },
          { label: "Completed", value: counts.completed, icon: CheckCircle2 },
        ].map(({ label, value, icon: Icon }, index) => (
          <div key={label} className={cn("px-5 py-5", index > 0 && "sm:border-l sm:border-[var(--line)]", index % 2 === 1 && "border-l border-[var(--line)]", index > 1 && "border-t sm:border-t-0")}>
            <div className="flex items-center justify-between gap-2 text-zinc-500"><p className="text-xs">{label}</p><Icon className="h-4 w-4" aria-hidden="true" /></div>
            <p className="mt-3 text-2xl font-semibold tabular-nums">{value}</p>
          </div>
        ))}
      </div>

      <section aria-label="Run history" className="mt-8 overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--card)]">
        <div className="flex flex-col justify-between gap-4 border-b border-[var(--line)] p-4 lg:flex-row lg:items-center">
          <div className="flex flex-wrap gap-1" aria-label="Filter runs">
            {FILTERS.map((item) => (
              <button key={item.id} aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}
                className={cn("rounded-md px-3 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]", filter === item.id ? "bg-[var(--paper)] text-[var(--ink)]" : "text-zinc-500 hover:bg-[var(--paper)]")}>
                {item.label}
              </button>
            ))}
          </div>
          <label className="relative block lg:w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-zinc-400" aria-hidden="true" />
            <input aria-label="Search runs" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search requests or repositories"
              className="h-9 w-full rounded-md border border-[var(--line)] bg-transparent pl-9 pr-3 text-xs outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)]" />
          </label>
        </div>
        <div className="hidden grid-cols-[minmax(0,1fr)_150px_170px_24px] gap-5 border-b border-[var(--line)] bg-[var(--paper)]/50 px-5 py-3 text-[11px] font-medium uppercase tracking-wider text-zinc-500 md:grid">
          <span>Request / repository</span><span>Status</span><span>Created</span><span />
        </div>
        {visible.length ? (
          <ul className="divide-y divide-[var(--line)]">
            {visible.map((run) => (
              <li key={run.id}>
                <Link to={`/runs/${run.id}`} className="group grid gap-3 px-5 py-5 transition-colors hover:bg-[var(--paper)]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)] md:grid-cols-[minmax(0,1fr)_150px_170px_24px] md:items-center md:gap-5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2"><p className="truncate text-sm font-medium">{run.title}</p>{run.id === runs[0]?.id && <span className="shrink-0 rounded border border-[var(--line)] px-1.5 py-0.5 text-[10px] font-medium text-zinc-500">LATEST</span>}</div>
                    <p className="mt-1.5 flex min-w-0 items-center gap-1.5 text-xs text-zinc-500"><GitBranch className="h-3 w-3 shrink-0" aria-hidden="true" /><span className="truncate">{repoLabel(run.target)}</span><span className="shrink-0 text-zinc-300 dark:text-zinc-700">·</span><span className="shrink-0 font-mono text-[10px]">{run.id.slice(0, 8)}</span></p>
                  </div>
                  <div><Badge tone={statusTone(run.status)} className="gap-1.5">{run.status === "running" && <span className="h-1.5 w-1.5 rounded-full bg-current" />}{run.status.replaceAll("_", " ")}</Badge></div>
                  <time dateTime={run.created_at} className="text-xs text-zinc-500">{formatWhen(run.created_at)}</time>
                  <ArrowRight className="hidden h-4 w-4 text-zinc-400 group-hover:text-[var(--ink)] md:block" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="px-5 py-16 text-center"><Search className="mx-auto h-6 w-6 text-zinc-400" aria-hidden="true" /><h2 className="mt-3 text-sm font-medium">{runs.length ? "No matching requests" : "Your first request starts here"}</h2><p className="mt-2 text-sm text-zinc-500">{runs.length ? "Try a different search or status filter." : "Connect a repository and describe what you want to build or change."}</p>{!runs.length && <Button asChild className="mt-5"><Link to="/">Create a request<ArrowRight className="h-4 w-4" /></Link></Button>}</div>
        )}
        <div className="flex items-center justify-between border-t border-[var(--line)] px-5 py-3 text-[11px] text-zinc-500"><span>{visible.length} of {runs.length} requests</span><span>Updates automatically</span></div>
      </section>
    </div>
  );
}
