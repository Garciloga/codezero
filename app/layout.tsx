import {prismaAcademyEnabled} from "../lib/detroid/learning-server";
import {detroidEnabled,prismaExperienceEnabled} from "../lib/detroid/server";
import { translatedMetadata } from '../lib/localization/metadata';
import "./globals.css";
import "./motion-quality.css";
import "./workspace-layout.css";
import "./roadmap-visual-quality.css";
import "./orbit-garciloga-20261021.css";
import "./orbit-visible-mobile-20261021.css";
import "./orbit-premium-dashboard-20261021.css";
import "./mobile-vertical-safearea-20261022.css";
import "./enfoque-experience.css";
import "./mobile-nav-breathing-20261022.css";
import "./f6-mobile-shell-20261022.css";
import "./theme-schedule-android-20261022.css";
import "./navigation-search.css";
import "./mobile-operational-scope.css";
import "./home-personalizer.css";
import "./first-visit-guide.css";
import "./enterprise-home-personalizer.css";
import "./ux-accessibility-mobile.css";
import "./focus-mode-20261022.css";
import "./design-system-20261022.css";
import "./executive-design-20261022.css";
import "./executive-structure-20261022.css";
import "./executive-refinement.css";
import "./visual-regressions-20261022.css";
import "./adaptive-workspace-mobile-20261023.css";
import "./pr666-design.css";
import "./mobile-layout-finance.css";
import "./subtle-glass.css";
import "./skills-universe.css";
import "./learning-route-map.css";
import "./dashboard-360.css";
import "./organization-command.css";
import "./orbit-x-mobile-finish-20261028.css";
import GlassEffects from './components/glass-effects';
import ResponsiveTables from './components/responsive-tables';
import "./glass-enterprise.css";
import MobileViewport from './components/mobile-viewport';
import NavigationFeedback from './components/navigation-feedback';
import "./mobile-viewport.css";
import "./desktop-readability-fix-20261024.css";
import "./garciloga-unified-experience-20261024.css";
import "./garciloga-proposal-f-brand.css";
import "./garciloga-living-experience-20261024.css";
import "./garciloga-animation-contrast-hotfix-20261024.css";
import "./garciloga-visible-motion-20261024.css";
import "./inicio-legibility-20261024.css";
import "./support-launcher.css";
import "./inicio-android-stability-20261024.css";
import "./eco-360.css";
import "./sala-espera-menu-legibility-20261024.css";
import "./orbit-x-design-system.css";
import "./orbit-x-mobile-navigation-polish-20261028.css";
import "./orbit-x-premium-all-modules-20261028.css";
import "./orbit-x-21-experience.css";
import "./orbit-x-22-desktop-parity.css";
import "./orbit-x-desktop-navigation-20261029.css";
import "./garciloga-global-aurora-20261029.css";
import "./orbit-x-mobile-contrast-stability-20261029.css";
import "./orbit-x-scroll-glass-header-20261029.css";
import "./android-header-shell-rescue-20261030.css";
import "./android-visual-stability-20261101.css";
import "./mobile-orientation-fix-20261102.css";
import "./public-premium-asymmetric-menu-20261102.css";
import "./mobile-typography-fit-20261102.css";
import "./visual-quality-20261103.css";
import SupportLauncher from './components/support-launcher';
import {supportContact} from '../lib/support-contact.mjs';
import PlatformUsage from './components/platform-usage';
import UserPresence from './components/user-presence';
import './presence.css';
import './announcements.css';
import './workspace-public-surface.css';
import './suite-navigation-20261103.css';
import './garciloga-step1-experience-20261103.css';
import './launch-premium-polish-20261104.css';
import './premium-foundation-desktop-20261104.css';
import './premium-workspace-shell-20261104.css';
import './premium-home-settings-20261104.css';
import './premium-enterprise-20261104.css';
import './visual-2-1-fluid-quality-20261104.css';
import './visual-2-2-enterprise-wide.css';
import './visual-2-2-public-experience.css';
import './visual-2-2-mobile-parity.css';
import './design-system/tokens.css';
import './design-system/app-shell.css';
import './design-system/emerald-premium-2.css';
import AnnouncementBanners from './components/announcement-banners';
import SupportSessionBanner from './components/support-session-banner';
import {supportSession} from '../lib/support-session';
import SiteVisit from './components/site-visit';
import AnalyticsConsentControls from './components/analytics-consent-controls';
import ServiceWorkerRegister from './components/service-worker-register';
import localFont from "next/font/local";
import {PWA_STARTUP_IMAGES} from "../lib/pwa-startup";
import {roleTrainingEnabled} from '../lib/role-training-policy';
import {workshopsEnabled} from '../lib/workshops';
import {publishedCoursesEnabled} from '../lib/published-courses';
import {courseAssignmentsEnabled} from '../lib/course-assignments';
import {playbooksEnabled} from '../lib/company-playbooks';
import {weeklyLeagueEnabled} from '../lib/weekly-league';
import {ecosystemEnabled} from '../lib/eco/ecosystem';
const inter = localFont({
  src: [
    {path: "../node_modules/@fontsource/inter/files/inter-latin-400-normal.woff2", weight: "400", style: "normal"},
    {path: "../node_modules/@fontsource/inter/files/inter-latin-500-normal.woff2", weight: "500", style: "normal"},
    {path: "../node_modules/@fontsource/inter/files/inter-latin-600-normal.woff2", weight: "600", style: "normal"},
    {path: "../node_modules/@fontsource/inter/files/inter-latin-700-normal.woff2", weight: "700", style: "normal"},
  ],
  variable: "--font-ui", display: "swap", adjustFontFallback: "Arial",
});
// Horizonte (móvil): se descarga solo cuando una regla móvil la usa.
const horizonte=localFont({src:[
  {path:"../node_modules/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-500-normal.woff2",weight:"500",style:"normal"},
  {path:"../node_modules/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-600-normal.woff2",weight:"600",style:"normal"},
  {path:"../node_modules/@fontsource/plus-jakarta-sans/files/plus-jakarta-sans-latin-700-normal.woff2",weight:"700",style:"normal"},
],variable:"--font-horizonte",display:"swap",preload:false,adjustFontFallback:"Arial"});
const orbitHeading=localFont({src:[
  {path:"../node_modules/@fontsource/outfit/files/outfit-latin-500-normal.woff2",weight:"500",style:"normal"},
  {path:"../node_modules/@fontsource/outfit/files/outfit-latin-700-normal.woff2",weight:"700",style:"normal"},
],variable:"--font-orbit-heading",display:"swap",preload:false,adjustFontFallback:"Arial"});
const editorial=localFont({src:"../node_modules/@fontsource/libre-caslon-text/files/libre-caslon-text-latin-400-normal.woff2",weight:"400",style:"normal",variable:"--font-editorial",display:"swap",preload:false,adjustFontFallback:"Times New Roman"});
import { isOption, LOCALES } from "../lib/service360/values";
import VivoShell from "./components/vivo-shell";
import {talentGloballyEnabled,globallyDisabled} from "../lib/talent/core/flags";
import {accountNavigation} from "../lib/organization-server";
import {VIVO_CSS_VARIABLES, VIVO_THEME_CSS} from "../lib/vivo-design";
import type {CSSProperties} from "react";
import type { Metadata, Viewport } from "next";
import { ReactNode, Suspense } from "react";
import AppearanceProvider from "./components/appearance-provider";
import LanguageProvider from "./components/localization/section-loader";
import {headers} from "next/headers";
import {messageSection} from "../lib/localization/section";
import LocalizedServer from "./components/localization/server";
import { localeContext, uiMessages } from "../lib/localization/server";
import { LANGUAGE_TAGS } from "../lib/localization/shared";
import { workspaceEnabled } from "../lib/workspace-sandbox";
import {growthAdvancedEnabled} from '../lib/growth-suite/advanced-feature';
import {mobileToolboxPaused} from '../lib/mobile-release';
import {readCompanyMobileExperience} from '../lib/company-mobile-experience';
import {employeePocketRequired} from '../lib/pocket/employee-experience';
import './pocket-employee-shell.css';
import './mobile-readable-spacing-20261111.css';
import './mobile-redesign-a-20261118.css';
import './mobile-layout-stability-20261120.css';
import './crystal-clean-navigation-20261122.css';
import './stable-cards-visual-polish-20261122.css';
import './design-system/refresh-2026.css';
import './ui/ui.css';
import './app-mercury.css';
import './ui/native-skin.css';
import './journey-emerald-identity.css';
import './horizonte/horizonte.css';
import './horizonte/clean.css';
import './horizonte/inner.css';
import {performanceReviewsEnabled} from '../lib/perf/feature';
import { appearanceStorageKey } from "../lib/user-appearance";

// Browser chrome and the Android status bar take the page colour of each theme.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F6F5F0" },
    { media: "(prefers-color-scheme: dark)", color: "#0B1512" },
  ],
};

export async function generateMetadata() { return translatedMetadata({
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "https://codezero-nine.vercel.app"),
  title: {
    default: "Garciloga",
    template: "%s · Garciloga",
  },
  description: "Garciloga · Workforce Development & Skills Intelligence Suite. Suite SaaS modular de desarrollo y evaluación de competencias profesionales por puesto.",
  applicationName: "Garciloga",
  appleWebApp: {capable:true,title:"Garciloga",statusBarStyle:"default",startupImage:PWA_STARTUP_IMAGES},
  openGraph: {
    title: "Garciloga",
    description: "Garciloga: formación profesional por puesto, práctica y seguimiento de competencias para personas y equipos.",
    type: "website",
    locale: "es_MX",
  },
}); }

export default async function RootLayout({ children }: { children: ReactNode }) {
  const requestHeaders=await headers();
  const path=requestHeaders.get('x-garciloga-path')??'/';
  if(path.startsWith('/service-360/web/')){
    const language=requestHeaders.get('x-service360-language');
    return <html className={inter.variable} lang={isOption(LOCALES,language)?language:'es'}><body>{children}</body></html>;
  }
  const { supabase, user, locale } = await localeContext();
  const nativeInsets=/(?:^|\s)GarcilogaAndroid\/1\./.test(requestHeaders.get('user-agent')??'');
  const section=messageSection(path);
  // Independent request data is fetched in parallel: each page waits for the slowest query, not their sum.
  const [messages, support, navigation, preference] = await Promise.all([
    locale==='es' ? {} : import(`../lib/localization/sections/${locale}-${section}.json`).then(module=>module.default),
    supportSession(),
    user ? accountNavigation() : null,
    user && workspaceEnabled()
      ? supabase.from("user_preferences").select("mode,accent,colors,news_read").eq("user_id",user.id).maybeSingle().then(result=>result.data) : null,
  ]);
  const selectedPerfOrg = navigation?.organization?.organization_id ?? null;
  // These depend on the selected company, so they run together once navigation is known.
  const [mobileExperience, performanceActive, timeTrackingActive, inventoryAssetsActive, inventoryOperationsActive] = await Promise.all([
    // Server-selected per-company mobile presentation, not a browser preference.
    // A company defaults to the original mobile experience until its owner/admin opts in.
    user ? readCompanyMobileExperience(supabase,selectedPerfOrg) : 'classic',
    performanceReviewsEnabled() && selectedPerfOrg
      ? supabase.rpc("has_module_access", { p_org: selectedPerfOrg, p_entitlement: "performance_reviews" }).then(result=>result.data === true) : false,
    selectedPerfOrg
      ? supabase.rpc("has_module_access", { p_org: selectedPerfOrg, p_entitlement: "time_tracking" }).then(result=>result.data === true) : false,
    // Inventory 360°: menu visibility only; every inventory RPC re-checks entitlement, seat and location.
    selectedPerfOrg
      ? supabase.rpc("inventory_module_access", { p_org: selectedPerfOrg, p_scope: "assets" }).then(result=>result.data === true) : false,
    selectedPerfOrg
      ? supabase.rpc("inventory_module_access", { p_org: selectedPerfOrg, p_scope: "operations" }).then(result=>result.data === true) : false,
  ]);
  // The company preference is not the effective shell for exempt administrators.
  // Otherwise an administrator can render VivoShell with Pocket selectors,
  // hiding the Classic HR home and disabling its navigation styles.
  const mobileManagementExempt=['owner','admin'].includes(navigation?.organization?.role??'')
    ||['owner','admin'].includes(navigation?.profile?.role??'');
  const pocketEnabled=!mobileToolboxPaused()&&mobileExperience==='pocket'&&!mobileManagementExempt;
  const pocketEmployeeOnly=employeePocketRequired({
    companyRole:navigation?.organization?.role??null,
    platformRole:navigation?.profile?.role??null,
    experience:mobileExperience==='pocket'?'pocket':'classic',
    paused:mobileToolboxPaused(),
  });
  const serverMode: "system"|"light"|"dark"|"schedule" =
    preference?.mode==="dark"||preference?.mode==="light"||preference?.mode==="schedule" ? preference.mode : "system";
  return (
    <html className={inter.variable+" "+editorial.variable+" "+orbitHeading.variable+" "+horizonte.variable} lang={LANGUAGE_TAGS[locale]} data-mobile-experience={pocketEnabled?"pocket":"classic"} data-native-insets={nativeInsets?"true":undefined} data-design="vivo" data-appearance={serverMode==="system"||serverMode==="schedule"?undefined:serverMode} data-appearance-key={appearanceStorageKey(user?.id ?? null)} style={VIVO_CSS_VARIABLES as CSSProperties} suppressHydrationWarning>
      <head><style>{VIVO_THEME_CSS}</style>
      {/* Sets the theme before first paint so dark mode never flashes light; colours follow in AppearanceProvider. */}
      <script src="/theme-init.js"/>
      </head>
      <body>
        <SiteVisit/>
        <Suspense fallback={null}><NavigationFeedback/></Suspense>
        <AnalyticsConsentControls/>
        <ServiceWorkerRegister enabled={process.env.NODE_ENV==='production'&&process.env.GARCILOGA_PWA!=='0'}/>
        <PlatformUsage userId={user?.id??null} enabled={Boolean(user)&&workspaceEnabled()&&!support&&navigation?.profile?.role!=='owner'}/>
        <UserPresence userId={user?.id??null} enabled={Boolean(user)&&workspaceEnabled()&&!support&&navigation?.profile?.status==='active'}/>
        <LanguageProvider section={section} locale={locale} messages={messages}>
        {support&&<SupportSessionBanner expires={support.expires}/>}
        <AppearanceProvider userId={user?.id ?? null} serverPreference={preference} />
        <LocalizedServer><a className="skip-link" href="#main-content">Saltar al contenido</a></LocalizedServer>
        <VivoShell pocketEmployeeOnly={pocketEmployeeOnly} mobileCenterEnabled={pocketEnabled} announcements={user ? <AnnouncementBanners/> : null} performanceActive={performanceActive} timeTrackingActive={timeTrackingActive} inventoryAssetsActive={inventoryAssetsActive} inventoryOperationsActive={inventoryOperationsActive} talentActive={talentGloballyEnabled(process.env)&&!globallyDisabled(process.env).has("talent.core")} growthAdvancedActive={growthAdvancedEnabled()} prismaActive={detroidEnabled()} prismaExperienceActive={prismaExperienceEnabled()} prismaAcademyActive={prismaAcademyEnabled()} operatorRole={navigation?.profile?.role} newsRead={preference?.news_read??null} userId={user?.id} roleTrainingActive={roleTrainingEnabled()} academyLinks={{workshops:workshopsEnabled(),courses:publishedCoursesEnabled(),courseAssignments:courseAssignmentsEnabled(),playbooks:playbooksEnabled(),league:weeklyLeagueEnabled(),ecosystem:ecosystemEnabled()}} avatarVersion={navigation?.profile?.avatar_version} authenticated={Boolean(navigation)} name={navigation?.profile?.full_name || "Mi cuenta"} plan={navigation?.profile?.plan_name || "Free"} organizations={(navigation?.organizations ?? []) as any} selected={navigation?.organization?.organization_id ?? null}>{children}</VivoShell>
        <GlassEffects/><ResponsiveTables/>
        <MobileViewport/>
        <SupportLauncher contact={supportContact()} authenticated={Boolean(user)} quickActions={pocketEnabled} naraActive={process.env.GARCILOGA_NARA_ENABLED==='1'} naraKnowledge={process.env.GARCILOGA_NARA_ENABLED==='1'&&process.env.GARCILOGA_NARA_SITE_BRAIN_ENABLED==='1'}/>
      </LanguageProvider>
      </body>
    </html>
  );
}

