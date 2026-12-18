import { useEffect, useState } from "react";

interface Pic2Status {
  version: string;
  phase: string;
  agentRuntime: string;
  osSandbox: string;
}

declare global {
  interface Window {
    pic2: {
      getStatus(): Promise<Pic2Status>;
    };
  }
}

export default function App() {
  const [status, setStatus] = useState<Pic2Status | null>(null);

  useEffect(() => {
    void window.pic2.getStatus().then(setStatus);
  }, []);

  return (
    <main className="shell">
      <section className="card">
        <div className="eyebrow">PERSONAL INFINITE CHAT</div>
        <h1>PIC2</h1>
        <p className="subtitle">Persistent conversations. Native tools. Local-first Agent.</p>
        <div className="status">
          <span className="dot" />
          <span>{status?.phase ?? "Starting..."}</span>
        </div>
        <dl>
          <div><dt>Version</dt><dd>{status?.version ?? "—"}</dd></div>
          <div><dt>Agent Runtime</dt><dd>{status?.agentRuntime ?? "—"}</dd></div>
          <div><dt>Windows isolation</dt><dd>{status?.osSandbox ?? "—"}</dd></div>
        </dl>
        <p className="notice">M1 foundation build. Live Providers and local execution are not enabled yet.</p>
      </section>
    </main>
  );
}
