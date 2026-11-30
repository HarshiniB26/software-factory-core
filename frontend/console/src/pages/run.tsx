import { ChevronLeft } from "lucide-react";
import { RunPanel } from "@/components/run-panel";
import { Link, useParams } from "react-router-dom";

export function RunPage() {
  const { id } = useParams();
  if (!id) return null;
  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
      <Link to="/runs" className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-[var(--ink)]">
        <ChevronLeft className="h-3.5 w-3.5" />All runs
      </Link>
      <div className="mt-5">
        <RunPanel id={id} showTitle />
      </div>
    </div>
  );
}
