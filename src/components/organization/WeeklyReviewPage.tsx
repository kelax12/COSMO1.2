// La revue de la semaine (`/entreprise/review`) : une page lisible de haut en
// bas. Ce qui a avancé, ce qui a dérapé, qui est en tension, ce qu'il faut
// trancher, puis le compte rendu. Aucune entrée de navigation : on y vient par
// « À décider » (ou Statistiques). Réservée à l'administrateur.
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { TEAM_TASKS_READ_LIMIT } from '@/modules/team-projects';
import type { OrgMember } from '@/modules/organizations';
import { useSaveWeeklyReview, useWeeklyReviews } from '@/modules/organizations/governance.hooks';
import { useT } from '@/i18n/useT';
import { MAX_ARBITRATIONS, overdueTasks, reviewSummary, type ReviewScope } from './weekly-review.helpers';
import { reviewText } from './weekly-review-facts';
import { reviewPath } from './weekly-review.links';
import { useReviewData, type ReviewData } from './use-review-data';
import { useReviewActions, useReviewDraft } from './use-review-draft';
import { ProgressBlock, SlippedBlock, TensionBlock } from './WeeklyReviewBlocks';
import WeeklyReviewDecide from './WeeklyReviewDecide';
import WeeklyReviewReport, { REPORT_FIELD_ID } from './WeeklyReviewReport';
import WeeklyReviewScope from './WeeklyReviewScope';
import WeeklyReviewHistory from './WeeklyReviewHistory';
import TruncatedDataNotice from './TruncatedDataNotice';
import { OrgTabSkeleton } from './OrgLoadingSkeletons';
import { dayLabel } from './absences/day-label';
import { PRIMARY, SECONDARY } from './apercu-decisions.styles';
import { CARD } from './MyWorkCards';

interface Props {
  orgId: string;
  members: OrgMember[];
  currentUserId?: string;
}

interface BodyProps {
  orgId: string;
  members: OrgMember[];
  me: string;
  scopeValue: string;
}

/** Les revues enregistrées de ce périmètre, et l'enregistrement d'une nouvelle. */
function useReviewStore(orgId: string, scope: ReviewScope) {
  const { data: all = [] } = useWeeklyReviews(orgId);
  const save = useSaveWeeklyReview(orgId);
  const scopeType = scope.kind === 'base' ? 'org' as const : scope.kind;
  const scopeId = scope.kind === 'team' ? scope.teamId : scope.kind === 'project' ? scope.projectId : null;
  const history = all.filter((r) =>
    (scope.kind === 'base' ? r.scopeType === 'org' || r.scopeType === 'subtree' : r.scopeType === scopeType)
    && (r.scopeId ?? null) === scopeId);
  return { history, save, scopeType, scopeId };
}

function ReviewHeader({ data, range, scopeValue }: { data: ReviewData; range: string; scopeValue: string }) {
  const { t } = useT('orgAdmin');
  const navigate = useNavigate();
  const finish = () => {
    const field = document.getElementById(REPORT_FIELD_ID);
    field?.focus();
    field?.scrollIntoView({ block: 'center' });
  };
  return (
    <header className="flex flex-wrap items-start justify-between gap-2">
      <div className="min-w-0">
        <Link to="/entreprise" className="inline-flex items-center gap-1 min-h-11 md:min-h-6 text-xs text-[rgb(var(--color-text-muted))] hover:text-[rgb(var(--color-text-primary))]">
          <ArrowLeft size={14} aria-hidden="true" /> {t('lot8Review.back')}
        </Link>
        <h2 className="text-lg font-bold text-[rgb(var(--color-text-primary))]">{range}</h2>
        <WeeklyReviewScope
          value={scopeValue}
          base={{ value: 'base', label: t('weeklyReview.scopeOrg') }}
          teams={data.teams.map((team) => ({ value: `team:${team.id}`, label: team.name }))}
          projects={data.liveProjects.map((p) => ({ value: `project:${p.id}`, label: p.name }))}
          onChange={(value) => navigate(reviewPath(value), { replace: true })}
        />
      </div>
      <button type="button" className={PRIMARY} onClick={finish}>{t('lot8Review.finish')}</button>
    </header>
  );
}

const ReviewBody = ({ orgId, members, me, scopeValue }: BodyProps) => {
  const i18n = useT('orgAdmin');
  const data = useReviewData(orgId, members, scopeValue);
  const { draft, savedText, edit, record, forget, markSaved } = useReviewDraft(orgId, me, scopeValue);
  const actions = useReviewActions(orgId, record, forget);
  const { history, save, scopeType, scopeId } = useReviewStore(orgId, data.scope);

  const decided = new Map(draft.decisions.map((d) => [d.taskId, d]));
  // Un report décidé PENDANT la revue est une décision, pas un dérapage.
  const slipped = data.review.slipped.filter((s) => decided.get(s.taskId)?.kind !== 'postponed');
  const pendingAll = overdueTasks(data.tasks, data.now).filter((task) => !decided.has(task.id));
  const pending = pendingAll.slice(0, Math.max(0, MAX_ARBITRATIONS - decided.size));
  const range = i18n.t('lot8Review.range', { start: dayLabel(data.week.from), end: dayLabel(data.week.to) });
  const text = savedText ?? draft.text ?? reviewText(i18n, {
    range,
    review: data.review,
    slipped,
    atRisk: data.risks.atRisk,
    okrPercent: data.okrPercent,
    decisions: draft.decisions,
    remaining: pendingAll.map((task) => task.name),
  });

  const saveReview = async () => {
    try {
      await save.mutateAsync({
        scopeType,
        scopeId,
        summary: { ...reviewSummary(data.review), slipped: slipped.length, blocked: pendingAll.length + decided.size },
        note: text,
      });
    } catch {
      return; // Le hook l'a dit ; le brouillon reste.
    }
    markSaved(text);
  };

  if (data.isLoading) return <OrgTabSkeleton label={i18n.t('page.tabLoading')} />;
  if (data.isError) {
    return (
      <div role="alert" className={CARD}>
        <p className="mb-2 text-sm text-[rgb(var(--color-text-primary))]">{i18n.t('lot8Review.loadFailed')}</p>
        <button type="button" className={SECONDARY} onClick={() => data.refetch()}>{i18n.t('lot8Review.retry')}</button>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <ReviewHeader data={data} range={range} scopeValue={scopeValue} />
      {data.truncated && <TruncatedDataNotice limit={TEAM_TASKS_READ_LIMIT} />}
      <ProgressBlock data={data} />
      <SlippedBlock data={data} slipped={slipped} scopeValue={scopeValue} />
      <TensionBlock orgId={orgId} data={data} />
      <WeeklyReviewDecide
        orgId={orgId}
        data={data}
        members={members}
        decisions={draft.decisions}
        pending={pending}
        hidden={pendingAll.length - pending.length}
        actions={actions}
        scopeValue={scopeValue}
      />
      <WeeklyReviewReport
        text={text}
        edited={draft.text !== null}
        saved={savedText !== null}
        saving={save.isPending}
        onEdit={edit}
        onSave={saveReview}
      />
      <WeeklyReviewHistory reviews={history} />
    </div>
  );
};

const WeeklyReviewPage = ({ orgId, members, currentUserId }: Props) => {
  const { t } = useT('orgAdmin');
  const [searchParams] = useSearchParams();
  const me = members.find((m) => m.userId === currentUserId);
  // L'annuaire pas encore lu : on attend, on ne renvoie pas un administrateur.
  if (!me) return <OrgTabSkeleton label={t('page.tabLoading')} />;
  if (me.role !== 'admin') return <Navigate to="/entreprise" replace />;
  const raw = searchParams.get('scope') ?? 'base';
  const scopeValue = /^(team|project):[A-Za-z0-9_-]{1,64}$/.test(raw) ? raw : 'base';
  return <ReviewBody key={`${orgId}:${scopeValue}`} orgId={orgId} members={members} me={me.userId} scopeValue={scopeValue} />;
};

export default WeeklyReviewPage;
