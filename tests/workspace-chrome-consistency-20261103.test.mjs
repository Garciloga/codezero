import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const file = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('public marketing chrome is omitted when rendered inside the authenticated workspace', () => {
  const surface = file('app/components/workspace-surface.tsx');
  const publicLayout = file('app/(public)/layout.tsx');
  const shell = file('app/components/vivo-shell.tsx');

  assert.match(surface, /createContext\(false\)/);
  assert.match(surface, /useContext\(WorkspaceSurfaceContext\)/);
  assert.match(surface, /!insideWorkspace && header/);
  assert.match(surface, /!insideWorkspace && footer/);
  assert.match(publicLayout, /<PublicSurface/);
  assert.match(publicLayout, /header=\{<PublicHeader/);
  assert.match(publicLayout, /footer=\{<PublicFooter/);
  assert.match(shell, /<WorkspaceSurfaceProvider><PageMotion>\{children\}<\/PageMotion><\/WorkspaceSurfaceProvider>/);
  // The standalone/public branch remains outside this provider.
  assert.match(shell, /if\s*\(\s*publicPaths\.some/);
  assert.ok(shell.indexOf('if (\n    publicPaths.some') < shell.indexOf('<WorkspaceSurfaceProvider>'));
});

test('announcements render in the authenticated content column, not above the entire shell', () => {
  const root = file('app/layout.tsx');
  const shell = file('app/components/vivo-shell.tsx');
  const css = file('app/workspace-public-surface.css');

  assert.match(root, /announcements=\{user \? <AnnouncementBanners\/> : null\}/);
  assert.doesNotMatch(root, /\{user&&<AnnouncementBanners\/>\}/);
  assert.match(shell, /className="vivo-toolbar"/);
  assert.match(shell, /className="vivo-announcement-region">\{announcements\}/);
  assert.ok(shell.indexOf('className="vivo-toolbar"') < shell.indexOf('className="vivo-announcement-region"'));
  assert.ok(shell.indexOf('className="vivo-announcement-region"') < shell.indexOf('<WorkspaceSurfaceProvider>'));
  assert.match(css, /\.vivo-content \.vivo-announcement-region \.announcement-stack/);
  assert.match(css, /\.vivo-content \.public-site--workspace/);
});
