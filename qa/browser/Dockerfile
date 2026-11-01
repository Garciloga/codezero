# Nara QA dedicated browser image. Never use this Dockerfile for the Garciloga web app.
# Publish to the codezero project's Vercel Container Registry once, then pin
# GARCILOGA_QA_BROWSER_IMAGE to the reviewed tag on the QA Preview branch.
FROM node:24-bookworm

ENV CI=1
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
WORKDIR /vercel/sandbox

# Package downloads happen when building the image, not during QA execution.
# Binaries and native libs are frozen into the published image.
RUN npm init -y \
 && npm install --no-audit --no-fund --save-exact \
      @playwright/test@1.62.1 @supabase/supabase-js@2.118.0 \
 && npx playwright install --with-deps chromium \
 && node -e "require('@playwright/test');require('@supabase/supabase-js')"

# Nonroot execution; the Sandbox may mount a managed writable workspace.
RUN mkdir -p /vercel/sandbox/scripts /vercel/sandbox/lib/qa-master /vercel/sandbox/reports/qa-master \
 && chmod -R a+rX /vercel/sandbox /ms-playwright
CMD ["node", "--version"]
