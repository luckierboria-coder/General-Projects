import { useEffect, useState } from "react";
import type { PicStatus } from "../../shared/api.js";

export default function App(): React.JSX.Element {
  const [status, setStatus] = useState<PicStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    window.pic.getStatus()
      .then(setStatus)
      .catch((reason: unknown) => {
        setError(reason instanceof Error ? reason.message : "Unable to read application status.");
      });
  }, []);

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">∞</div>
          <div>
            <div className="brand-name">PIC</div>
            <div className="brand-caption">PERSONAL INFINITE CHAT</div>
          </div>
        </div>
        <button className="new-chat" type="button" disabled>
          <span>＋</span> New chat
        </button>
        <div className="sidebar-section-label">WORKSPACES</div>
        <div className="empty-list">Conversation management is coming in M0.2.</div>
        <div className="sidebar-footer">
          <div className="profile-avatar">A</div>
          <div className="profile-label">
            <strong>Local profile</strong>
            <span>Private on this device</span>
          </div>
          <span className="settings-icon">⚙</span>
        </div>
      </aside>

      <section className="main-panel">
        <header className="topbar">
          <div className="breadcrumb">Personal workspace <span>/</span> New conversation</div>
          <div className="connection-state">
            <i className={status?.ready ? "status-dot ready" : "status-dot"} />
            {status?.ready ? "Local storage ready" : "Initializing"}
          </div>
        </header>

        <div className="welcome">
          <div className="welcome-symbol">∞</div>
          <div className="eyebrow">PERSISTENT CONVERSATION ENGINE</div>
          <h1>A conversation<br /><em>without an ending.</em></h1>
          <p>
            Your complete history stays on this device. Context management and long-term
            memory will keep conversations moving as they grow.
          </p>
          <div className="milestones">
            <div><span className="milestone-number">01</span><strong>Persistent history</strong><small>Database foundation</small></div>
            <div><span className="milestone-number">02</span><strong>Continuous context</strong><small>Automatic compaction</small></div>
            <div><span className="milestone-number">03</span><strong>Long-term memory</strong><small>History retrieval</small></div>
          </div>
          <div className="system-note">
            {error ? <span className="error-text">{error}</span> : status
              ? <>M0 foundation initialized · schema v{status.schemaVersion} · app v{status.appVersion}</>
              : "Starting local database…"}
          </div>
        </div>
      </section>
    </main>
  );
}
