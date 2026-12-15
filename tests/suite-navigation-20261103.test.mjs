import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const source = path => readFileSync(new URL("../"+path, import.meta.url),"utf8");

test("public page keeps branded header with a compact suite mega menu",()=>{
  const header=source("app/components/public-header.tsx");
  const menu=source("app/components/public-suite-menu.tsx");
  const css=source("app/suite-navigation-20261103.css");
  assert.match(header,/className="public-brand g-brand-interactive"/);
  assert.match(header,/<AnimatedBrand key=\{pathname\}\/>/);
  assert.match(header,/className="public-nav public-desktop-nav suite-public-desktop-nav"/);
  assert.match(header,/<PublicSuiteMenu\/>/);
  assert.match(header,/className="public-mobile-menu public-mobile-menu--premium"/);
  assert.match(header,/\{navigation\}/); // native mobile fallback retains all links
  assert.doesNotMatch(header,/aria-label="Navegación pública">\{navigation\}/);
  for(const href of ["/","/overview","/soluciones","/productos","/garciloga-talent","/posiciones","/planes","/contact"]){
    assert.ok(header.includes('href: "'+href+'"'),"mobile navigation keeps "+href);
  }
  for(const href of ["/soluciones#academia","/soluciones#prisma","/soluciones#desarrollo","/garciloga-talent","/overview","/productos","/posiciones","/planes","/contact"]){
    assert.ok(menu.includes('href:"'+href+'"'),"mega menu keeps "+href);
  }
  assert.match(menu,/event\.key==="Escape"/);
  assert.match(menu,/pointerdown/);
  assert.match(css,/\.suite-mega-panel/);
  assert.match(css,/@media \(min-width:1200px\)/);
  assert.match(css,/@media \(min-width:768px\) and \(max-width:1199px\)/);
});

test("private suite explorer is inside the existing permission-scoped sidebar",()=>{
  const shell=source("app/components/vivo-shell.tsx");
  const css=source("app/suite-navigation-20261103.css");
  const root=source("app/layout.tsx");
  const branchStart=shell.indexOf('  if (\n    publicPaths.some');
  const privateStart=shell.indexOf('  const requested = workspaceOrganizationFromRoute(path);');
  assert.ok(branchStart>0&&privateStart>branchStart);
  const publicBranch=shell.slice(branchStart,privateStart);
  const privateBranch=shell.slice(privateStart);
  assert.doesNotMatch(publicBranch,/vivo-suite-explore|WorkspaceSurfaceProvider/);
  assert.match(privateBranch,/className="vivo-sidebar"/);
  assert.match(privateBranch,/className="vivo-suite-explore"/);
  assert.match(privateBranch,/className="vivo-suite-explore-links"/);
  assert.ok(privateBranch.indexOf("navigationForWorkspace(config,currentSpace)")<privateBranch.indexOf('className="vivo-suite-explore"'));
  assert.match(privateBranch,/<WorkspaceSurfaceProvider><PageMotion><MobileOperationalBoundary path=\{path\} home="\/inicio\?vista=alumno">\{children\}<\/MobileOperationalBoundary><\/PageMotion><\/WorkspaceSurfaceProvider>/);
  assert.match(privateBranch,/className="vivo-announcement-region">\{announcements\}/);
  assert.match(css,/\.vivo-shell\[data-menu-density="compact"\] \.vivo-suite-explore/);
  assert.ok(root.includes("import './suite-navigation-20261103.css';"));
});
