"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";

interface JobRow {
  id: string;
  job_type: string;
  source: string;
  state: string;
  attempts: number;
  sanitized_error: string | null;
  created_at: string;
}

interface DriveRow {
  id: string;
  event_id: string;
  folder_id: string;
  status: string;
  last_synced_at: string | null;
  last_error: string | null;
}

interface ReportRow {
  id: string;
  event_id: string;
  photo_id: string;
  request_type: string;
  reason: string;
  status: string;
  created_at: string;
}

const RETRYABLE_JOB_TYPES = new Set(["face_index", "drive_backfill", "drive_delta", "purge"]);

export function OperationsClient({
  jobs,
  driveConnections,
  reports,
}: {
  jobs: JobRow[];
  driveConnections: DriveRow[];
  reports: ReportRow[];
}) {
  const router = useRouter();
  const [msg, setMsg] = useState("");

  async function retryJob(id: string) {
    const res = await fetch(`/api/admin/jobs/${id}/retry`, { method: "POST" });
    if (res.ok) {
      setMsg("Job re-queued for retry.");
    } else {
      const data = (await res.json().catch(() => null)) as { error?: string } | null;
      setMsg(data?.error ?? "Failed to retry job.");
    }
    router.refresh();
  }

  async function handleReport(id: string, status: "resolved" | "dismissed", removePhoto: boolean) {
    const res = await fetch(`/api/admin/reports/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, remove_photo: removePhoto }),
    });
    setMsg(res.ok ? `Report ${status}.` : "Failed to update report.");
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Operations</h1>
        <p className="mt-1 text-sm text-[#5d6058]">
          Monitor processing jobs, Google Drive sync connections, and guest removal requests.
        </p>
      </div>

      {msg && (
        <div className="rounded-xl border border-[#d7d2c4] bg-[#fbf9f3] px-4 py-2.5 text-xs font-medium">
          {msg}
        </div>
      )}

      {/* Removal Reports */}
      <section className="overflow-hidden rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3]">
        <div className="border-b border-[#d7d2c4] px-5 py-3.5">
          <h2 className="text-sm font-semibold">Guest removal & wrong-match reports ({reports.length})</h2>
        </div>
        <div className="divide-y divide-[#e6e1d4]">
          {reports.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs">
              <div>
                <p className="font-medium capitalize">{r.request_type.replace("_", " ")} · {r.status}</p>
                <p className="text-[#5d6058]">{r.reason || "No extra note"} · {new Date(r.created_at).toLocaleString()}</p>
              </div>
              {r.status === "open" && (
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleReport(r.id, "resolved", true)}
                    className="rounded-lg bg-rose-600 px-2.5 py-1 font-medium text-white"
                  >
                    Hide photo & resolve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReport(r.id, "dismissed", false)}
                    className="rounded-lg border border-[#d7d2c4] px-2.5 py-1 font-medium"
                  >
                    Dismiss
                  </button>
                </div>
              )}
            </div>
          ))}
          {reports.length === 0 && (
            <p className="px-5 py-8 text-center text-xs text-[#5d6058]">No removal reports.</p>
          )}
        </div>
      </section>

      {/* Drive connections */}
      <section className="overflow-hidden rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3]">
        <div className="border-b border-[#d7d2c4] px-5 py-3.5">
          <h2 className="text-sm font-semibold">Google Drive connections ({driveConnections.length})</h2>
        </div>
        <div className="divide-y divide-[#e6e1d4]">
          {driveConnections.map((d) => (
            <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs">
              <div>
                <p className="font-mono font-medium">{d.folder_id}</p>
                <p className="text-[#5d6058]">
                  {d.last_error || `Last sync: ${d.last_synced_at ? new Date(d.last_synced_at).toLocaleString() : "Never"}`}
                </p>
              </div>
              <span className="rounded-full bg-[#ebe6d9] px-2.5 py-0.5 font-medium capitalize">
                {d.status.replace("_", " ")}
              </span>
            </div>
          ))}
          {driveConnections.length === 0 && (
            <p className="px-5 py-8 text-center text-xs text-[#5d6058]">No Drive folders linked yet.</p>
          )}
        </div>
      </section>

      {/* Ingest Jobs */}
      <section className="overflow-hidden rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3]">
        <div className="border-b border-[#d7d2c4] px-5 py-3.5">
          <h2 className="text-sm font-semibold">Processing queue ({jobs.length})</h2>
        </div>
        <div className="divide-y divide-[#e6e1d4]">
          {jobs.map((j) => (
            <div key={j.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs">
              <div>
                <p className="font-medium">{j.job_type} ({j.source}) · attempts: {j.attempts}</p>
                <p className="text-[#5d6058]">{j.sanitized_error || new Date(j.created_at).toLocaleString()}</p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-2.5 py-0.5 font-medium capitalize ${
                    j.state === "completed"
                      ? "bg-[#e7efe9] text-[#0e4332]"
                      : j.state === "failed" || j.state === "dead_letter"
                        ? "bg-rose-50 text-rose-700"
                        : "bg-[#ebe6d9] text-[#4c4f48]"
                  }`}
                >
                  {j.state}
                </span>
                {(j.state === "failed" || j.state === "dead_letter") &&
                  (RETRYABLE_JOB_TYPES.has(j.job_type) ? (
                    <button
                      type="button"
                      onClick={() => retryJob(j.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#d7d2c4] px-2.5 py-1 font-medium hover:bg-[#ebe6d9]"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Retry
                    </button>
                  ) : (
                    <span className="text-[11px] text-[#5d6058]">No automatic retry</span>
                  ))}
              </div>
            </div>
          ))}
          {jobs.length === 0 && (
            <p className="px-5 py-8 text-center text-xs text-[#5d6058]">Queue is empty.</p>
          )}
        </div>
      </section>
    </div>
  );
}
