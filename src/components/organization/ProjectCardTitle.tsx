import { useIsMobile } from '@/lib/hooks/use-mobile';

/**
 * Le nom d'une carte projet. Bureau : il titre le groupe, au-dessus de la
 * carte. Téléphone (`inCard`) : il est la première ligne de la carte.
 */
const ProjectCardTitle = ({ name, dot, inCard = false }: { name: string; dot: string; inCard?: boolean }) => {
  if (useIsMobile() !== inCard) return null;
  return (
    <h3 className={`flex items-center gap-2 text-base font-semibold text-[rgb(var(--color-text-primary))] break-words ${inCard ? 'px-4 pt-3' : 'px-1 pt-1'}`}>
      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${dot}`} aria-hidden="true" />
      <span className="min-w-0">{name}</span>
    </h3>
  );
};

export default ProjectCardTitle;
