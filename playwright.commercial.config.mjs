import { defineConfig } from '@playwright/test';
// E2E advisory (QA_E2E_POLICY.md). BASE_URL apunta a un entorno con Stripe Test Mode.
export default defineConfig({ testDir: './tests/e2e', testMatch: /commercial-modules\.spec\.mjs/, use: { baseURL: process.env.BASE_URL ?? 'http://127.0.0.1:3100' }, reporter: [['list']] });
