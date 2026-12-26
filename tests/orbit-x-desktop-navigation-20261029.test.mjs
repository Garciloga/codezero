import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const shell = read("app/components/vivo-shell.tsx");
const modules = read("app/components/orbit-navigation.tsx");
const icons = read("app/components/line-icon.tsx");
const registry = read("lib/orbit-navigation.ts");
const layout = read("app/layout.tsx");
const desktop = read("app/orbit-x-desktop-navigation-20261029.css");

test("authenticated workspace uses a single primary navigation and preserves routes", () => {
 assert.doesNotMatch(shell, /<OrbitContext\s/);
 assert.match(shell, /<OrbitModule/);
 assert.match(shell, /href=\{href\}/);
 assert.match(shell, /<PageMotion>\{children\}<\/PageMotion>/);
 assert.match(shell, /<NavigationSearch groups=\{searchGroups\}\/>/);
 assert.match(shell, /const allSearchGroups=visibleWorkspaces\.flatMap\(space=>navigationForWorkspace\(config,space\.id\)/);
 assert.match(shell, /<NotificationBell userId=\{userId\}\/>/);
 assert.match(layout, /orbit-x-desktop-navigation-20261029\.css/);
});

test("compact desktop rail has unique modules instead of duplicate subroute icons", () => {
 const suites = read("lib/suite-navigation.ts");
 for (const key of ["INICIO", "ACADEMY", "PRISMA", "SKILLS INTELLIGENCE", "GROWTH & CAREER", "PEOPLE & TEAMS", "WORKFORCE", "BUSINESS INTELLIGENCE", "TALENT", "OPERACIÓN GARCILOGA"]) {
  assert.ok(suites.includes(key), key);
 }
 assert.match(registry, /organizeSuiteNavigation/);
 for (const icon of ["academy", "person", "team", "prisma", "analytics", "operation", "administration", "home"]) {
  assert.ok(icons.includes(icon + ":"), icon);
 }
 assert.match(modules, /onExpand\?\.\(\)/);
 assert.match(modules, /aria-label=\{group\.title\}/);
 assert.match(modules, /styles\.groupIcon/);
 assert.match(shell, /compact=\{desktopCompact\}/);
 assert.match(shell, /kind=\{orbitItemIcon\(label,icon\)\}/);
 assert.match(desktop, /\.vivo-navigation-group > a\s*\{\s*display: none !important;/);
 assert.match(desktop, /summary::after\s*\{\s*display: none !important;/);
});

test("desktop-only styling retains mobile navigation and reduced-motion controls", () => {
 assert.match(desktop, /@media screen and \(min-width: 901px\)/);
 assert.match(desktop, /@media \(prefers-reduced-motion: reduce\)/);
 assert.match(desktop, /@media \(forced-colors: active\)/);
 assert.doesNotMatch(desktop, /\.garciloga-mobile-tabs/);
 assert.match(shell, /<MobileTabs /);
 assert.match(shell, /aria-current=\{active \? "page" : undefined\}/);
});
