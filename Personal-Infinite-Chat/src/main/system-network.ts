/**
 * Installs the Electron Chromium fetch implementation for trusted main-process
 * provider traffic. Configure the OS proxy first; Chromium networking honors
 * Windows system proxy, PAC/WPAD and authenticated proxy settings.
 *
 * Call only after Electron's app-ready event. The SIWC DevKit and OpenAI SDK
 * consume global fetch, so this must be installed before any provider request.
 */
export async function installSystemNetworkFetch(
  configureSystemProxy: () => Promise<void>,
  chromiumFetch: typeof fetch
): Promise<void> {
  await configureSystemProxy();
  globalThis.fetch = chromiumFetch;
}
