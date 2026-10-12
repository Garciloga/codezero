import {billingEnforcementEnabled,resolvePersonalBillingAccess} from "../../lib/garciloga-billing-policy";
import {effectiveLearningPlan} from "../../lib/company-learning-server";
import SubscriptionAccessBanner from "../components/subscription-access-banner";
import {positionState} from '../../lib/position-server';
import {positionProgram} from '../../lib/position-curriculum';
import {localeContext} from '../../lib/localization/server';
import PositionOverview from '../components/position-overview';
import DevelopmentPlans from '../components/development-plan';
import {trainingPerson} from '../../lib/role-training-server';
import ActivationReturn from "../components/activation-return";
import WeeklyCaseCard from "../components/weekly-case-card";
import {roleTrainingEnabled} from "../../lib/role-training-policy";
import NextStepCard from "../components/next-step";
import LocalizedContent from "../components/localization/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createServerSupabase, getServerUser } from "../../lib/supabase-server";
import { getEntitlements } from "../../lib/entitlements";
import { getPassedLevelNumbers, isLevelUnlocked, isLevelIncludedInPlan } from "../../lib/learning";
import LearningNavigation from '../components/learning-navigation';
import {workspaceEnabled} from '../../lib/workspace-sandbox';
import {accountNavigation,organizationView} from '../../lib/organization-server';
import {SkillBars} from '../components/enterprise/person-card';
import Organigram from '../components/enterprise/organigram';
import MobileLearningHome from '../components/mobile-learning-home';

type Level = {
  id: number;
  level_number: number;
  slug: string;
  title: string;
  description: string | null;
  estimated_hours: number | null;
};

type PageProps = { searchParams: Promise<{ checkout?: string; view?: string }> };

export default async function Dashboard({ searchParams }: PageProps) {
  const { checkout,view } = await searchParams;
  const account=await accountNavigation();
  if(account?.organization&&account.organization.role!=="learner"&&view!=="learning")redirect(`/teams/${account.organization.organization_id}/people`);
  const team=account?.organization?await organizationView(account.organization.organization_id):null;
  const own=team?.people.find(p=>p.user_id===account?.user.id);
  const supabase = await createServerSupabase();
  const training=roleTrainingEnabled()&&account?.organization?await trainingPerson(account.user.id,account.organization.organization_id):null;
  const tutorEnabled = Boolean(process.env.OPENAI_API_KEY);

  const {
    data: { user },
  } = await getServerUser();

  if (!user) redirect("/login");

  const ent = await getEntitlements(user.id);
  const usage = (ent as any).usage ?? {};
  const passedLevels = await getPassedLevelNumbers(user.id);

  const { data: profile } = await supabase
    .from("profiles")
    .select((billingEnforcementEnabled() ? "role, plan_name, learning_position_key, billing_status, stripe_cancel_at_period_end, stripe_subscription_id, paid_access_until, status" : "role, plan_name, learning_position_key, billing_status, stripe_cancel_at_period_end") as "role, plan_name, learning_position_key, billing_status, stripe_cancel_at_period_end")
    .eq("id", user.id)
    .single();

  const { data: certificate } = await supabase
    .from("certificates")
    .select("id")
    .eq("user_id", user.id)
    .eq("certificate_type", "codezero-complete")
    .maybeSingle();

  const { data: levels, error: levelsError } = await supabase
    .from("levels")
    .select("id, level_number, slug, title, description, estimated_hours")
    .order("level_number", { ascending: true });

  const learningLevels = (levels ?? []) as Level[];

  const { data: lessons } = await supabase
    .from("lessons")
    .select("id, level_id, slug, title, estimated_minutes, sort_order")
    .eq("status", "published").order("sort_order");

  const lessonRows = lessons ?? [];
  const lessonIds = lessonRows.map((lesson: any) => lesson.id);

  let completedLessonIds = new Set<number>();

  if (lessonIds.length > 0) {
    const { data: progressRows } = await supabase
      .from("lesson_progress")
      .select("lesson_id, status")
      .eq("user_id", user.id)
      .eq("status", "completed")
      .in("lesson_id", lessonIds);

    completedLessonIds = new Set(
      (progressRows ?? []).map((row: any) => Number(row.lesson_id))
    );
  }

  const progressByLevel = new Map<number, { total: number; completed: number }>();

  for (const level of learningLevels) {
    progressByLevel.set(level.id, { total: 0, completed: 0 });
  }

  for (const lesson of lessonRows as any[]) {
    const entry = progressByLevel.get(Number(lesson.level_id));
    if (!entry) continue;
    entry.total += 1;
    if (completedLessonIds.has(Number(lesson.id))) entry.completed += 1;
  }

  const totalLessons = lessonRows.length;
  const totalCompleted = lessonRows.filter((lesson: any) =>
    completedLessonIds.has(Number(lesson.id))
  ).length;

  const overallProgress =
    totalLessons === 0 ? 0 : Math.round((totalCompleted / totalLessons) * 100);

  const totalHours = learningLevels.reduce(
    (sum, level) => sum + (level.estimated_hours ?? 0),
    0
  );

  const pct = (used: number, limit: number) =>
    limit < 0
      ? 0
      : Math.min(100, Math.round((used / Math.max(1, limit)) * 100));

  const billingDecision=billingEnforcementEnabled()&&profile?resolvePersonalBillingAccess(profile):null;
  const billingPlan=billingDecision?await effectiveLearningPlan(user.id,billingDecision.effectivePlan):(profile?.plan_name??ent.plan_name);
  const subscriptionBlocked=Boolean(billingDecision?.blocked&&billingPlan==="free");
  const nextRoute=learningLevels.find(l=>!passedLevels.has(l.level_number)&&isLevelUnlocked(l.level_number,passedLevels)&&isLevelIncludedInPlan(l.level_number,billingPlan,profile?.role));
  const nextLesson=nextRoute?lessonRows.find(l=>l.level_id===nextRoute.id&&!completedLessonIds.has(Number(l.id))):null;
  // Job training is the primary product; the pre-existing programming route
  // stays intact, accessible below as an optional technical specialization.
  const orgId=account?.organization?.organization_id??null;
  const positionStateForUser=roleTrainingEnabled()?await positionState(orgId):null;
  const selectedPosition=positionProgram(positionStateForUser?.position??profile?.learning_position_key);
  const positionProgress=selectedPosition?positionStateForUser?.progress[selectedPosition.key]:null;
  const firstAvailableJobLesson=selectedPosition?.lessons.find(lesson=>
    !positionStateForUser?.completed.has(lesson.key) &&
    (lesson.level===1||Boolean(positionProgress?.passed.has(lesson.level-1)))
  );
  const locale=(await localeContext()).locale;
  const professionalHref=selectedPosition
    ?'/positions?position='+encodeURIComponent(selectedPosition.key)+(firstAvailableJobLesson?'&item='+encodeURIComponent(firstAvailableJobLesson.key):'')
    :null;
  const professionalTitle=firstAvailableJobLesson?.title[locale]??selectedPosition?.title??null;
  const professionalPercent=selectedPosition&&positionStateForUser
    ?Math.round(selectedPosition.lessons.filter(lesson=>positionStateForUser.completed.has(lesson.key)).length/selectedPosition.lessons.length*100)
    :null;
  const primaryProgress=professionalPercent??overallProgress;


  return (
    <LocalizedContent><main className="wrap"><ActivationReturn userId={user.id}/>
      <MobileLearningHome progress={primaryProgress}
        nextTitle={professionalTitle??nextLesson?.title??nextRoute?.title??""}
        nextHref={professionalHref??(nextRoute?(nextLesson?"/learn/"+nextRoute.level_number+"/"+nextLesson.slug:"/learn/"+nextRoute.level_number):"/dashboard?view=learning#my-learning-path")}
        orgId={orgId} />
      <div className="nav">
        <div>
          <span className="pill">{ent.plan_name}</span>
          <h1>Hola, <span translate="no">{account?.profile?.full_name||"estudiante"}</span></h1>
          <p className="muted">Así vas en tu ruta.</p>
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "flex-end" }}>
          {(profile?.role === "owner" || profile?.role === "admin") && (
            <Link prefetch={false} className="btn secondary" href="/admin">Admin</Link>
          )}
          <Link prefetch={false} className="btn secondary" href="/profile">Perfil</Link>
          {tutorEnabled ? (
            <Link prefetch={false} className="btn secondary" href="/tutor">Tutor IA</Link>
          ) : (
            <span className="btn secondary" style={{ cursor: "not-allowed" }}>Tutor IA · próximamente</span>
          )}
          <form action="/api/auth/signout" method="post">
            <button className="btn secondary">Salir</button>
          </form>
        </div>
      </div>

      {subscriptionBlocked && billingDecision && <SubscriptionAccessBanner decision={billingDecision}/>}
      {checkout === "success" && (
        <div className="card" style={{ marginBottom: 18 }}>
          <b>Checkout finalizado; estamos verificando el pago.</b>
          <p className="muted" style={{ marginBottom: 0 }}>
            El acceso se actualiza cuando Stripe confirma el pago. Volver desde checkout no acredita por sí solo un cobro.
          </p>
        </div>
      )}

      {profile?.billing_status === "past_due" && (
        <div className="card" style={{ marginBottom: 18 }}>
          <b>Hay un problema con tu último pago.</b>
          <p className="muted" style={{ marginBottom: 0 }}>
            Puedes actualizar tu método de pago desde Perfil → Administrar suscripción.
          </p>
        </div>
      )}

      {profile?.stripe_cancel_at_period_end && (
        <div className="card" style={{ marginBottom: 18 }}>
          <b>Tu suscripción está programada para cancelarse.</b>
          <p className="muted" style={{ marginBottom: 0 }}>
            Mantendrás el acceso mientras Stripe conserve la suscripción activa.
          </p>
        </div>
      )}

      {roleTrainingEnabled()&&<PositionOverview org={account?.organization?.organization_id??null}/>}
      <NextStepCard routeLesson={nextLesson?{slug:nextLesson.slug,title:nextLesson.title,minutes:nextLesson.estimated_minutes}:null} professional={professionalHref?{key:selectedPosition!.key,title:professionalTitle!,href:professionalHref,due:null,minutes:90}:null} userId={user.id} org={orgId} progress={primaryProgress} nextLevel={nextRoute?.level_number??null}/>
      {training&&account?.organization&&<DevelopmentPlans org={account.organization.organization_id} userId={user.id} summary={training.summary}/>}
      {roleTrainingEnabled()&&<Link prefetch={false} className="btn secondary" href="/role-training/career-map">Mapa de carrera</Link>}
      {roleTrainingEnabled()&&<WeeklyCaseCard userId={user.id} org={account?.organization?.organization_id??null}/>}
      <section className="card"><h2>Mis competencias</h2><SkillBars skills={own?.competencies??[]}/></section>
      {team&&<Organigram members={team.directory} visible={team.people.map(p=>p.user_id)} user={user.id}/>}
      <LearningNavigation teamsEnabled={Boolean(account?.organization)} practiceEnabled={workspaceEnabled()}/>
      <div className="grid grid4">
        <div className="card">
          <div className="muted">Plan</div>
          <div className="stat">{ent.plan_name}</div>
        </div>
        <div className="card">
          <div className="muted">Niveles</div>
          <div className="stat">{learningLevels.length}</div>
        </div>
        <div className="card">
          <div className="muted">Ruta completa</div>
          <div className="stat">{totalHours}h</div>
        </div>
        <div className="card">
          <div className="muted">Progreso</div>
          <div className="stat">{overallProgress}%</div>
        </div>
      </div>

      {levelsError && (
        <div className="card" style={{ marginTop: 18 }}>
          <b>No se pudieron cargar los niveles.</b>
          <p className="muted">{levelsError.message}</p>
        </div>
      )}

      <section id="my-learning-path" style={{ marginTop: 32,scrollMarginTop:100 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "end", gap: 16, marginBottom: 16 }}>
          <div>
            <span className="pill">RUTA DE APRENDIZAJE</span>
            <h2 style={{ marginBottom: 6 }}>Tu ruta técnica opcional</h2>
            <p className="muted" style={{ margin: 0 }}>
              Completa cada nivel y aprueba su evaluación para desbloquear el siguiente.
            </p>
          </div>
          <div className="muted">
            {learningLevels.length} niveles · {totalHours} horas estimadas*
          </div>
        </div>

        <div className="grid grid2">
          {learningLevels.map((level) => {
            const progress = progressByLevel.get(level.id) ?? { total: 0, completed: 0 };
            const levelProgress =
              progress.total === 0 ? 0 : Math.round((progress.completed / progress.total) * 100);
            const unlockedByProgress = isLevelUnlocked(level.level_number, passedLevels);
            const includedInPlan = isLevelIncludedInPlan(
              level.level_number,
              profile?.plan_name ?? ent.plan_name,
              profile?.role
            );
            const unlocked = unlockedByProgress && includedInPlan;
            const passed = passedLevels.has(level.level_number);

            return (
              <div className="card" key={level.id} style={{ opacity: unlocked ? 1 : 0.65 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 16, alignItems: "start" }}>
                  <div>
                    <span className="pill">
                      NIVEL {level.level_number} · {passed ? "APROBADO" : unlocked ? "DISPONIBLE" : !includedInPlan ? "REQUIERE PLAN" : "BLOQUEADO"}
                    </span>
                    <h3 style={{ marginBottom: 8 }}>{level.title}</h3>
                    <p className="muted">
                      {level.description ?? "Continúa desarrollando tus habilidades técnicas."}
                    </p>
                  </div>
                  <b>{level.estimated_hours ?? 0}h</b>
                </div>

                <div style={{ marginTop: 18 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                    <span className="muted">Progreso</span>
                    <span className="muted">{levelProgress}%</span>
                  </div>
                  <div className="bar">
                    <i style={{ width: `${levelProgress}%` }} />
                  </div>
                </div>

                <div style={{ marginTop: 18 }}>
                  {passed && <Link prefetch={false} className="btn secondary" style={{ marginRight: 8, marginBottom: 8 }} href={`/diplomas/${level.level_number}`}>Diploma del bloque</Link>}
                  {unlocked ? (
                    <Link prefetch={false} className="btn secondary" href={`/learn/${level.level_number}`}>
                      {passed ? "Repasar nivel" : "Entrar al nivel"}
                    </Link>
                  ) : !includedInPlan ? (
                    <Link prefetch={false} className="btn secondary" href="/pricing">
                      Ver planes
                    </Link>
                  ) : (
                    <span className="btn secondary" style={{ cursor: "not-allowed" }}>
                      Completa el nivel anterior
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <p className="muted" style={{ marginTop: 18, fontSize: 13 }}>
        *La duración estimada incluye estudio, práctica guiada, ejercicios, evaluaciones, proyectos y trabajo independiente.
      </p>

      {certificate && (
        <section style={{ marginTop: 32 }}>
          <div className="card">
            <span className="pill">PROGRAMA COMPLETADO</span>
            <h2>Tu certificación Garciloga está disponible</h2>
            <p className="muted">Completaste los 15 niveles y aprobaste la evaluación final.</p>
            <Link prefetch={false} className="btn" href="/certificate">Ver certificado</Link>
          </div>
        </section>
      )}

      <section style={{ marginTop: 32 }}>
        <h2>Uso mensual</h2>
        <div className="grid grid2">
          {[
            ["Ejercicios", usage.exercises ?? 0, ent.exercise_limit],
            ["Exámenes", usage.exams ?? 0, ent.exam_limit],
            [tutorEnabled ? "IA Tutor" : "IA Tutor · no habilitado", usage.ai_queries ?? 0, ent.ai_query_limit],
            ["Proyectos", usage.projects ?? 0, ent.project_limit],
          ].map(([name, used, limit]) => (
            <div className="card" key={name as string}>
              <p><b>{name}</b></p>
              <p className="muted">
                {typeof limit !== "number" ? `${used} usados` : limit < 0 ? `${used} usados · sin límite` : `${used} usados de ${limit}`}
              </p>
              <div className="bar">
                <i style={{ width: `${pct(used as number, limit as number)}%` }} />
              </div>
            </div>
          ))}
        </div>
      </section>
    </main></LocalizedContent>
  );
}


