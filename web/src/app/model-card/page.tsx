"use client";

import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { fetchMeta } from "@/lib/api";
import type { ModelMeta } from "@/lib/types";

export default function ModelCardPage() {
  const [meta, setMeta] = useState<ModelMeta | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    fetchMeta(ctrl.signal)
      .then(setMeta)
      .catch((e) => {
        if (e.name !== "AbortError") setErr(e.message || "Could not load metadata");
      });
    return () => ctrl.abort();
  }, []);

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader active="model-card" />
      <main className="page-settle flex-1 mx-auto w-full max-w-4xl px-4 py-10 space-y-10">
        <header className="space-y-2 border-b pb-6" style={{ borderColor: "var(--rule-strong)" }}>
          <p className="font-mono-data text-xs" style={{ color: "var(--fg-muted)" }}>
            Lab checkpoint datasheet
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight" style={{ color: "var(--fg)" }}>
            Model Card
          </h1>
          <p className="text-sm leading-relaxed max-w-2xl" style={{ color: "var(--fg-muted)" }}>
            Live metadata from the checkpoint loaded in Lab Mode, trained with{" "}
            <a
              href="https://github.com/karpathy/nanochat"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-4"
              style={{ color: "var(--action-text)" }}
            >
              karpathy/nanochat
            </a>{" "}
            (MIT). Not a logistics product.
          </p>
        </header>

        {err ? (
          <div
            role="alert"
            className="border-l-2 pl-4 py-1 text-sm"
            style={{ borderColor: "var(--err-border)", color: "var(--err-fg)", backgroundColor: "var(--err-bg)" }}
          >
            Backend metadata unavailable ({err}). Start the FastAPI server to inspect checkpoint details.
          </div>
        ) : null}

        {meta ? (
          <div className="space-y-10">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 text-sm">
              {[
                ["Checkpoint", `${meta.model_tag} (step ${meta.model_step})`, "var(--data-teal-text)"],
                ["Parameters", meta.param_count.toLocaleString(), "var(--fg)"],
                ["Validation BPB", String(meta.val_bpb ?? "N/A"), "var(--data-purple-text)"],
                ["Runtime", `${meta.device} (${meta.compute_dtype})`, "var(--fg)"],
              ].map(([label, val, color]) => (
                <div key={label} className="border-b pb-3" style={{ borderColor: "var(--rule)" }}>
                  <dt className="text-xs" style={{ color: "var(--fg-muted)" }}>{label}</dt>
                  <dd className="font-mono-data font-medium mt-1" style={{ color }}>{val}</dd>
                </div>
              ))}
              <div className="sm:col-span-2 border-b pb-3" style={{ borderColor: "var(--rule)" }}>
                <dt className="text-xs" style={{ color: "var(--fg-muted)" }}>Checkpoint SHA-256</dt>
                <dd className="font-mono-data text-xs break-all mt-1" style={{ color: "var(--fg)" }}>
                  {meta.checkpoint_sha256}
                </dd>
              </div>
              <div className="sm:col-span-2 border-b pb-3" style={{ borderColor: "var(--rule)" }}>
                <dt className="text-xs" style={{ color: "var(--fg-muted)" }}>Upstream commit</dt>
                <dd className="font-mono-data text-xs break-all mt-1" style={{ color: "var(--fg)" }}>
                  {meta.source_commit} ({meta.source_license})
                </dd>
              </div>
            </dl>

            <section className="space-y-3">
              <h2 className="font-mono-data text-xs uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>
                Known limits
              </h2>
              <ul className="text-sm list-disc pl-5 space-y-1.5" style={{ color: "var(--fg-muted)" }}>
                {meta.limits.map((lim) => (
                  <li key={lim}>{lim}</li>
                ))}
              </ul>
            </section>

            <section className="space-y-3">
              <h2 className="font-mono-data text-xs uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>
                Datasets &amp; licenses
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b" style={{ borderColor: "var(--rule-strong)" }}>
                      <th className="py-2 pr-4 font-semibold">Dataset</th>
                      <th className="py-2 pr-4 font-semibold">Role</th>
                      <th className="py-2 font-semibold">License</th>
                    </tr>
                  </thead>
                  <tbody>
                    {meta.datasets.map((ds) => (
                      <tr key={ds.name} className="border-b" style={{ borderColor: "var(--rule)" }}>
                        <td className="py-2.5 pr-4 font-mono-data" style={{ color: "var(--fg)" }}>{ds.name}</td>
                        <td className="py-2.5 pr-4" style={{ color: "var(--fg-muted)" }}>{ds.role}</td>
                        <td className="py-2.5" style={{ color: "var(--data-teal-text)" }}>{ds.license}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        ) : !err ? (
          <div className="flex items-center gap-2 font-mono-data text-xs" style={{ color: "var(--fg-muted)" }}>
            <span className="meter-bar" />
            <span className="meter-bar" />
            <span className="meter-bar" />
            <span className="ml-1">Loading metadata...</span>
          </div>
        ) : null}
      </main>
      <SiteFooter />
    </div>
  );
}
