# Cloudflare coding agent setup for Garciloga

## Origin
Official Cloudflare agent setup: https://developers.cloudflare.com/agent-setup/prompt.md
Official Codex guide: https://developers.cloudflare.com/agent-setup/codex/

## Repository preparation
The project-level `.codex/config.toml` registers the Cloudflare Code Mode MCP endpoint `https://mcp.cloudflare.com/mcp` for **Codex only** when the repository is trusted. This does **not** authenticate the owner's Cloudflare account and does **not** connect Cloudflare to ordinary ChatGPT conversations.

## Finish in the user's Codex agent
1. Open Garciloga in Codex CLI or desktop app, and trust the project when prompted.
2. Install the **Cloudflare** plugin through Codex `/plugins` (recommended by the official Codex page); this adds Cloudflare Skills. Alternatively, Cloudflare's generic agent setup specifies `npx -y skills add cloudflare/skills --skill '*' --yes --global` on the machine hosting the agent.
3. Start Codex and run `codex mcp list` or check the MCP indicator in the app to verify the configured `cloudflare` server.
4. Authenticate **your own Cloudflare account** with `codex mcp login cloudflare`, or sign in through the desktop agent prompt. Approve minimum necessary scopes in the Cloudflare OAuth screen. This step is interactive and cannot be performed by the GitHub repository.
5. Verify account access by asking Codex to list accessible Cloudflare accounts or inspect a harmless read-only resource.

## Guardrails for Garciloga
- This setup has no secret, API key, account ID, billing setting, or production deployment.
- Do not commit Cloudflare credentials, personal tokens, environment files, or OAuth codes.
- For Nara, Workers AI will be a **separate integration** requiring an account with Workers AI entitlement; the coding-agent MCP alone does not provide inference capacity or connect Nara to Workers AI.
- Begin with read-only or QA work. Do not migrate garciloga.com DNS, publish Workers, buy paid plans, or change production settings as part of onboarding.
- Keep existing Vercel hosting unchanged.

## If using only ChatGPT
The current ChatGPT session does not have a Cloudflare plugin installed. Codex's local project MCP config does not add tools to this ChatGPT session; a compatible ChatGPT integration must be installed and OAuth-authorized separately when available.
