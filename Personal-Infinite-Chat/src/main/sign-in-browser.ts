import type { SignInBrowserState } from "../shared/api.js";

interface Attempt {
  url: string | null;
  cancelled: boolean;
}

export class SignInBrowser {
  private attempt: Attempt | null = null;
  private readonly launch: (url: string) => Promise<void>;
  private readonly copyText: (url: string) => void;
  private readonly publish: (state: SignInBrowserState) => void;

  constructor(launch: (url: string) => Promise<void>, copyText: (url: string) => void,
    publish: (state: SignInBrowserState) => void) {
    this.launch = launch;
    this.copyText = copyText;
    this.publish = publish;
  }

  async run<T>(signIn: () => Promise<T>): Promise<T> {
    if (this.attempt) throw {code:"connection_busy"};
    this.attempt = {url:null,cancelled:false};
    try {
      this.publish("preparing");
      return await signIn();
    } finally {
      this.attempt = null;
      this.publish("idle");
    }
  }

  async open(url: string): Promise<void> {
    const attempt = this.attempt;
    if (!attempt || attempt.cancelled) throw {code:"cancelled"};
    let target: URL;
    try { target = new URL(url); } catch { throw {code:"discovery_failed"}; }
    if (target.origin !== "https://auth.openai.com" || target.username || target.password)
      throw {code:"discovery_failed"};

    attempt.url = target.href;
    // Keep the official SIWC callback active if Windows rejects the default browser.
    this.publish("opening");
    let state: SignInBrowserState = "waiting";
    try { await this.launch(target.href); }
    catch { state = "browser_unavailable"; }
    if (this.attempt === attempt && !attempt.cancelled) this.publish(state);
  }

  copy(): void {
    const url = this.attempt?.url;
    if (!url) throw {code:"sign_in_link_unavailable"};
    this.copyText(url);
  }

  cancel(): void {
    if (!this.attempt) return;
    this.attempt.cancelled = true;
    this.attempt.url = null;
    this.publish("idle");
  }
}
