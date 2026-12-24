import { describe, it, expect, beforeEach, vi } from 'vitest';
import { supabaseMock } from '@/test/supabase-mock';

vi.mock('@/lib/supabase', async () => {
  const { supabaseMock: mock } = await import('@/test/supabase-mock');
  return { supabase: mock.client };
});
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }));

import { SupabaseTeamProjectsRepository } from './supabase.repository';

const repo = new SupabaseTeamProjectsRepository();

const projectRow = {
  id: 'p1', org_id: 'org1', name: 'Site web', color: 'green',
  created_by: 'u1', archived_at: null, created_at: '2026-07-01T10:00:00.000Z', team_id: 't1',
};

const taskRow = {
  id: 'tk1', org_id: 'org1', project_id: 'p1', name: 'Maquette',
  description: 'desc', priority: 2, deadline: '2026-07-20', estimated_time: 60,
  assignee_ids: ['u2'], created_by: 'u1', completed: false, status: 'todo', completed_at: null,
  created_at: '2026-07-01T10:00:00.000Z', updated_at: '2026-07-02T10:00:00.000Z',
};

beforeEach(() => supabaseMock.reset());

describe('SupabaseTeamProjectsRepository — projets', () => {
  // Meme verrou que `get_my_tasks` (mig. 085) : ce test fixe le CHEMIN D ACCES.
  // La policy `team_projects_select` filtre par `can_access_team_project(id)`,
  // un appel de fonction sur une colonne — donc Seq Scan + CTE recursive PAR
  // LIGNE (~60x le cout par ligne du predicat de `tasks`, mesure en prod).
  // Si quelqu un rebascule sur `.from('team_projects')`, la regression revient
  // sans aucun symptome visible avant la montee en charge.
  it('getProjects: passe par la RPC indexable get_my_team_projects (pas de SELECT direct)', async () => {
    supabaseMock.queueRpc('get_my_team_projects', { data: [projectRow] });
    await repo.getProjects('org1');

    expect(supabaseMock.rpcCalls.map((c) => c.fn)).toContain('get_my_team_projects');
    expect(supabaseMock.queries.filter((q) => q.table === 'team_projects')).toHaveLength(0);
  });

  it('getProjects: passe org_id en argument de RPC, lit par pages de 500 (created_at desc), mappe en camelCase', async () => {
    supabaseMock.queueRpc('get_my_team_projects', { data: [projectRow] });
    const result = await repo.getProjects('org1');

    expect(supabaseMock.rpcCalls.find((c) => c.fn === 'get_my_team_projects')?.args)
      .toEqual({ p_org: 'org1' });
    expect(supabaseMock.argsOf('get_my_team_projects', 'order')).toEqual(['created_at', { ascending: false }]);
    expect(supabaseMock.argsOf('get_my_team_projects', 'range')).toEqual([0, 499]);
    expect(result).toEqual([{
      id: 'p1', orgId: 'org1', name: 'Site web', color: 'green',
      createdBy: 'u1', archivedAt: null, createdAt: projectRow.created_at, teamId: 't1',
      // Mig. 153 : une ligne lue AVANT son application n'a pas ces colonnes ;
      // le mapper leur donne le défaut serveur, jamais `undefined`.
      description: null, ownerId: null, status: 'active', startDate: null, dueDate: null,
      isTemplate: false, templatePayload: null,
      // Mig. 190 : même règle pour la santé déclarée.
      health: null, healthNote: null, healthUpdatedAt: null, healthUpdatedBy: null,
    }]);
  });

  // « Entreprise avec 500 projets » (audit du 2026-09-24) : un plafond unique
  // de 200 masquait le reste du portefeuille. Une page pleine en appelle une autre.
  it('getProjects: une page pleine déclenche la page suivante, rien n est masqué', async () => {
    const page = Array.from({ length: 500 }, (_, i) => ({ ...projectRow, id: `p${i}` }));
    supabaseMock.queueRpc('get_my_team_projects', { data: page });
    supabaseMock.queueRpc('get_my_team_projects', { data: [{ ...projectRow, id: 'p500' }] });
    const result = await repo.getProjects('org1');
    expect(result).toHaveLength(501);
    expect(supabaseMock.argsOf('get_my_team_projects', 'range', 1)).toEqual([500, 999]);
  });

  // Témoin du défaut relevé le 2026-09-24 : `order asc + limit(200)` gardait
  // les 200 PLUS ANCIENS, donc une organisation qui passait 200 projets ne
  // voyait plus ceux qu'elle venait de créer. L'affichage reste chronologique.
  it("getProjects: rend l'ordre chronologique alors que le serveur lit les plus récents", async () => {
    const newer = { ...projectRow, id: 'p2', created_at: '2026-08-01T10:00:00.000Z' };
    supabaseMock.queueRpc('get_my_team_projects', { data: [newer, projectRow] });
    const result = await repo.getProjects('org1');
    expect(result.map((p) => p.id)).toEqual(['p1', 'p2']);
  });

  it('getProjects: data null → tableau vide, erreur DB → rejet normalisé', async () => {
    supabaseMock.queueRpc('get_my_team_projects', { data: null });
    expect(await repo.getProjects('org1')).toEqual([]);

    supabaseMock.queueRpc('get_my_team_projects', { data: null, error: { message: 'boom', code: '42P01' } });
    await expect(repo.getProjects('org1')).rejects.toBeTruthy();
  });

  it('createProject: created_by = auth.uid, org_id = paramètre — jamais depuis l\'input (anti-mass-assignment)', async () => {
    supabaseMock.queueTable('team_projects', { data: { ...projectRow, created_by: supabaseMock.user?.id } });
    await repo.createProject('org1', { name: 'Site web', color: 'green', teamId: 't1' });

    const inserted = supabaseMock.argsOf('team_projects', 'insert')?.[0] as Record<string, unknown>;
    // L'id est désormais généré côté client (pas de SELECT de représentation
    // après l'insert — bug #9), le reste est whitelisté.
    expect(typeof inserted.id).toBe('string');
    expect(inserted).toEqual({
      id: inserted.id,
      org_id: 'org1', created_by: supabaseMock.user?.id,
      name: 'Site web', color: 'green', team_id: 't1', category_id: null,
    });
  });

  it('createProject: défauts — color "blue", team_id null', async () => {
    supabaseMock.queueTable('team_projects', { data: projectRow });
    await repo.createProject('org1', { name: 'X' });

    const inserted = supabaseMock.argsOf('team_projects', 'insert')?.[0] as Record<string, unknown>;
    expect(inserted.color).toBe('blue');
    expect(inserted.team_id).toBeNull();
  });

  it('createProject: rejette si non authentifié, sans INSERT', async () => {
    supabaseMock.user = null;
    await expect(repo.createProject('org1', { name: 'X' })).rejects.toMatchObject({ code: 'not_authenticated' });
    expect(supabaseMock.queries).toHaveLength(0);
  });

  it('updateProject: patch whitelisté — org_id/created_by jamais transmis même si présents dans l\'input', async () => {
    supabaseMock.queueTable('team_projects', { data: projectRow });
    await repo.updateProject('p1', {
      name: 'Renommé', color: 'red', teamId: null, archived: true,
      // Champs forgés : doivent être IGNORÉS par la whitelist.
      orgId: 'attacker-org', createdBy: 'attacker-uid',
    } as never);

    const patch = supabaseMock.argsOf('team_projects', 'update')?.[0] as Record<string, unknown>;
    expect(Object.keys(patch).sort()).toEqual(['archived_at', 'color', 'name', 'team_id']);
    expect(patch.name).toBe('Renommé');
    expect(patch.team_id).toBeNull();
    expect(typeof patch.archived_at).toBe('string'); // archived: true → timestamp
    expect(supabaseMock.argsOf('team_projects', 'eq')).toEqual(['id', 'p1']);
  });

  it('updateProject: archived false → archived_at null ; champs absents non inclus', async () => {
    supabaseMock.queueTable('team_projects', { data: projectRow });
    await repo.updateProject('p1', { archived: false });

    const patch = supabaseMock.argsOf('team_projects', 'update')?.[0] as Record<string, unknown>;
    expect(patch).toEqual({ archived_at: null });
  });

  it('updateProject: normalise les erreurs DB', async () => {
    supabaseMock.queueTable('team_projects', { data: null, error: { message: 'denied', code: '42501' } });
    await expect(repo.updateProject('p1', { name: 'X' })).rejects.toBeTruthy();
  });
});

describe('SupabaseTeamProjectsRepository — tâches', () => {
  // Meme verrou de chemin d acces que getProjects ci-dessus (mig. 113).
  it('getTasks: passe par la RPC indexable get_my_team_tasks (pas de SELECT direct)', async () => {
    supabaseMock.queueRpc('get_my_team_tasks', { data: [taskRow] });
    await repo.getTasks('org1');

    expect(supabaseMock.rpcCalls.map((c) => c.fn)).toContain('get_my_team_tasks');
    expect(supabaseMock.queries.filter((q) => q.table === 'team_tasks')).toHaveLength(0);
  });

  it('getTasks: org_id passe en argument de RPC (plus de eq), ordonne created_at desc, cap 1000, mappe en camelCase', async () => {
    supabaseMock.queueRpc('get_my_team_tasks', { data: [taskRow] });
    const result = await repo.getTasks('org1');

    expect(supabaseMock.rpcCalls.find((c) => c.fn === 'get_my_team_tasks')?.args)
      .toEqual({ p_org: 'org1' });
    const eqCalls = supabaseMock.callsFor('get_my_team_tasks').filter((c) => c.method === 'eq');
    expect(eqCalls.map((c) => c.args)).toEqual([]);
    expect(supabaseMock.argsOf('get_my_team_tasks', 'order')).toEqual(['created_at', { ascending: false }]);
    expect(supabaseMock.argsOf('get_my_team_tasks', 'limit')).toEqual([1000]);
    expect(result).toEqual([{
      id: 'tk1', orgId: 'org1', projectId: 'p1', name: 'Maquette',
      description: 'desc', priority: 2, deadline: '2026-07-20', estimatedTime: 60,
      assigneeIds: ['u2'], createdBy: 'u1', completed: false, status: 'todo', completedAt: null, customStatusId: null, health: null, validatorId: null,
      createdAt: taskRow.created_at, updatedAt: taskRow.updated_at, startDate: '',
    }]);
  });

  it('getTasks: applique tous les filtres fournis (projectId eq, assigneeId contains, completed eq)', async () => {
    // Les filtres applicatifs restent cote PostgREST : ils s appliquent au
    // resultat d une RPC `SETOF` exactement comme a une table.
    supabaseMock.queueRpc('get_my_team_tasks', { data: [] });
    await repo.getTasks('org1', { projectId: 'p1', assigneeId: 'u2', completed: false });

    const calls = supabaseMock.callsFor('get_my_team_tasks');
    expect(calls.filter((c) => c.method === 'eq').map((c) => c.args)).toEqual([
      ['project_id', 'p1'], ['completed', false],
    ]);
    expect(supabaseMock.argsOf('get_my_team_tasks', 'contains')).toEqual(['assignee_ids', ['u2']]);
  });

  // Audit du 2026-09-24 : l'Aperçu et les Statistiques filtraient côté client
  // les 1 000 dernières tâches CRÉÉES. Le tri « ouvertes OU terminées depuis »
  // doit partir au serveur, sinon il s'applique à un extrait déjà coupé.
  it('getTasks: openOrCompletedSince part au serveur (or=, valeur entre guillemets), avant le plafond', async () => {
    supabaseMock.queueRpc('get_my_team_tasks', { data: [] });
    await repo.getTasks('org1', { openOrCompletedSince: '2026-08-25T00:00:00.000Z' });

    expect(supabaseMock.argsOf('get_my_team_tasks', 'or'))
      .toEqual(['completed.eq.false,completed_at.gte."2026-08-25T00:00:00.000Z"']);
    const methods = supabaseMock.callsFor('get_my_team_tasks').map((c) => c.method);
    expect(methods.indexOf('or')).toBeLessThan(methods.indexOf('limit'));
  });

  // Aperçu (2026-09-24) : « mes tâches » ne doit plus dépendre du plafond de
  // l'ORGANISATION. Chaque filtre part au serveur, avant le `limit`.
  it('getTasks: lectures ciblées de l Aperçu, filtres serveur puis tri et plafond propres', async () => {
    supabaseMock.queueRpc('get_my_team_tasks', { data: [] });
    await repo.getTasks('org1', {
      assigneeId: 'me', createdBy: 'me', status: 'review', deadlineFrom: '2026-09-24',
      createdSince: '2026-09-10T00:00:00.000Z', ids: ['a', 'b'], orderBy: 'deadline', limit: 30,
    });
    expect(supabaseMock.argsOf('get_my_team_tasks', 'contains')).toEqual(['assignee_ids', ['me']]);
    expect(supabaseMock.argsOf('get_my_team_tasks', 'in')).toEqual(['id', ['a', 'b']]);
    expect(supabaseMock.argsOf('get_my_team_tasks', 'gte')).toEqual(['deadline', '2026-09-24']);
    expect(supabaseMock.argsOf('get_my_team_tasks', 'order')).toEqual(['deadline', { ascending: true }]);
    expect(supabaseMock.argsOf('get_my_team_tasks', 'limit')).toEqual([30]);
    const methods = supabaseMock.callsFor('get_my_team_tasks').map((c) => c.method);
    expect(methods.indexOf('contains')).toBeLessThan(methods.indexOf('limit'));
  });

  it('getTasks: ids vide ne part pas au serveur ; la recherche échappe les jokers ILIKE', async () => {
    expect(await repo.getTasks('org1', { ids: [] })).toEqual([]);
    expect(supabaseMock.rpcCalls).toHaveLength(0);

    supabaseMock.queueRpc('get_my_team_tasks', { data: [] });
    await repo.getTasks('org1', { search: '50%_off', limit: 8 });
    expect(supabaseMock.argsOf('get_my_team_tasks', 'ilike')).toEqual(['name', '%50\\%\\_off%']);
  });

  it('getTasks: sans openOrCompletedSince, aucun or= (lecture complète inchangée)', async () => {
    supabaseMock.queueRpc('get_my_team_tasks', { data: [] });
    await repo.getTasks('org1');
    expect(supabaseMock.callsFor('get_my_team_tasks').some((c) => c.method === 'or')).toBe(false);
  });

  it('getTasks: mappe les défauts (description/deadline/estimated_time/assignee_ids null)', async () => {
    supabaseMock.queueRpc('get_my_team_tasks', {
      data: [{ ...taskRow, description: null, deadline: null, estimated_time: null, assignee_ids: null }],
    });
    const [task] = await repo.getTasks('org1');
    expect(task.description).toBeUndefined();
    expect(task.deadline).toBe('');
    expect(task.estimatedTime).toBeUndefined();
    expect(task.assigneeIds).toEqual([]);
  });

  it('getTasks: normalise les erreurs DB', async () => {
    supabaseMock.queueRpc('get_my_team_tasks', { data: null, error: { message: 'boom', code: '42P01' } });
    await expect(repo.getTasks('org1')).rejects.toBeTruthy();
  });

  it('createTask: created_by = auth.uid, org_id = paramètre, défauts appliqués', async () => {
    supabaseMock.queueTable('team_tasks', { data: { ...taskRow, created_by: supabaseMock.user?.id } });
    await repo.createTask('org1', { projectId: 'p1', name: 'Maquette' });

    const inserted = supabaseMock.argsOf('team_tasks', 'insert')?.[0] as Record<string, unknown>;
    expect(inserted).toEqual({
      org_id: 'org1', created_by: supabaseMock.user?.id, project_id: 'p1', name: 'Maquette',
      description: null, priority: 3, deadline: null, estimated_time: null, assignee_ids: [],
      status: 'todo', category_id: null,
    });
  });

  it('createTask: rejette si non authentifié, sans INSERT', async () => {
    supabaseMock.user = null;
    await expect(repo.createTask('org1', { projectId: 'p1', name: 'X' })).rejects.toMatchObject({ code: 'not_authenticated' });
    expect(supabaseMock.queries).toHaveLength(0);
  });

  it('createTask: normalise les erreurs DB', async () => {
    supabaseMock.queueTable('team_tasks', { data: null, error: { message: 'denied', code: '42501' } });
    await expect(repo.createTask('org1', { projectId: 'p1', name: 'X' })).rejects.toBeTruthy();
  });

  it('updateTask: patch whitelisté champ par champ — org_id/created_by jamais transmis', async () => {
    supabaseMock.queueTable('team_tasks', { data: taskRow });
    await repo.updateTask('tk1', {
      name: 'Renommée', description: '', priority: 1, deadline: '',
      estimatedTime: 90, projectId: 'p2', completed: true,
      orgId: 'attacker-org', createdBy: 'attacker-uid', // forgés : ignorés
    } as never);

    const patch = supabaseMock.argsOf('team_tasks', 'update')?.[0] as Record<string, unknown>;
    expect(Object.keys(patch).sort()).toEqual([
      'completed', 'completed_at', 'deadline',
      'description', 'estimated_time', 'name', 'priority', 'project_id',
    ]);
    expect(patch.description).toBeNull(); // '' → null
    expect(patch.deadline).toBeNull();    // '' → null
    expect(patch.completed).toBe(true);
    expect(typeof patch.completed_at).toBe('string');
    expect(supabaseMock.argsOf('team_tasks', 'eq')).toEqual(['id', 'tk1']);
  });

  it('updateTask: les assignés partent par écart, jamais par liste (mig. 299)', async () => {
    supabaseMock.queueRpc('change_team_task_assignees', { data: taskRow });
    await repo.updateTask('tk1', { assignees: { add: ['u3'], remove: ['u1'] } });
    expect(supabaseMock.rpcCalls).toEqual([{ fn: 'change_team_task_assignees', args: { p_task: 'tk1', p_add: ['u3'], p_remove: ['u1'] } }]);
    expect(supabaseMock.argsOf('team_tasks', 'update')).toBeUndefined();
  });

  it('updateTask: completed false → completed_at null', async () => {
    supabaseMock.queueTable('team_tasks', { data: taskRow });
    await repo.updateTask('tk1', { completed: false });

    const patch = supabaseMock.argsOf('team_tasks', 'update')?.[0] as Record<string, unknown>;
    expect(patch).toEqual({ completed: false, completed_at: null });
  });

  it('updateTask: durée retirée → estimated_time null', async () => {
    supabaseMock.queueTable('team_tasks', { data: taskRow });
    await repo.updateTask('tk1', { estimatedTime: null });
    expect(supabaseMock.argsOf('team_tasks', 'update')?.[0]).toEqual({ estimated_time: null });
  });

  it('updateTask: normalise les erreurs DB', async () => {
    supabaseMock.queueTable('team_tasks', { data: null, error: { message: 'denied', code: '42501' } });
    await expect(repo.updateTask('tk1', { name: 'X' })).rejects.toBeTruthy();
  });

  // M4 (mig. 152) : supprimer = mettre à la corbeille. Un `.delete()` direct
  // emportait commentaires et sous-tâches en cascade, et la policy DELETE ne
  // s'ouvre plus qu'aux admins.
  it('deleteTask: passe par trash_team_task, jamais par un DELETE ; erreur → rejet normalisé', async () => {
    supabaseMock.queueRpc('trash_team_task', { data: null });
    await repo.deleteTask('tk1');
    expect(supabaseMock.rpcCalls).toEqual([{ fn: 'trash_team_task', args: { p_task: 'tk1' } }]);
    expect(supabaseMock.callsFor('team_tasks')).toHaveLength(0);

    supabaseMock.queueRpc('trash_team_task', { data: null, error: { message: 'forbidden', code: '42501' } });
    await expect(repo.deleteTask('tk1')).rejects.toBeTruthy();
  });

  it('restoreTask: passe par restore_team_task', async () => {
    supabaseMock.queueRpc('restore_team_task', { data: null });
    await repo.restoreTask('tk1');
    expect(supabaseMock.rpcCalls).toEqual([{ fn: 'restore_team_task', args: { p_task: 'tk1' } }]);
  });

  it('getTrash: mappe les lignes de get_team_trash', async () => {
    supabaseMock.queueRpc('get_team_trash', {
      data: [{ id: 't', project_id: 'p', name: 'N', deleted_at: '2026-09-24T10:00:00Z', deleted_by: 'u', created_by: 'c' }],
    });
    await expect(repo.getTrash('org1')).resolves.toEqual([
      { id: 't', projectId: 'p', name: 'N', deletedAt: '2026-09-24T10:00:00Z', deletedBy: 'u', createdBy: 'c' },
    ]);
  });
});

describe('SupabaseTeamProjectsRepository — dépendances de tâches', () => {
  // Troisieme verrou de chemin d'acces de ce fichier (apres projets et taches).
  // La policy `team_task_dependencies_select` delegue son perimetre a
  // `team_tasks` : elle payait donc `can_access_team_project`, et sa CTE
  // recursive, UNE FOIS PAR ARETE. Invisible aujourd'hui (0 ligne), couteux
  // des que le graphe de dependances porte du volume. Cf. mig. 117.
  it('getTaskDependencies: passe par la RPC indexable (pas de SELECT direct)', async () => {
    supabaseMock.queueRpc('get_my_team_task_dependencies', {
      data: [{ task_id: 'tk1', depends_on_id: 'tk2' }],
    });
    const result = await repo.getTaskDependencies('org1');

    expect(supabaseMock.rpcCalls.map((c) => c.fn)).toContain('get_my_team_task_dependencies');
    expect(supabaseMock.queries.filter((q) => q.table === 'team_task_dependencies')).toHaveLength(0);
    expect(result).toEqual([{ taskId: 'tk1', dependsOnId: 'tk2' }]);
  });

  it('getTaskDependencies: org_id est un argument de RPC, plus un filtre eq', async () => {
    supabaseMock.queueRpc('get_my_team_task_dependencies', { data: [] });
    await repo.getTaskDependencies('org1');

    expect(supabaseMock.rpcCalls.find((c) => c.fn === 'get_my_team_task_dependencies')?.args)
      .toEqual({ p_org: 'org1' });
    const eqCalls = supabaseMock
      .callsFor('get_my_team_task_dependencies')
      .filter((c) => c.method === 'eq');
    expect(eqCalls).toEqual([]);
  });
});

// ═══════════════════════════════════════════════════════════════════
// Dépendances de tâches d'ÉQUIPE — écritures (mig. 108 + 117).
//
// La LECTURE était couverte (elle passe par `get_my_team_task_dependencies`,
// mig. 117) ; les deux écritures ne l'étaient pas. Elles font partie du code
// qui a fait tomber la marge `functions` du glob.
// ═══════════════════════════════════════════════════════════════════
describe('SupabaseTeamProjectsRepository — écriture des dépendances', () => {
  // ⚠️ `org_id` est envoyé parce que la colonne est NOT NULL, JAMAIS comme une
  // source de vérité : le trigger de cohérence (mig. 108) le réécrit depuis la
  // tâche elle-même. Ce test fixe la forme envoyée, pas l'autorisation.
  it('addTaskDependency: envoie les trois colonnes de l’arête et rien d’autre', async () => {
    supabaseMock.queueTable('team_task_dependencies', { data: null });
    await repo.addTaskDependency('tk1', 'tk2', 'org1');

    const inserted = supabaseMock.argsOf('team_task_dependencies', 'insert')?.[0] as object;
    expect(inserted).toEqual({ task_id: 'tk1', depends_on_id: 'tk2', org_id: 'org1' });
    expect(Object.keys(inserted)).not.toContain('user_id');
    expect(Object.keys(inserted)).not.toContain('created_by');
  });

  it('addTaskDependency: un cycle refusé par le trigger remonte, il n’est pas avalé', async () => {
    supabaseMock.queueTable('team_task_dependencies', {
      data: null,
      error: { message: 'dependency cycle detected', code: 'P0001' },
    });
    await expect(repo.addTaskDependency('tk1', 'tk2', 'org1')).rejects.toBeTruthy();
  });

  it('removeTaskDependency: cible l’arête par ses DEUX extrémités', async () => {
    supabaseMock.queueTable('team_task_dependencies', { data: null });
    await repo.removeTaskDependency('tk1', 'tk2');

    const eqs = supabaseMock
      .callsFor('team_task_dependencies')
      .filter((c) => c.method === 'eq')
      .map((c) => c.args);
    expect(eqs).toEqual([['task_id', 'tk1'], ['depends_on_id', 'tk2']]);
  });

  it('removeTaskDependency: remonte une erreur normalisée', async () => {
    supabaseMock.queueTable('team_task_dependencies', {
      data: null,
      error: { message: 'permission denied', code: '42501' },
    });
    await expect(repo.removeTaskDependency('tk1', 'tk2')).rejects.toBeTruthy();
  });
});

// ─── Portefeuille (mig. 153, M2) ─────────────────────────────────────
describe('SupabaseTeamProjectsRepository — portefeuille', () => {
  it('createProjectWithTasks: UNE RPC, champs whitelistés, jamais org/created_by dans le projet', async () => {
    supabaseMock.queueRpc('create_team_project_with_tasks', { data: 'new-id' });
    const id = await repo.createProjectWithTasks(
      'org1',
      { name: 'P', ownerId: 'u2', startDate: '2026-10-01', dueDate: '2026-10-31', orgId: 'attacker' } as never,
      [{ name: 'T', startDate: '2026-10-01', deadline: '2026-10-02', assigneeIds: ['u3'] }],
    );
    expect(id).toBe('new-id');
    const args = supabaseMock.rpcCalls.find((c) => c.fn === 'create_team_project_with_tasks')?.args as Record<string, unknown>;
    expect(args.p_org).toBe('org1');
    expect(Object.keys(args.p_project as object).sort()).toEqual([
      'category_id', 'color', 'description', 'due_date', 'is_template', 'name', 'owner_id',
      'start_date', 'status', 'team_id', 'template_payload',
    ]);
    expect(args.p_tasks).toEqual([{
      name: 'T', description: null, priority: 3, estimated_time: null,
      start_date: '2026-10-01', deadline: '2026-10-02', assignee_ids: ['u3'],
    }]);
    // Jalons retirés (2026-09-30) : le paramètre a un défaut côté serveur.
    expect(args).not.toHaveProperty('p_milestones');
    // Aucune écriture directe : tout passe par la transaction serveur.
    expect(supabaseMock.queries.filter((q) => q.table === 'team_tasks' || q.table === 'team_projects')).toHaveLength(0);
  });

  it('updateProject: transmet les champs riches, et rien d’autre', async () => {
    supabaseMock.queueTable('team_projects', { data: projectRow });
    await repo.updateProject('p1', { description: '', ownerId: 'u2', status: 'on_hold', startDate: '2026-10-01', dueDate: '' });
    const patch = supabaseMock.argsOf('team_projects', 'update')?.[0] as Record<string, unknown>;
    expect(patch).toEqual({ description: null, owner_id: 'u2', status: 'on_hold', start_date: '2026-10-01', due_date: null });
  });
});
