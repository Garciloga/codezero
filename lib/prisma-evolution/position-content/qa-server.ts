import 'server-only';
import {workspaceUser} from '../../workspace-server';
import {personalDetroidSession} from '../../detroid/server';
import {createAdminSupabase} from '../../admin';
import {createSeasonService} from '../narrative/season-service.ts';
import {supabaseSeasonRepository} from '../narrative/supabase-season-repository.ts';
import {replaySeason} from '../narrative/season-runtime.ts';
import {projectCausalGraph} from '../causal-graph.ts';
import {POSITION_TREE_KEYS} from '../position-trees.ts';
import type {CareerPositionKey} from '../../career-guidance.ts';
import type {ExperienceBand, NarrativeRole, AuthoredChapter} from '../narrative/types.ts';
import type {Command} from '../../detroid/engine.ts';
import {positionChronology,positionAnnualSummary} from './chronology.ts';
import {positionSeason} from './registry.ts';
import {prismaPositionQaEnabled} from './position-qa-flag.ts';
import {PRISMA_ARC} from '../narrative/arc.ts';
import {versionResolver} from '../narrative/history.ts';
import {complementaryPersonalChronology} from './complementary-history.ts';

const PREFIX = 'pz_';

function knownPosition(value: unknown): value is CareerPositionKey {
  return typeof value === 'string' && (POSITION_TREE_KEYS as readonly string[]).includes(value);
}

function positionFromAttempt(firstChapterKey: unknown): CareerPositionKey {
  const found = POSITION_TREE_KEYS.find(position => firstChapterKey === 'position-' + position + '-s1');
  if (!found) throw new Error('ATTEMPT_NOT_FOUND');
  return found;
}

/**
 * QA-only simulator for authorised owner/QA-demo reviewers. Chapters on disk
 * remain DRAFT. In-memory approved copies are only used to exercise the
 * original, unmodified season runtime inside the isolated sandbox.
 */
function previewArc(position: CareerPositionKey): readonly AuthoredChapter[] {
  return positionSeason(position).map(chapter => ({...chapter, status: 'approved' as const}));
}

export async function prismaPositionQaSession() {
  if (!prismaPositionQaEnabled()) return null;
  const session = await personalDetroidSession();
  if (!session || !(await session.revalidate())) return null;
  const workspace = await workspaceUser();
  if (!workspace || workspace.user.id !== session.actor.id) return null;
  const isOwner = workspace.profile.role === 'owner';
  const isApprovedDemo = workspace.user.app_metadata?.garciloga_demo === 'prisma_cs_am_showcase_v1';
  if (!isOwner && !isApprovedDemo) return null;

  const actorId = session.actor.id;
  const repo = supabaseSeasonRepository(createAdminSupabase(), actorId);
  const service = (position: CareerPositionKey) => createSeasonService(previewArc(position), repo);

  async function existing(attemptId: string) {
    if (!attemptId.startsWith(PREFIX)) throw new Error('ATTEMPT_NOT_FOUND');
    const record = await repo.load(attemptId);
    if (!record || record.ownerId !== actorId) throw new Error('ATTEMPT_NOT_FOUND');
    const position = positionFromAttempt(record.runs[0]?.chapterKey);
    if (!knownPosition(position)) throw new Error('ATTEMPT_NOT_FOUND');
    // Every persisted chapter must belong to the exact role-specific arc.
    const arc = previewArc(position);
    replaySeason(arc, record);
    return {record, position, arc};
  }
  return {
    actorId,
    async start(input: {id:string; position:CareerPositionKey; role:NarrativeRole; experience:ExperienceBand; comparisonAuthorized:boolean}) {
      if (!input.id.startsWith(PREFIX) || !knownPosition(input.position)) throw new Error('INVALID_REQUEST');
      const view = await service(input.position).start({
        attemptId:input.id, actorId, role:input.role, experience:input.experience,
        comparisonAuthorized:input.comparisonAuthorized,
      });
      return {...view, position:input.position};
    },
    async view(id:string) {
      const {position} = await existing(id);
      return {...await service(position).view(id, actorId), position};
    },
    async decide(id:string, revision:number, command:Command) {
      const {position} = await existing(id);
      const result = await service(position).decide(id, actorId, revision, command);
      if (!result.finishedArc) return {...result,position};
      // The legacy season has a different year-end dilemma; never reuse that
      // role-inaccurate text for the new position-specific trajectories.
      const {record,arc} = await existing(id);
      const history = positionChronology(position, replaySeason(arc,record));
      return {...result,position,year:positionAnnualSummary(history)};
    },
    async graph(id:string) {
      const {record,arc} = await existing(id);
      return projectCausalGraph(replaySeason(arc, record));
    },
    async chronology(id:string) {
      const {record,position,arc} = await existing(id);
      return positionChronology(position, replaySeason(arc, record));
    },
    /**
     * Combine an existing, previously saved transversal attempt with the
     * specialist attempt of this owner. No data migration or event rewrite.
     * A legacy arc has a different universe: report complementary progress
     * without asserting unobserved causal edges between two tracks.
     */
    async complementary(id:string) {
      const {record,position,arc} = await existing(id);
      const specialist = replaySeason(arc,record);
      const candidates = (await repo.listOwned?.(50) ?? []).filter(row =>
        row.ownerId===actorId && row.runs[0]?.chapterKey===PRISMA_ARC[0].key
      );
      let transversal:ReturnType<typeof replaySeason>=[];
      let legacyAttemptFound=false;
      for(const candidate of candidates) {
        try {
          transversal = replaySeason(PRISMA_ARC,candidate,versionResolver());
          legacyAttemptFound=true;
          break;
        } catch {
          // Invalid/retired-unregistered records do not contaminate an owner view.
        }
      }
      return {...complementaryPersonalChronology(position,transversal,specialist),
        legacyAttemptFound};
    },
  };
}
