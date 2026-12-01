import React from 'react';
import { Printer, Trash2 } from 'lucide-react';
import { useSeoMeta } from '@/lib/useSeoMeta';
import { safeParse } from '@/lib/safe-json';
import { canonicalUrl, routeSlug } from '@/i18n/routes';
import { useT } from '@/i18n/useT';
import ToolShell, { usePersistedState } from './ToolShell';

// Outil gratuit (Objectif 2K, mot clé « to do list en ligne ») : une liste de
// tâches à cocher, gardée dans le navigateur, imprimable comme check-list.

interface Item { id: string; texte: string; fait: boolean }
interface Etat { items: Item[] }
const KEY = 'cosmo_outil_todo_list';
const MAX = 50;
const LONGUEUR = 120;
const initial = (): Etat => ({ items: [] });

export function lireEtat(brut: string | null): Etat {
  const e = safeParse<Partial<Etat>>(brut);
  if (!e || typeof e !== 'object' || !Array.isArray(e.items)) return initial();
  const items = e.items
    .filter((i): i is Item => !!i && typeof i === 'object' && typeof (i as Item).texte === 'string')
    .slice(0, MAX)
    .map((i, n) => ({ id: typeof i.id === 'string' && i.id ? i.id : `t${n}`, texte: i.texte.slice(0, LONGUEUR), fait: i.fait === true }));
  return { items };
}

const nouvelId = () => `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const TodoListToolPage: React.FC = () => {
  const { locale } = useT('landing');
  const { t: tSeo } = useT('seo');
  const { t } = useT('tools');
  const [etat, setEtat] = usePersistedState<Etat>(KEY, initial(), lireEtat);
  const [saisie, setSaisie] = React.useState('');
  useSeoMeta({
    title: tSeo('todoListTool.title'),
    description: tSeo('todoListTool.description'),
    canonical: canonicalUrl(`/${routeSlug('todoListTool', 'fr')}`, locale),
  });

  const ajouter = (e: React.FormEvent) => {
    e.preventDefault();
    const texte = saisie.trim().slice(0, LONGUEUR);
    if (!texte || etat.items.length >= MAX) return;
    setEtat((s) => ({ items: [...s.items, { id: nouvelId(), texte, fait: false }] }));
    setSaisie('');
  };
  const basculer = (id: string) => setEtat((s) => ({ items: s.items.map((i) => (i.id === id ? { ...i, fait: !i.fait } : i)) }));
  const retirer = (id: string) => setEtat((s) => ({ items: s.items.filter((i) => i.id !== id) }));
  const faites = etat.items.filter((i) => i.fait).length;

  return (
    <ToolShell
      cta="outil-todo-list"
      title={t('todo.title')}
      intro={t('todo.intro')}
      ctaTitle={t('todo.ctaTitle')}
      ctaText={t('todo.ctaText')}
      howTitle={t('todo.howTitle')}
      how={[t('todo.how1'), t('todo.how2')]}
      demoPath="/tasks"
    >
      <div className="max-w-2xl">
        <form onSubmit={ajouter} className="flex gap-2 mb-5 print:hidden">
          <label className="sr-only" htmlFor="todo-saisie">{t('todo.inputLabel')}</label>
          <input
            id="todo-saisie"
            value={saisie}
            maxLength={LONGUEUR}
            placeholder={t('todo.placeholder')}
            onChange={(e) => setSaisie(e.target.value)}
            className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <button type="submit" disabled={etat.items.length >= MAX} className="rounded-xl bg-blue-600 text-white font-semibold px-4 py-2 text-sm hover:bg-blue-700 disabled:opacity-50">
            {t('todo.add')}
          </button>
        </form>

        <section aria-labelledby="todo-liste">
          <h2 id="todo-liste" className="text-xl font-bold mb-3">{t('todo.listTitle')}</h2>
          {etat.items.length === 0 ? (
            <p className="text-sm text-slate-500">{t('todo.empty')}</p>
          ) : (
            <ul className="divide-y divide-slate-200 border-y border-slate-200">
              {etat.items.map((i) => (
                <li key={i.id} className="flex items-center gap-3 py-2">
                  <input
                    id={`todo-${i.id}`}
                    type="checkbox"
                    checked={i.fait}
                    onChange={() => basculer(i.id)}
                    className="h-4 w-4 rounded border-slate-300"
                  />
                  <label htmlFor={`todo-${i.id}`} className={`flex-1 text-sm ${i.fait ? 'line-through text-slate-400' : ''}`}>{i.texte}</label>
                  <button type="button" onClick={() => retirer(i.id)} aria-label={t('todo.remove')} className="text-slate-400 hover:text-red-600 print:hidden">
                    <Trash2 size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-3 print:hidden">
            <p className="text-xs text-slate-500 flex-1">{t('todo.progress', { done: String(faites), total: String(etat.items.length) })}</p>
            {faites > 0 && (
              <button type="button" onClick={() => setEtat((s) => ({ items: s.items.filter((i) => !i.fait) }))} className="text-sm text-blue-700 hover:underline">
                {t('todo.clearDone')}
              </button>
            )}
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-50">
              <Printer size={16} /> {t('todo.print')}
            </button>
          </div>
        </section>
      </div>
    </ToolShell>
  );
};

export default TodoListToolPage;
