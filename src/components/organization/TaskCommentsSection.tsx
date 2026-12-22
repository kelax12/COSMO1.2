import { useEffect, useMemo, useRef, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { getDateLocale } from '@/i18n/format';
import { Trash2 } from 'lucide-react';
import {
  useTeamTaskComments,
  useAddTeamTaskComment,
  useDeleteTeamTaskComment,
  useRestoreComment,
} from '@/modules/team-projects';
import type { OrgMember } from '@/modules/organizations';
import MemberAvatar from './MemberAvatar';
import { showUndoToast } from '@/lib/undo-toast';
import { useT } from '@/i18n/useT';

interface TaskCommentsSectionProps {
  taskId: string;
  members: OrgMember[];
  currentUserId?: string;
  /**
   * Texte d'un commentaire tapé AVANT que la tâche existe (item #3) — posté
   * automatiquement au montage, une fois `taskId` réel disponible (la tâche
   * vient d'être créée en silence par l'appelant). `onAutoSubmitted` efface
   * la file côté appelant pour ne pas reposter au prochain rendu.
   */
  autoSubmitDraft?: string | null;
  onAutoSubmitted?: () => void;
}

/**
 * Fil de commentaires d'une tâche d'équipe (reco #9, mig. 082) — journal
 * immuable, suppression par l'auteur. Mentions : taper « @ » ouvre la liste
 * des membres ; les ids mentionnés sont recalculés du texte à l'envoi.
 */
const TaskCommentsSection = ({ taskId, members, currentUserId, autoSubmitDraft, onAutoSubmitted }: TaskCommentsSectionProps) => {
  const { t } = useT('org');
  const { data: comments = [], isLoading, isError, refetch } = useTeamTaskComments(taskId);
  const addMutation = useAddTeamTaskComment(taskId);
  const deleteMutation = useDeleteTeamTaskComment(taskId);
  const [body, setBody] = useState('');
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  // C-42 — la suppression partait sur un seul clic, sans confirmation ni
  // annulation, et le commentaire disparaissait pour toute l'equipe. C'etait la
  // seule suppression du mode entreprise sans aucun filet.
  //
  // ⚠️ L'arbitrage a tranche pour le toast « Annuler », avec les
  // jumeaux C-41 et C-43, plutot que pour une confirmation. `useRestoreComment`
  // rend le commentaire sous SON identifiant ET a SA place dans le fil : sans
  // l'horodatage, il reviendrait apres des reponses qu'il precedait.
  const restoreMutation = useRestoreComment(taskId);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const memberById = useMemo(() => new Map(members.map((m) => [m.userId, m])), [members]);
  const me = currentUserId ? memberById.get(currentUserId) : undefined;

  // Poste le commentaire mis en attente par le composeur « pré-création »
  // dès que ce composant monte avec un vrai `taskId`. Un seul essai — même
  // sans succès on ne le rejoue pas ici, `addMutation` notifie déjà l'échec.
  useEffect(() => {
    if (!autoSubmitDraft || !autoSubmitDraft.trim()) return;
    const text = autoSubmitDraft.trim();
    const mentions = members.filter((m) => text.includes(`@${m.displayName}`)).map((m) => m.userId);
    addMutation.mutate({ body: text, mentions });
    onAutoSubmitted?.();
    /* eslint-disable-next-line react-hooks/exhaustive-deps --
    un seul essai, a l arrivee d un vrai `taskId`. `autoSubmitDraft`,
       `members` et `addMutation` sont lus a cet instant precis ; les mettre en
       dependance reposterait le brouillon a chaque refetch des membres. */
  }, [taskId]);

  // Détection de la mention en cours : « @ » suivi de texte sans espace,
  // en fin de saisie uniquement (UX simple, pas de curseur milieu de texte).
  const onBodyChange = (value: string) => {
    setBody(value);
    const match = /(?:^|\s)@([^\s@]*)$/.exec(value);
    setMentionQuery(match ? match[1].toLowerCase() : null);
  };

  const mentionCandidates = useMemo(() => {
    if (mentionQuery === null) return [];
    return members
      .filter((m) => m.userId !== currentUserId)
      .filter((m) => m.displayName.toLowerCase().includes(mentionQuery))
      .slice(0, 5);
  }, [members, mentionQuery, currentUserId]);

  const pickMention = (m: OrgMember) => {
    setBody((prev) => prev.replace(/@[^\s@]*$/, `@${m.displayName} `));
    setMentionQuery(null);
    inputRef.current?.focus();
  };

  const submit = () => {
    const text = body.trim();
    if (!text || addMutation.isPending) return;
    // Mentions recalculées du texte final : robuste aux éditions manuelles.
    const mentions = members
      .filter((m) => text.includes(`@${m.displayName}`))
      .map((m) => m.userId);
    addMutation.mutate({ body: text, mentions }, { onSuccess: () => { setBody(''); setMentionQuery(null); } });
  };

  return (
    <div>
      <h3 className="text-sm font-semibold mb-2 text-[rgb(var(--color-text-primary))]">
        {t('popups.task.commentsTitle')}{comments.length > 0 ? ` (${comments.length})` : ''}
      </h3>

      <div>
      {isLoading ? (
        <p className="text-xs py-3 text-center" style={{ color: 'rgb(var(--color-text-muted))' }}>{t('comments.loading')}</p>
      ) : isError ? (
        // Une erreur réseau/serveur affichée comme « aucun commentaire » est
        // indiscernable d'une vraie absence de commentaire — c'est exactement
        // ce qui a rendu un incident (compte B ne voyait rien) impossible à
        // diagnostiquer depuis l'écran lui-même. On la nomme, avec un moyen
        // de réessayer sans fermer/rouvrir la tâche.
        <div className="text-center py-3">
          <p className="text-xs mb-2" style={{ color: 'rgb(var(--color-text-secondary))' }}>
            {t('comments.loadError')}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="text-xs font-semibold underline"
            style={{ color: 'rgb(var(--color-accent))' }}
          >
            {t('comments.retry')}
          </button>
        </div>
      ) : comments.length > 0 && (
        <ul className="space-y-3 mb-3">
          {comments.map((c) => {
            const author = c.authorId ? memberById.get(c.authorId) : undefined;
            return (
              <li key={c.id} className="flex items-start gap-2.5">
                <MemberAvatar avatar={author?.avatar} name={author?.displayName ?? '?'} size={28} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline gap-2">
                    <span className="text-xs font-semibold truncate" style={{ color: 'rgb(var(--color-text-primary))' }}>
                      {author?.displayName ?? t('comments.formerMember')}
                    </span>
                    <span className="text-[10px] shrink-0" style={{ color: 'rgb(var(--color-text-muted))' }}>
                      {formatDistanceToNow(new Date(c.createdAt), { addSuffix: true, locale: getDateLocale() })}
                    </span>
                  </div>
                  <p className="text-sm whitespace-pre-wrap break-words" style={{ color: 'rgb(var(--color-text-primary))' }}>
                    {c.body}
                  </p>
                </div>
                {c.authorId === currentUserId && (
                  <button
                    type="button"
                    onClick={() => {
                      deleteMutation.mutate(c.id, {
                        onSuccess: () => showUndoToast(
                          t('comments.deleted'),
                          () => restoreMutation.mutate(c),
                        ),
                      });
                    }}
                    disabled={deleteMutation.isPending}
                    aria-label={t('comments.deleteAria')}
                    // C-57 — 28 x 28 px avant : la zone tactile epousait l'icone.
                    // Trouve en verifiant la conformite de C-57, dont la garde ne
                    // mesure que l'etat initial de six ROUTES, jamais une modale.
                    // Marges negatives pour que la rangee du fil ne grandisse pas.
                    className="shrink-0 -my-2 min-h-touch min-w-touch rounded-lg flex items-center justify-center hover:bg-red-500/10 hover:text-red-500 transition-colors disabled:opacity-50"
                    style={{ color: 'rgb(var(--color-text-muted))' }}
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <div className="relative shrink-0">
        {mentionCandidates.length > 0 && (
          <ul
            className="absolute bottom-full mb-1 left-0 right-0 rounded-xl border shadow-lg overflow-hidden z-10"
            style={{ borderColor: 'rgb(var(--color-border))', backgroundColor: 'rgb(var(--color-surface))' }}
            role="listbox"
            aria-label={t('comments.mentionAria')}
          >
            {mentionCandidates.map((m) => (
              <li key={m.userId}>
                <button
                  type="button"
                  role="option"
                  aria-selected="false"
                  onClick={() => pickMention(m)}
                  className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-[rgb(var(--color-hover))] transition-colors"
                >
                  <MemberAvatar avatar={m.avatar} name={m.displayName} size={20} />
                  <span className="text-sm" style={{ color: 'rgb(var(--color-text-primary))' }}>{m.displayName}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex items-start gap-2.5">
          {me && <span className="mt-1.5 shrink-0"><MemberAvatar avatar={me.avatar} name={me.displayName} size={28} /></span>}
          <div className="flex min-w-0 flex-1 flex-col items-end gap-2">
          <textarea
            ref={inputRef}
            value={body}
            onChange={(e) => onBodyChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && mentionCandidates.length === 0) {
                e.preventDefault();
                submit();
              }
            }}
            rows={body ? 3 : 1}
            maxLength={2000}
            placeholder={t('comments.placeholder')}
            aria-label={t('comments.placeholder')}
            // Vide : l'invite reste sur une ligne, même sur téléphone.
            className={`w-full min-h-11 px-3 py-2.5 text-sm rounded-xl border resize-none focus:outline-none focus:border-[rgb(var(--color-accent))] ${body ? '' : 'overflow-hidden whitespace-nowrap'}`}
            style={{
              borderColor: 'rgb(var(--color-border))',
              backgroundColor: 'rgb(var(--color-surface))',
              color: 'rgb(var(--color-text-primary))',
            }}
          />
          {/* Bordé, pas bleu : le bouton plein de la fiche est « Sauvegarder ». */}
          {body.trim() && <button
            type="button"
            onClick={submit}
            disabled={addMutation.isPending}
            aria-label={t('comments.sendAria')}
            // C-57 — 40 x 40 px avant, 4 px sous la cible. Meme famille de geste
            // que la suppression juste au-dessus, meme composant : les corriger
            // separement aurait laisse la moitie du fil sous la cible.
            className="shrink-0 min-h-touch min-w-touch px-3 rounded-xl text-sm font-semibold flex items-center justify-center transition-colors disabled:opacity-40 border border-[rgb(var(--color-border))] text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))]"
          >
            {t('comments.send')}
          </button>}
          </div>
        </div>
      </div>
      </div>
    </div>
  );
};

export default TaskCommentsSection;
