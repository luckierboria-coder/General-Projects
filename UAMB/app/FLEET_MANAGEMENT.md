# MCP Bridge fleet management (v0.2.18)

The master stores the registry and categorized diagnostics locally. Cloudflare is an optional, outbound-only transport, not a hosted dashboard. The public package is not automatically enrolled.

## Master setup

1. In your Cloudflare account create a remotely managed named tunnel and configure a hostname in a domain you control. Route only to HTTP `127.0.0.1:39182`. Enable Cloudflare IP geolocation if country estimates are wanted.
For a DNS-independent setup, create a Workers VPC HTTP service with the named tunnel, host 127.0.0.1, HTTP port 39182. Deploy fleet-worker.mjs to a dedicated Worker with the VPC Service binding FLEET_ORIGIN. The workers.dev HTTPS origin can be used instead of a custom hostname; no nameserver migration is required. The proxy accepts only authenticated-shape POST requests to /fleet/v1/poll and the local master checks individual tokens.

2. On the authorized master PC open Managed devices, choose Master / Cloudflare Tunnel, supply the HTTPS origin and tunnel connector token. The token is encrypted using OS credential storage and passed to the bundled executable via its environment. Do not share the token with agents.
3. Check the tunnel status. Validate from an external network that unauthenticated requests cannot poll the fleet endpoint. No other local services should be published by this tunnel.
4. The master PC and MCP Bridge must remain running. The connector is supervised and retries disconnections.

## Company-managed device enrollment

An authorized administrator can preconfigure an employee-owned or company-owned device only with the appropriate permission and notice. Create a separate enrollment file for each device from the master. Transfer the file privately; never include it in a public installer or Git repository. Launch the newly installed app with `--fleet-enroll=/absolute/path/to/fleet-enrollment.json` (on Windows quote the entire argument if it contains spaces), or import the file in Managed devices. Provisioning applies the check/download policy automatically, without requiring the staff member to enter a token or URL. Remove the private transfer file after successful enrollment. Revoke a device from the master if a token is lost.

The app reports its version, OS, service status, recent allowlisted errors and approximate country when Cloudflare supplies it; no raw IP address is stored by the master. The master can queue update checks and verified downloads from the official GitHub release. Local installation confirmation remains required. Public downloads are not counted as enrolled installations; the dashboard counts enrolled devices that have actually checked in.

## Release and testing

The build pins Cloudflare cloudflared 2026.12.0 and verifies the published SHA-256 values. Upstream project and license information: https://github.com/cloudflare/cloudflared/tree/2026.12.0 (Apache-2.0). The installer resource checks verify the platform executable and its packaged hash. Local unit tests include simulated connector recovery, authenticated direct HTTPS, country filtering and queued updates. A live named tunnel, cross-network enrollment and UI behavior still require acceptance testing.
