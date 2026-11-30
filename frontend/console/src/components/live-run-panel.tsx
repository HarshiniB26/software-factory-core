import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AlertCircle, ArrowRight, Check, CheckCircle2, ChevronRight, Clock3, Copy, FileCode2, GitBranch, GitPullRequest, ListChecks, LoaderCircle, MessageSquare, RotateCcw, Settings2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useSession } from "@/components/shell";
import { api } from "@/lib/api";
import { eventLabel, formatWhen, repoLabel, statusTone } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { RequestRow, RunView, RuntimeInfo } from "@/lib/types";

const ACTIVE = new Set(["created", "running", "parked", "awaiting_approval"]);
const STAGES: Record<string, string> = { prepare: "Preparing workspace", discover: "Inspecting repository", plan: "Planning the change", implement: "Implementing", review: "Reviewing changes", verify: "Running verification", publish: "Publishing pull request", reflect: "Recording learnings", approval: "Awaiting approval", questions: "Waiting for your answer" };

export function activeAttempt(runs: RequestRow[], current: RequestRow) {
  return runs.find((run) => run.id !== current.id && ACTIVE.has(run.status) && run.target === current.target && run.body === current.body && run.requester === current.requester);
}

export function activeDuration(seconds = 0): string {
  if (seconds === 0) return "Not started";
  if (seconds < 1) return "Less than a second";
  if (seconds < 60) return `${Math.round(seconds)} seconds`;
  return `${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`;
}

export function LiveRunPanel({ view, id, showTitle }: { view: RunView; id: string; showTitle: boolean }) {
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<"overview" | "activity" | "changes">("overview");
  const [runtime, setRuntime] = useState<RuntimeInfo | null>(null);
  const session = useSession();
  const navigate = useNavigate();
  const approver = session.principal?.roles.some((role) => role === "approver" || role === "admin");
  const administrator = session.principal?.roles.includes("admin");
  const beforeCoding = view.request.status === "failed" && !view.thread_id && !view.pending_operation;
  const newer = activeAttempt(session.runs, view.request);
  const plan = view.plan_details;
  const receipts = view.events.filter((event) => event.type === "skills.applied");

  useEffect(() => {
    let active = true;
    api.runtime().then((value) => { if (active) setRuntime(value); }).catch(() => {});
    return () => { active = false; };
  }, [id]);

  async function act(operation: () => Promise<unknown>) {
    setBusy(true); setError(null);
    try { await operation(); setAnswer(""); }
    catch (err) { setError(err instanceof Error ? err.message : "The action could not be completed."); }
    finally { setBusy(false); }
  }
  async function retry() {
    await act(async () => {
      const existing = activeAttempt(await api.requests(), view.request);
      if (existing) { navigate(`/runs/${existing.id}`); return; }
      const currentRuntime = await api.runtime();
      if (!currentRuntime.ready) throw new Error("Save an available provider and model in Settings before retrying.");
      const created = await api.createRequest(view.request.title, view.request.body, view.request.target);
      await session.refresh();
      navigate(`/runs/${created.id}`);
    });
  }

  const title = beforeCoding ? "Stopped before coding" : view.request.status === "failed" ? "This attempt needs attention" : view.request.status === "killed" ? "Execution was stopped" : view.request.status === "completed" ? "Work completed" : STAGES[view.stage ?? ""] ?? "Request queued";
  const StatusIcon = view.failure || view.request.status === "killed" ? AlertCircle : view.request.status === "completed" ? CheckCircle2 : view.request.status === "parked" || view.request.status === "awaiting_approval" ? MessageSquare : LoaderCircle;

  return (
    <div className="space-y-6">
      <header>
        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
          <span className="font-mono">RUN {id.slice(0, 8)}</span><span aria-hidden="true">/</span>
          <time dateTime={view.request.created_at}>{formatWhen(view.request.created_at)}</time>
          <button aria-label="Copy run ID" title="Copy run ID" className="rounded p-1 hover:bg-[var(--card)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]" onClick={async () => {
            try { await navigator.clipboard.writeText(id); setCopied(true); } catch { setError("The run ID could not be copied."); }
          }}>{copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}</button>
          {copied && <span role="status">Copied</span>}
        </div>
        {showTitle && <h1 className="mt-3 max-w-4xl break-words text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">{view.request.title}</h1>}
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <Badge tone={statusTone(view.request.status)}>{view.request.status.replaceAll("_", " ")}</Badge>
          <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">·</span>
          <span className="flex items-center gap-1.5 text-xs text-zinc-500"><CircleIndicator />Live execution</span>
          <span className="text-zinc-300 dark:text-zinc-700" aria-hidden="true">·</span>
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-zinc-500"><GitBranch className="h-3.5 w-3.5 shrink-0" />{repoLabel(view.request.target)}</span>
        </div>
      </header>

      <section className={cn("rounded-xl border bg-[var(--card)] p-5 sm:p-6", view.failure ? "border-red-200 dark:border-red-900/70" : "border-[var(--line)]")} aria-label="Run status">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
          <div className="flex min-w-0 gap-3.5">
            <div className={cn("mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", view.failure ? "bg-red-50 text-red-600 dark:bg-red-950/40 dark:text-red-300" : "bg-[var(--paper)] text-[var(--accent)]")}><StatusIcon className={cn("h-5 w-5", view.request.status === "running" && "animate-spin motion-reduce:animate-none")} /></div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold">{title}</h2>
              <p className="mt-1.5 max-w-2xl text-sm leading-6 text-zinc-500">{beforeCoding ? "This attempt ended during setup. No coding session was started." : view.pending_operation && view.failure ? "The last operation has an uncertain outcome. Reconcile the existing session before starting another attempt." : view.failure ? "Review the recorded issue below before choosing your next action." : view.request.status === "completed" ? "Review the recorded verification and delivery evidence below." : "The factory is preserving context in one coding session. This page updates automatically."}</p>
              {view.failure && <details className="mt-3"><summary className="cursor-pointer text-xs font-medium text-zinc-500 hover:text-[var(--ink)]">Recorded error</summary><pre className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-[var(--paper)] p-3 text-xs leading-5">{view.failure}</pre></details>}
            </div>
          </div>
          <div className="shrink-0">
            {beforeCoding && newer ? <Button asChild><Link to={`/runs/${newer.id}`}>View active attempt<ArrowRight className="h-4 w-4" /></Link></Button> : beforeCoding && runtime?.ready ? <Button disabled={busy} onClick={() => void retry()}><RotateCcw className="h-4 w-4" />{busy ? "Starting…" : "Retry request"}</Button> : beforeCoding ? <Button asChild variant="secondary"><Link to="/settings"><Settings2 className="h-4 w-4" />Configure runtime</Link></Button> : view.failure && view.pending_operation && administrator ? <Button asChild variant="secondary"><Link to="/operations">Inspect recovery<ArrowRight className="h-4 w-4" /></Link></Button> : null}
          </div>
        </div>
        {beforeCoding && newer && <p className="mt-4 border-t border-[var(--line)] pt-4 text-xs text-zinc-500">A newer attempt for this request is {newer.status.replaceAll("_", " ")}. This page preserves the earlier failure.</p>}
        {beforeCoding && !newer && runtime?.ready && <p className="mt-4 flex items-center gap-2 border-t border-[var(--line)] pt-4 text-xs text-[var(--good)]"><ShieldCheck className="h-4 w-4 shrink-0" />A provider and model are now configured for new attempts.</p>}
      </section>
      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">{error}</p>}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0">
          <div role="tablist" aria-label="Run details" className="flex gap-6 border-b border-[var(--line)]">
            {([{ id: "overview", label: "Overview", icon: ListChecks }, { id: "activity", label: `Activity (${view.events.length})`, icon: Clock3 }, { id: "changes", label: "Changes", icon: FileCode2 }] as const).map(({ id: key, label, icon: Icon }) => (
              <button key={key} id={`${id}-${key}-tab`} role="tab" aria-selected={tab === key} aria-controls={`${id}-${key}-panel`} onClick={() => setTab(key)} tabIndex={tab === key ? 0 : -1}
                onKeyDown={(event) => {
                  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
                  event.preventDefault();
                  const buttons = Array.from(event.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
                  const index = buttons.indexOf(event.currentTarget);
                  const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + buttons.length) % buttons.length;
                  buttons[next].focus(); buttons[next].click();
                }} disabled={key === "changes" && !view.diff}
                className={cn("flex items-center gap-2 border-b-2 pb-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:opacity-40", tab === key ? "border-[var(--accent)] text-[var(--ink)]" : "border-transparent text-zinc-500 hover:text-[var(--ink)]")}><Icon className="h-3.5 w-3.5" aria-hidden="true" />{label}</button>
            ))}
          </div>
          <div role="tabpanel" id={`${id}-${tab}-panel`} aria-labelledby={`${id}-${tab}-tab`} className="pt-6">
            {tab === "overview" && <div className="space-y-7">
              {view.request.status === "parked" && <section className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-5"><SectionTitle icon={<MessageSquare className="h-4 w-4" />}>Your input is needed</SectionTitle>{view.questions.map((question, index) => <p key={index} className="mt-3 text-sm leading-6">{question.text}</p>)}<form className="mt-4" onSubmit={(event) => { event.preventDefault(); void act(() => api.answer(id, answer)); }}><label className="text-xs font-medium text-zinc-500" htmlFor={`answer-${id}`}>Your answer</label><textarea id={`answer-${id}`} value={answer} onChange={(event) => setAnswer(event.target.value)} className="mt-2 block min-h-28 w-full rounded-lg border border-[var(--line)] bg-transparent p-3 text-sm outline-none focus:border-[var(--accent)] focus:ring-1 focus:ring-[var(--accent)]" required /><Button className="mt-3" disabled={busy || !answer.trim()}>Send answer<ArrowRight className="h-4 w-4" /></Button></form></section>}
              <section><SectionTitle icon={<MessageSquare className="h-4 w-4" />}>Original request</SectionTitle><p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-zinc-500">{view.request.body}</p></section>
              {plan && <section className="rounded-xl border border-[var(--line)] bg-[var(--card)] p-5 sm:p-6">
                <SectionTitle icon={<ListChecks className="h-4 w-4" />}>Implementation plan</SectionTitle>
                <p className="mt-3 text-sm leading-6 text-zinc-500">{plan.summary}</p>
                <ol className="mt-5 space-y-3">{view.steps.map((step, index) => <li key={step.id ?? index} className="flex gap-3 text-sm leading-6"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--paper)] text-[11px] font-medium text-zinc-500">{index + 1}</span><span>{step.goal}</span></li>)}</ol>
                <h3 className="mt-6 text-xs font-semibold text-zinc-500">Acceptance criteria</h3>
                <ul className="mt-3 space-y-2">{plan.acceptance_criteria.map((criterion) => <li key={criterion} className="flex gap-2 text-sm leading-6"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-zinc-400" />{criterion}</li>)}</ul>
                {plan.preserve.length > 0 && <p className="mt-4 text-sm leading-6 text-zinc-500">Preserve: {plan.preserve.join("; ")}</p>}
                {plan.rollback.length > 0 && <p className="mt-3 text-sm leading-6 text-zinc-500">Rollback: {plan.rollback.join("; ")}</p>}
                {plan.base_initialization && <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">Approval also authorizes creating the initial {plan.base_initialization.branch} branch in this empty repository. An existing branch will not be overwritten.</p>}
                <details className="mt-5 border-t border-[var(--line)] pt-4" open={view.request.status === "awaiting_approval"}><summary className="cursor-pointer text-xs font-medium text-zinc-500">{view.request.status === "awaiting_approval" ? "Commands to approve" : "Verification plan"}</summary>{plan.verification.map((argv, index) => <pre key={index} className="mt-3 overflow-x-auto rounded-md bg-[var(--paper)] p-3 text-xs">{JSON.stringify(argv)}</pre>)}{view.baseline?.map((entry, index) => <p key={index} className="mt-2 break-all font-mono text-[11px] text-zinc-500">Baseline · {JSON.stringify(entry.argv)}</p>)}</details>
                {view.request.status === "awaiting_approval" && <div className="mt-5 border-t border-[var(--line)] pt-5">{view.approval_reason && <p className="mb-4 text-sm text-zinc-500">{view.approval_reason}</p>}{approver ? <div className="flex flex-wrap gap-2"><Button disabled={busy} onClick={() => void act(() => api.decide(id, "approve"))}>{view.approval_next ? "Approve verified changes" : "Approve plan and commands"}<ArrowRight className="h-4 w-4" /></Button><Button variant="secondary" disabled={busy} onClick={() => void act(() => api.decide(id, "reject"))}>Reject</Button></div> : <p className="text-sm text-zinc-500">An approver must review this plan.</p>}</div>}
              </section>}
              {!!view.verification?.length && <section><SectionTitle icon={<ShieldCheck className="h-4 w-4" />}>Verification evidence</SectionTitle><p className="mt-2 break-all font-mono text-[11px] text-zinc-500">Commit {view.verified_sha}</p><div className="mt-4 divide-y divide-[var(--line)] rounded-xl border border-[var(--line)] bg-[var(--card)]">{view.verification.map((entry, index) => <div key={index} className="p-4"><div className="flex items-start gap-3"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--good)]" /><code className="min-w-0 break-all text-xs leading-5">{JSON.stringify(entry.argv)}</code><span className="ml-auto shrink-0 text-[11px] text-[var(--good)]">Exit {entry.exit_code}</span></div><p className="mt-2 pl-7 font-mono text-[10px] text-zinc-400">Output SHA-256 {entry.output_sha256.slice(0, 20)}…</p></div>)}</div></section>}
              {view.prs.map((pull) => <a key={pull.url} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--card)] p-5 text-sm font-medium hover:border-[var(--accent)]" href={pull.url} target="_blank" rel="noreferrer"><span className="flex items-center gap-3"><GitPullRequest className="h-5 w-5 text-[var(--good)]" />Review pull request #{pull.number}</span><ArrowRight className="h-4 w-4" /></a>)}
              {view.ci && <p className="text-xs text-zinc-500">GitHub checks: {view.ci.status.replaceAll("_", " ")}{view.ci.failed.length ? ` · ${view.ci.failed.join(", ")}` : ""}</p>}
              {view.learning_proposal && <Link className="flex items-center gap-2 text-xs text-[var(--accent)]" to="/operations">Review the proposed workflow improvement<ChevronRight className="h-3.5 w-3.5" /></Link>}
            </div>}
            {tab === "activity" && <section><SectionTitle icon={<Clock3 className="h-4 w-4" />}>Recorded activity</SectionTitle>{view.events.length ? <ol className="mt-5 space-y-0">{view.events.map((event, index) => <li key={event.id} className="relative flex gap-4 pb-6"><div className="relative pt-1"><span className="relative z-10 block h-2 w-2 rounded-full bg-zinc-400" />{index < view.events.length - 1 && <span className="absolute left-[3px] top-3 h-full w-px bg-[var(--line)]" />}</div><div className="min-w-0 flex-1"><p className="text-sm font-medium capitalize">{eventLabel(event.type)}</p><time dateTime={event.created_at} className="mt-1 block text-[11px] text-zinc-500">{formatWhen(event.created_at)}</time></div></li>)}</ol> : <p className="mt-3 text-sm text-zinc-500">No events have been recorded yet.</p>}{receipts.length > 0 && <details className="mt-5 border-t border-[var(--line)] pt-4"><summary className="cursor-pointer text-xs font-medium text-zinc-500">Inspect skill delivery receipts</summary>{receipts.map((event) => <pre key={event.id} className="mt-3 overflow-x-auto rounded-lg bg-[var(--card)] p-3 text-xs">{JSON.stringify(event.payload, null, 2)}</pre>)}</details>}</section>}
            {tab === "changes" && <section><SectionTitle icon={<FileCode2 className="h-4 w-4" />}>Actual Git diff</SectionTitle><pre className="mt-4 max-h-[70vh] overflow-auto rounded-xl border border-[var(--line)] bg-[var(--card)] p-4 text-xs leading-6">{view.diff}</pre></section>}
          </div>
        </div>

        <aside className="min-w-0 rounded-xl border border-[var(--line)] bg-[var(--card)] p-5" aria-label="Execution context">
          <h2 className="text-xs font-semibold">Execution context</h2>
          <dl className="mt-5 space-y-5">
            <Context label="Current stage">{beforeCoding ? "Stopped during setup" : view.stage === "done" ? view.request.status === "completed" ? "Completed" : "Stopped" : STAGES[view.stage ?? ""] ?? "Queued"}</Context>
            <Context label="Active runtime">{activeDuration(view.active_seconds)}</Context>
            <Context label="Model">{view.model ?? (beforeCoding ? "Not used in this attempt" : "Pending selection")}</Context>
            <Context label="Repository">{repoLabel(view.request.target)}</Context>
            {view.thread_id && <Context label="Session"><span className="font-mono text-[11px]">{view.thread_id}</span></Context>}
            <Context label="Provider cost"><span>Unavailable</span><p className="mt-1 text-[11px] leading-5 text-zinc-400">Billing data is not reported by this integration.</p></Context>
          </dl>
          <div className="mt-5 border-t border-[var(--line)] pt-4"><p className="text-[11px] leading-5 text-zinc-400">This page records one attempt. Runtime setting changes apply to new attempts.</p><Link to="/settings" className="mt-3 flex items-center gap-1.5 text-xs text-[var(--accent)]"><Settings2 className="h-3.5 w-3.5" />Runtime settings</Link></div>
        </aside>
      </div>
    </div>
  );
}

function CircleIndicator() { return <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />; }
function SectionTitle({ children, icon }: { children: ReactNode; icon: ReactNode }) { return <h2 className="flex items-center gap-2 text-sm font-semibold"><span className="text-zinc-400" aria-hidden="true">{icon}</span>{children}</h2>; }
function Context({ label, children }: { label: string; children: ReactNode }) { return <div><dt className="text-[11px] text-zinc-500">{label}</dt><dd className="mt-1.5 break-words text-xs font-medium leading-5 [overflow-wrap:anywhere]">{children}</dd></div>; }
