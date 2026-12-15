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
  assert.match(shell, /<WorkspaceSurfaceProvider><PageMotion><MobileOperationalBoundary path=\{path\} home="\/inicio\?vista=alumno">\{children\}<\/MobileOperationalBoundary><\/PageMotion><\/WorkspaceSurfaceProvider>/);
  const publicBranch = shell.slice(shell.indexOf('  if (\n    publicPaths.some'), shell.indexOf('  const requested = workspaceOrganizationFromRoute(path);'));
  const workspaceBranch = shell.slice(shell.indexOf('  const requested = workspaceOrganizationFromRoute(path);'));
  assert.match(publicBranch, /<PageMotion>\{children\}<\/PageMotion>/);
  assert.doesNotMatch(publicBranch, /WorkspaceSurfaceProvider|vivo-announcement-region/);
  assert.match(workspaceBranch, /<WorkspaceSurfaceProvider><PageMotion><MobileOperationalBoundary path=\{path\} home="\/inicio\?vista=alumno">\{children\}<\/MobileOperationalBoundary><\/PageMotion><\/WorkspaceSurfaceProvider>/);
  assert.match(workspaceBranch, /className="vivo-announcement-region"/);
  assert.match(shell, /publicPaths\s*=\s*\[/);
  assert.match(shell, /"\/",/);
  assert.match(shell, /import PublicHeader from "\.\/public-header"/);
});

test('announcements render in the authenticated content column, not above the entire shell', () => {
  const root = file('app/layout.tsx');
  const shell = file('app/components/vivo-shell.tsx');
  const css = file('app/workspace-public-surface.css');

  assert.match(root, /announcements=\{user \? <AnnouncementBanners\/> : null\}/);
  assert.doesNotMatch(root, /\{user&&<AnnouncementBanners\/>\}/);
  assert.match(shell, /className="vivo-toolbar"/);
  assert.match(shell, /className="vivo-announcement-region">\{announcements\}/);
  const publicBranch = shell.slice(shell.indexOf('  if (\n    publicPaths.some'), shell.indexOf('  const requested = workspaceOrganizationFromRoute(path);'));
  const workspaceBranch = shell.slice(shell.indexOf('  const requested = workspaceOrganizationFromRoute(path);'));
  assert.doesNotMatch(publicBranch, /announcements|WorkspaceSurfaceProvider/);
  assert.ok(workspaceBranch.indexOf('className="vivo-toolbar"') < workspaceBranch.indexOf('className="vivo-announcement-region"'));
  assert.ok(workspaceBranch.indexOf('className="vivo-announcement-region"') < workspaceBranch.indexOf('<WorkspaceSurfaceProvider>'));
  assert.match(css, /\.vivo-content \.vivo-announcement-region \.announcement-stack/);
  assert.match(css, /\.vivo-content \.public-site--workspace/);
});
