<!-- GENERE par scripts/contrat-donnees.mjs. NE PAS EDITER A LA MAIN. -->
# Inventaire des fonctions SQL du schema `public`

Genere depuis une base vierge sur laquelle toutes les migrations de `supabase/migration/` ont ete
rejouees. La CI echoue si ce fichier diverge de ce que les migrations produisent : chaque ajout
ou changement de droit d'une fonction est donc relu dans le diff.

Regenerer : npm run contrat:generer (Docker, supabase start, node scripts/apply-migrations.mjs) ou copier les fichiers de l'artefact `contrat-donnees` du job CI.

- Les droits sont les droits EFFECTIFS (`has_function_privilege`), le droit accorde a `PUBLIC` compris.
- Les appelants sont cherches par texte (`rpc('nom'`) dans `src/`, `supabase/functions/` et `api/`,
  tests exclus. `~` : le nom n'apparait que comme chaine (constante, table de noms). Un appel depuis SQL
  (fonction, policy, trigger) n'est pas liste : `-` ne prouve pas qu'une fonction est inutilisee.

## Synthese

| Mesure | Nombre |
|---|---|
| Fonctions | 320 |
| Executables par `anon` | 8 |
| Executables par `authenticated` | 154 |
| Executables par `service_role` | 313 |
| Droit accorde a `PUBLIC` | 3 |
| SECURITY DEFINER | 190 |
| SECURITY DEFINER sans `search_path` fige | 0 |
| SECURITY DEFINER executables par `anon` | 4 |

## Executables par `anon` (surface ouverte sans session)

| Fonction (arguments) | Mode | search_path | anon | authenticated | service_role | Appelants |
|---|---|---|---|---|---|---|
| `get_profile(p_username text, p_user uuid, p_today date)` | DEFINER | `""` | oui | oui | oui | `src/modules/profile/supabase.repository.ts`<br>~`api/profile-og.ts`<br>~`api/profile-page.ts`<br>~`src/lib/visibility.ts`<br>~`src/modules/habits/types.ts`<br>~`src/modules/profile/mappers.ts`<br>~`src/pages/PublicProfilePage.tsx`<br>~`src/pages/profile/FriendProfileView.tsx`<br>~`src/pages/profile/ProfileShowcase.tsx` |
| `get_public_weekly_share(p_token uuid)` | DEFINER | `""` | oui | oui | oui | `src/modules/weekly-share/supabase.repository.ts`<br>~`api/hebdo.ts`<br>~`src/pages/PublicWeeklyPage.tsx` |
| `is_reserved_username(p text)` | INVOKER | `""` | oui | oui | oui | ~`src/modules/profile/username.ts` |
| `name_for_username(p_display_name text, p_email text)` | INVOKER | `""` | oui | oui | oui | - |
| `preview_share_link(p_token uuid)` | DEFINER | `""` | oui | oui | oui | `src/modules/friends/share-link.hooks.ts`<br>~`src/pages/InvitePage.tsx` |
| `record_demo_visit(p_device_id uuid)` | DEFINER | `""` | oui | oui | oui | `src/lib/demo-metrics.ts` |
| `sanitize_display_name(raw text)` | INVOKER | `""` | oui | oui | oui | - |
| `username_from_name(p_name text)` | INVOKER | `""` | oui | oui | oui | ~`src/modules/profile/username.ts` |

## SECURITY DEFINER sans `search_path` fige

Aucune.

## Toutes les fonctions

| Fonction (arguments) | Mode | search_path | anon | authenticated | service_role | Appelants |
|---|---|---|---|---|---|---|
| `_category_visibility(p_category uuid)` | DEFINER | `""` | - | - | oui | - |
| `_profile_habits(p_user uuid, p_levels text[], p_today date)` | DEFINER | `""` | - | - | oui | - |
| `_profile_okrs(p_user uuid, p_levels text[])` | DEFINER | `""` | - | - | oui | - |
| `_profile_tasks(p_user uuid, p_levels text[])` | DEFINER | `""` | - | - | oui | - |
| `_weekly_stats(p_user uuid, p_now timestamp with time zone)` | DEFINER | `""` | - | - | oui | - |
| `_work_time_days(p_user uuid, p_today date)` | DEFINER | `""` | - | - | oui | ~`src/modules/profile/work-time.ts` |
| `accept_friend_request_v2(request_id uuid)` | DEFINER | `public, pg_temp` | - | oui | oui | `src/modules/friends/supabase.repository.ts` |
| `accept_shared_task(p_task_id uuid)` | DEFINER | `public, pg_temp` | - | oui | oui | `src/modules/friends/supabase.repository.ts` |
| `account_activity()` | DEFINER | `""` | - | - | oui | - |
| `account_has_live_billing(p_user uuid)` | DEFINER | `""` | - | - | oui | - |
| `account_inactivity_deletion_due(p_user uuid)` | DEFINER | `""` | - | - | oui | `supabase/functions/delete-account/index.ts` |
| `accounts_due_for_inactivity_deletion(p_limit integer)` | DEFINER | `""` | - | - | oui | `supabase/functions/inactive-accounts/index.ts` |
| `accounts_due_for_inactivity_notice(p_limit integer)` | DEFINER | `""` | - | - | oui | `supabase/functions/inactive-accounts/index.ts` |
| `add_task_to_list(p_task_id uuid, p_list_id uuid)` | INVOKER | `public, pg_temp` | - | oui | oui | `src/modules/lists/supabase.repository.ts` |
| `admin_allowlisted()` | DEFINER | `""` | - | oui | oui | `src/modules/admin/supabase.repository.ts` |
| `admin_set_profile_suspension(p_user uuid, p_suspend boolean)` | DEFINER | `""` | - | oui | oui | `src/modules/admin/supabase.repository.ts` |
| `admin_stats_excluded_uids()` | INVOKER | `""` | - | oui | oui | - |
| `advance_key_result(p_okr uuid, p_kr text, p_patch jsonb, p_step numeric)` | INVOKER | `""` | - | oui | oui | ~`src/modules/okrs/supabase.repository.ts` |
| `affiliate_attach(p_affiliate_id uuid, p_email text)` | DEFINER | `""` | - | oui | oui | `supabase/functions/affiliation-api/index.ts` |
| `affiliate_backfill()` | DEFINER | `""` | - | oui | oui | - |
| `affiliate_compute(p_gross bigint, p_vat_bp integer, p_deduction_bp integer, p_fee_bp integer, p_fee_fixed integer, p_rate_bp integer, OUT vat_cents bigint, OUT deduction_cents bigint, OUT fee_cents bigint, OUT base_cents bigint, OUT commission_cents bigint)` | INVOKER | `""` | - | - | oui | - |
| `affiliate_process(p_rec payment_records)` | DEFINER | `""` | - | - | oui | - |
| `apply_team_task_custom_status()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `assign_default_org_role()` (trigger) | INVOKER | `""` | - | - | oui | ~`src/modules/organizations/roles.local.repository.ts` |
| `assign_username_on_insert()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `audit_org_change()` (trigger) | DEFINER | `""` | - | - | oui | - |
| `audit_team_okr_trash()` (trigger) | DEFINER | `""` | - | - | oui | - |
| `audit_team_project_details()` (trigger) | DEFINER | `""` | - | - | oui | - |
| `audit_team_project_members()` (trigger) | DEFINER | `""` | - | - | oui | - |
| `audit_team_task_trash()` (trigger) | DEFINER | `""` | - | - | oui | - |
| `available_username(p_base text)` | DEFINER | `""` | - | oui | oui | ~`src/modules/profile/username.ts` |
| `billing_acceptances_append_only()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `build_org_activity_report(p_org uuid, p_team uuid, p_day date, p_tz text)` | DEFINER | `""` | - | - | oui | ~`src/modules/org-reports/build-day.ts` |
| `can_access_team_okr(p_okr uuid)` | DEFINER | `""` | - | oui | oui | - |
| `can_access_team_project(p_project uuid)` | DEFINER | `""` | - | oui | oui | ~`src/components/organization/audience.helpers.ts`<br>~`src/components/organization/visibility.helpers.ts`<br>~`src/modules/team-projects/messages.repository.ts`<br>~`src/modules/team-projects/supabase.access.ts`<br>~`src/modules/team-projects/supabase.repository.ts` |
| `can_access_team_task(p_task uuid)` | DEFINER | `""` | - | oui | oui | - |
| `can_add_team_task(p_project uuid)` | DEFINER | `""` | - | oui | oui | - |
| `can_assign_to(p_org uuid, p_target uuid)` | DEFINER | `""` | - | oui | oui | ~`src/modules/organizations/permissions.ts` |
| `can_edit_team_project(p_project uuid)` | INVOKER | `""` | - | oui | oui | ~`src/components/organization/config/ProjectWorkflowSection.tsx` |
| `can_manage_team(p_team uuid)` | DEFINER | `""` | - | oui | oui | ~`src/components/organization/TeamMembersPanel.tsx`<br>~`src/components/organization/member-bulk.helpers.ts`<br>~`src/components/organization/team-page.helpers.ts`<br>~`src/modules/org-teams/hooks.ts`<br>~`src/modules/org-teams/repository.ts` |
| `can_manage_team_okr_audience(p_okr uuid)` | DEFINER | `""` | - | oui | oui | - |
| `can_restore_team_okr(p_org uuid, p_deleted_by uuid)` | DEFINER | `""` | - | - | oui | - |
| `can_restore_team_task(p_org uuid, p_project uuid, p_deleted_by uuid)` | DEFINER | `""` | - | - | oui | - |
| `change_team_task_assignees(p_task uuid, p_add uuid[], p_remove uuid[])` | INVOKER | `""` | - | oui | oui | `src/modules/team-projects/supabase.repository.ts`<br>~`src/modules/team-projects/assignees.ts` |
| `claim_acquisition_source(p_source text, p_campaign text)` | DEFINER | `""` | - | oui | oui | `src/modules/auth/acquisition-claim.ts` |
| `claim_affiliate(p_slug text)` | DEFINER | `""` | - | oui | oui | `src/modules/auth/affiliate-claim.ts`<br>~`src/lib/affiliation.ts` |
| `claim_org_invite(p_token uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/organizations/supabase.repository.ts` |
| `claim_share_link(p_token uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/friends/share-link.hooks.ts`<br>~`src/components/ShareInviteClaimer.tsx` |
| `consume_email_lookup_quota(p_cost integer)` | DEFINER | `""` | - | - | oui | - |
| `consume_rate_limit(p_key text, p_limit integer, p_window interval)` | DEFINER | `""` | - | - | oui | `supabase/functions/_shared/rate-limit.ts` |
| `count_friend_request_lookup()` | DEFINER | `""` | - | oui | oui | - |
| `create_okr(p_okr jsonb, p_key_results jsonb, p_id uuid, p_completions jsonb)` | INVOKER | `""` | - | oui | oui | ~`src/modules/okrs/restore-journal.hooks.ts`<br>~`src/modules/okrs/supabase.repository.ts` |
| `create_org_email_invitations(p_org uuid, p_emails text[], p_manager uuid, p_team_ids uuid[], p_access_days integer)` | DEFINER | `""` | - | oui | oui | `src/modules/organizations/governance.supabase.repository.ts`<br>~`src/components/organization/InviteByEmailDialog.tsx`<br>~`src/components/organization/OrgInviteSection.tsx`<br>~`src/components/organization/OrgMembersSection.tsx`<br>~`src/components/organization/OrgSettingsSection.tsx`<br>~`supabase/functions/send-org-invite/index.ts` |
| `create_organization(p_name text)` | DEFINER | `""` | - | oui | oui | `src/modules/organizations/supabase.repository.ts` |
| `create_profile_for_new_user(p_id uuid, p_email text, p_meta jsonb)` | DEFINER | `""` | - | - | oui | - |
| `create_team_okr(p_org uuid, p_okr jsonb, p_team_ids uuid[], p_member_ids uuid[], p_key_results jsonb)` | INVOKER | `""` | - | oui | oui | ~`src/modules/team-okrs/supabase.repository.ts` |
| `create_team_project_with_tasks(p_org uuid, p_project jsonb, p_tasks jsonb, p_milestones jsonb)` | INVOKER | `""` | - | oui | oui | `src/modules/team-projects/supabase.portfolio.ts`<br>~`src/modules/team-projects/local.repository.ts`<br>~`src/modules/team-projects/types.ts` |
| `cron_invoke(p_job text)` | INVOKER | `""` | - | - | - | - |
| `cron_lease_acquire(p_job text, p_ttl_seconds integer)` | DEFINER | `""` | - | - | oui | `supabase/functions/_shared/cron-lease.ts` |
| `cron_lease_release(p_job text, p_token uuid)` | DEFINER | `""` | - | - | oui | `supabase/functions/_shared/cron-lease.ts` |
| `cron_probe()` | INVOKER | `""` | - | - | - | - |
| `cron_probe_defaut(p_job text, p_http_code integer, p_content text)` | INVOKER | `""` | - | - | - | - |
| `cron_run_status(p_http_code integer, p_timed_out boolean)` | INVOKER | `""` | - | - | - | - |
| `cron_runs_close()` | INVOKER | `""` | - | - | - | - |
| `cron_runs_verdict(p_now timestamp with time zone)` | INVOKER | `""` | - | - | - | - |
| `cron_sonde_alerte(p_now timestamp with time zone)` | INVOKER | `""` | - | - | - | - |
| `decide_team_task_review(p_task uuid, p_accept boolean)` | DEFINER | `""` | - | oui | oui | `src/modules/team-projects/supabase.review.ts`<br>~`src/components/organization/apercu-decisions.ts`<br>~`src/modules/team-projects/local.review.ts` |
| `delete_organization(p_org uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/organizations/supabase.repository.ts`<br>~`src/components/organization/DeleteOrganizationDialog.tsx`<br>~`src/components/organization/OrgSettingsSection.tsx`<br>~`src/pages/organization/useDeleteOrgFlow.ts` |
| `delete_team_with_transfer(p_team uuid, p_target uuid, p_archive_projects boolean)` | INVOKER | `""` | - | oui | oui | `src/modules/org-teams/supabase.repository.ts`<br>~`src/modules/org-teams/local.repository.ts`<br>~`src/modules/org-teams/repository.ts` |
| `drop_muted_org_notification()` (trigger) | INVOKER | `""` | - | - | oui | ~`src/components/organization/OrgNotificationSettingsDialog.tsx` |
| `echeance_jour(p_instant timestamp with time zone)` | INVOKER | `""` | - | oui | oui | ~`src/modules/tasks/mappers.ts`<br>~`src/modules/tasks/supabase.repository.ts` |
| `enforce_category_tree()` (trigger) | INVOKER | `""` | - | - | oui | ~`src/modules/categories/local.repository.ts`<br>~`src/modules/categories/tree.ts`<br>~`src/modules/team-categories/tree.ts` |
| `enforce_org_invite_domain()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `enforce_org_member_role_write()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `enforce_org_permission_ceiling()` (trigger) | INVOKER | `""` | - | - | oui | ~`src/components/organization/MemberDirectory.tsx`<br>~`src/components/organization/MemberPermissionsSheet.tsx`<br>~`src/modules/organizations/permissions.ts`<br>~`src/modules/organizations/repository.ts` |
| `enforce_org_role_write()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `enforce_org_seats()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `enforce_org_settings_default_role()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `enforce_profile_integrity()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `enforce_team_attachment_limit()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `enforce_team_category_tree()` (trigger) | INVOKER | `""` | - | - | oui | ~`src/components/organization/TeamCategoryTreeManager.tsx`<br>~`src/components/organization/TeamCategoryTreeSelect.tsx`<br>~`src/modules/team-categories/local.repository.ts`<br>~`src/modules/team-categories/tree.ts` |
| `enforce_team_project_archive_scope()` (trigger) | INVOKER | `""` | - | - | oui | ~`src/modules/team-projects/repository.ts` |
| `enforce_team_project_edit_scope()` (trigger) | INVOKER | `""` | - | - | oui | ~`src/components/organization/ProjectEditDialog.tsx` |
| `enforce_team_task_assign_scope()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `enforce_team_task_project_role()` (trigger) | INVOKER | `""` | - | - | oui | ~`src/components/organization/apercu-decisions.ts` |
| `enforce_username_rules()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `enqueue_team_task_webhook(p_task uuid, p_event text)` | DEFINER | `""` | - | oui | oui | - |
| `event_from_my_org(p_user uuid, p_creator uuid)` | DEFINER | `""` | - | oui | oui | - |
| `event_occurrences(p_start timestamp with time zone, p_end timestamp with time zone, p_recurrence text, p_days integer[], p_exceptions text[], p_from timestamp with time zone, p_to timestamp with time zone, p_tz text)` | INVOKER | `""` | - | - | oui | ~`src/lib/timezone.ts` |
| `events_enforce_created_by()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `events_refuse_member_busy()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `expire_org_member_roles()` | DEFINER | `""` | - | - | oui | - |
| `forbid_consent_mutation()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `forbid_payment_mutation()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `freeze_team_membership_identity()` (trigger) | INVOKER | `""` | - | - | oui | ~`src/modules/org-teams/supabase.repository.ts` |
| `friend_request_client_columns()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `generate_due_activity_reports()` | DEFINER | `""` | - | - | oui | - |
| `generate_join_code()` | INVOKER | `""` | - | - | oui | - |
| `get_admin_onboarding_funnel(p_days integer)` | DEFINER | `""` | - | oui | oui | `src/modules/admin/supabase.repository.ts` |
| `get_admin_profile_reports()` | DEFINER | `""` | - | oui | oui | `src/modules/admin/supabase.repository.ts`<br>~`src/modules/admin/types.ts` |
| `get_admin_revenue(p_days integer)` | DEFINER | `""` | - | oui | oui | - |
| `get_admin_stats()` | DEFINER | `""` | - | oui | oui | `src/modules/admin/supabase.repository.ts` |
| `get_admin_traffic(p_days integer)` | DEFINER | `""` | - | oui | oui | - |
| `get_admin_usage_by_feature()` | DEFINER | `""` | - | oui | oui | `src/modules/admin/supabase.repository.ts`<br>~`src/pages/admin/FeatureUsageCard.tsx` |
| `get_incoming_request_senders()` | DEFINER | `""` | - | oui | oui | `src/modules/friends/supabase.repository.ts`<br>~`src/modules/friends/types.ts` |
| `get_member_busy(p_user uuid, p_from timestamp with time zone, p_to timestamp with time zone)` | DEFINER | `""` | - | oui | oui | `src/modules/events/supabase.repository.ts`<br>~`src/modules/events/window.ts` |
| `get_my_habits(p_days integer, p_today date)` | INVOKER | `""` | - | oui | oui | `src/modules/habits/supabase.repository.ts`<br>~`src/modules/habits/deleted-snapshot.ts`<br>~`src/modules/habits/mappers.ts`<br>~`src/modules/habits/types.ts`<br>~`src/modules/profile/constants.ts`<br>~`src/pages/settings/DataTab.tsx` |
| `get_my_org_inbox()` | INVOKER | `public` | - | oui | oui | `src/modules/organizations/supabase.repository.ts` |
| `get_my_org_invitations()` | DEFINER | `""` | - | oui | oui | `src/modules/organizations/supabase.repository.ts` |
| `get_my_org_removal_notices()` | DEFINER | `""` | - | oui | oui | `src/modules/organizations/supabase.repository.ts`<br>~`src/modules/organizations/useOrgInboxRealtime.ts` |
| `get_my_tasks()` | DEFINER | `""` | - | oui | oui | `src/modules/tasks/supabase.repository.ts` |
| `get_my_team_kr_projects(p_org uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/team-okrs/execution.supabase.repository.ts` |
| `get_my_team_project_dependencies(p_org uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/team-projects/supabase.portfolio.ts` |
| `get_my_team_project_members(p_org uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/team-projects/supabase.access.ts` |
| `get_my_team_project_progress(p_org uuid)` | DEFINER | `""` | - | oui | oui | - |
| `get_my_team_projects(p_org uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/team-projects/supabase.repository.ts` |
| `get_my_team_task_dependencies(p_org uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/team-projects/supabase.repository.ts` |
| `get_my_team_tasks(p_org uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/team-projects/supabase.repository.ts`<br>~`src/modules/organizations/inbox.ts` |
| `get_org_billing_history(p_org uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/billing/org-billing-account.repository.ts`<br>~`src/components/organization/OrgBillingHistory.tsx`<br>~`src/modules/billing/org-billing.types.ts` |
| `get_org_email_invitations(p_org uuid)` | INVOKER | `""` | - | oui | oui | `src/modules/organizations/governance.supabase.repository.ts` |
| `get_org_member_last_activity(p_org uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/organizations/member-activity.repository.ts`<br>~`src/modules/organizations/member-activity.ts` |
| `get_pending_shared_tasks()` | DEFINER | `""` | - | oui | oui | `src/modules/tasks/supabase.repository.ts` |
| `get_profile(p_username text, p_user uuid, p_today date)` | DEFINER | `""` | oui | oui | oui | `src/modules/profile/supabase.repository.ts`<br>~`api/profile-og.ts`<br>~`api/profile-page.ts`<br>~`src/lib/visibility.ts`<br>~`src/modules/habits/types.ts`<br>~`src/modules/profile/mappers.ts`<br>~`src/pages/PublicProfilePage.tsx`<br>~`src/pages/profile/FriendProfileView.tsx`<br>~`src/pages/profile/ProfileShowcase.tsx` |
| `get_public_weekly_share(p_token uuid)` | DEFINER | `""` | oui | oui | oui | `src/modules/weekly-share/supabase.repository.ts`<br>~`api/hebdo.ts`<br>~`src/pages/PublicWeeklyPage.tsx` |
| `get_subtree(p_org uuid, p_root uuid)` | DEFINER | `""` | - | - | oui | ~`src/components/organization/pyramid.helpers.ts`<br>~`src/modules/team-projects/supabase.repository.ts` |
| `get_support_stats()` | DEFINER | `""` | - | oui | oui | `src/modules/admin/supabase.repository.ts`<br>~`src/modules/admin/types.ts` |
| `get_team_deletion_impact(p_team uuid)` | INVOKER | `""` | - | oui | oui | `src/modules/org-teams/supabase.repository.ts` |
| `get_team_member_workload(p_org uuid, p_today date)` | INVOKER | `""` | - | oui | oui | `src/modules/team-projects/supabase.access.ts`<br>~`src/modules/team-projects/local.access.ts` |
| `get_team_okr_trash(p_org uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/team-okrs/supabase.repository.ts`<br>~`src/components/organization/TeamTrashDialog.tsx` |
| `get_team_project_task_stats(p_org uuid, p_today date)` | INVOKER | `""` | - | oui | oui | `src/modules/team-projects/supabase.access.ts`<br>~`src/components/organization/okr-execution.helpers.ts`<br>~`src/modules/team-projects/local.access.ts` |
| `get_team_trash(p_org uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/team-projects/supabase.repository.ts`<br>~`src/components/organization/TeamTrashDialog.tsx`<br>~`src/modules/team-projects/types.ts` |
| `get_work_time_stats(p_ranges jsonb, p_tz text)` | INVOKER | `public` | - | oui | oui | `src/modules/stats/supabase.repository.ts`<br>~`src/modules/stats/repository.ts` |
| `habit_day_from_key(p_key text)` | INVOKER | `""` | - | oui | oui | ~`src/modules/habits/completion-days.ts` |
| `habit_day_scheduled(p_days smallint[], p_history jsonb, p_d date)` | INVOKER | `""` | - | oui | oui | - |
| `habit_schedule_history_valid(p_history jsonb)` | INVOKER | `""` | - | oui | oui | - |
| `handle_new_user_profile()` (trigger) | INVOKER | `""` | - | - | oui | ~`src/lib/attribution.ts` |
| `has_subordinates(p_org uuid, p_user uuid)` | DEFINER | `""` | - | - | oui | - |
| `i_have_subordinates(p_org uuid)` | DEFINER | `""` | - | oui | oui | - |
| `init_team_task_status()` (trigger) | INVOKER | `""` | - | - | oui | ~`src/modules/team-projects/local.repository.ts` |
| `insert_kr_checkin_row(p_kr uuid, p_org uuid, p_value numeric, p_status text, p_note text)` | DEFINER | `""` | - | oui | oui | - |
| `invite_friend_to_org(p_org uuid, p_invitee uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/organizations/supabase.repository.ts`<br>~`src/components/organization/InviteFriendsToOrg.tsx` |
| `is_above(p_org uuid, p_user uuid)` | DEFINER | `""` | - | oui | oui | ~`src/components/organization/audience.helpers.ts`<br>~`src/components/organization/visibility.helpers.ts` |
| `is_admin()` | DEFINER | `""` | - | oui | oui | `src/modules/admin/supabase.repository.ts`<br>`supabase/functions/affiliation-api/index.ts`<br>`supabase/functions/stripe-org-refund/index.ts` |
| `is_allowed_avatar_url(p_url text)` | INVOKER | `""` | - | oui | oui | - |
| `is_org_admin(p_org uuid)` | DEFINER | `""` | - | oui | oui | - |
| `is_org_manager(p_org uuid)` | DEFINER | `""` | - | oui | oui | - |
| `is_org_member(p_org uuid)` | DEFINER | `""` | - | oui | oui | ~`src/components/organization/MemberAccessDialog.tsx`<br>~`src/modules/organizations/types.ts`<br>~`supabase/functions/_shared/org-membership.ts`<br>~`supabase/functions/send-org-invite/index.ts` |
| `is_reserved_username(p text)` | INVOKER | `""` | oui | oui | oui | ~`src/modules/profile/username.ts` |
| `leave_organization(p_org uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/organizations/supabase.repository.ts` |
| `log_team_task_activity()` (trigger) | DEFINER | `""` | - | - | oui | ~`src/modules/team-projects/local.repository.ts`<br>~`src/modules/team-projects/local.seed.ts`<br>~`src/modules/team-projects/types.ts` |
| `log_team_task_creation()` (trigger) | DEFINER | `""` | - | - | oui | ~`src/modules/team-projects/types.ts` |
| `manages_user(p_user uuid)` | DEFINER | `""` | - | oui | oui | - |
| `mark_display_name_auto()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `mark_team_project_read(p_project uuid, p_upto timestamp with time zone)` | INVOKER | `""` | - | oui | oui | `src/modules/team-projects/messages.supabase.repository.ts` |
| `member_departure_impact(p_org uuid, p_user uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/organizations/governance.supabase.repository.ts`<br>~`src/components/organization/OffboardMemberDialog.tsx` |
| `member_slot_taken(p_user uuid, p_start timestamp with time zone, p_end timestamp with time zone, p_recurrence text, p_days integer[], p_exceptions text[])` | DEFINER | `""` | - | oui | oui | - |
| `member_timezone(p_user uuid)` | DEFINER | `""` | - | - | oui | - |
| `my_assign_targets(p_org uuid)` | DEFINER | `""` | - | oui | oui | ~`src/modules/organizations/permissions.ts` |
| `my_managed_user_ids()` | DEFINER | `""` | - | oui | oui | - |
| `my_org_badge_tasks()` | DEFINER | `""` | - | oui | oui | - |
| `my_org_perm(p_org uuid, p_key text)` | DEFINER | `""` | - | oui | oui | ~`src/modules/organizations/permissions.ts`<br>~`src/modules/organizations/roles.hooks.ts`<br>~`src/modules/organizations/roles.types.ts` |
| `my_project_edit_perm(p_org uuid)` | DEFINER | `""` | - | oui | oui | - |
| `my_project_role(p_project uuid)` | DEFINER | `""` | - | oui | oui | - |
| `my_report_perm(p_org uuid, p_key text)` | DEFINER | `""` | - | oui | oui | ~`supabase/functions/_shared/org-report-mail.ts` |
| `my_role_assign_targets(p_org uuid)` | DEFINER | `""` | - | - | oui | - |
| `my_role_perm(p_org uuid, p_key text)` | DEFINER | `""` | - | - | oui | - |
| `my_team_project_ids(p_org uuid)` | DEFINER | `""` | - | - | oui | ~`src/components/organization/team-audience.helpers.ts`<br>~`src/modules/org-absences/replacement.ts`<br>~`supabase/functions/_shared/org-mail-access.ts` |
| `name_for_username(p_display_name text, p_email text)` | INVOKER | `""` | oui | oui | oui | - |
| `notify_comment_mention()` (trigger) | DEFINER | `""` | - | - | oui | - |
| `notify_event_scheduled()` (trigger) | DEFINER | `""` | - | - | oui | ~`src/components/organization/AssignEventDialog.tsx` |
| `notify_kr_due()` | DEFINER | `""` | - | - | oui | - |
| `notify_member_position_change()` (trigger) | DEFINER | `""` | - | - | oui | - |
| `notify_project_assigned(p_project uuid)` | DEFINER | `""` | - | oui | oui | - |
| `notify_project_at_risk()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `notify_project_health(p_project uuid)` | DEFINER | `""` | - | oui | oui | - |
| `notify_task_assignment()` (trigger) | DEFINER | `""` | - | - | oui | - |
| `notify_task_automation_rules(p_task uuid, p_trigger text, p_status text)` | DEFINER | `""` | - | oui | oui | - |
| `notify_task_comment()` (trigger) | DEFINER | `""` | - | - | oui | ~`src/modules/organizations/notifications.ts` |
| `notify_team_project_archived()` (trigger) | DEFINER | `""` | - | - | oui | - |
| `notify_team_task_automations()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `notify_team_task_status()` (trigger) | DEFINER | `""` | - | - | oui | - |
| `offboard_org_member(p_org uuid, p_user uuid, p_tasks_to uuid, p_reports_to uuid, p_leads_to uuid, p_projects_to uuid, p_krs_to uuid, p_mode text)` | DEFINER | `""` | - | oui | oui | `src/modules/organizations/governance.supabase.repository.ts`<br>~`src/components/organization/MemberDirectory.tsx`<br>~`src/components/organization/MemberLifecycleActions.tsx`<br>~`src/components/organization/OffboardMemberDialog.tsx`<br>~`src/modules/organizations/governance.local.repository.ts`<br>~`src/modules/organizations/hooks.ts` |
| `okr_journal(p_okr uuid, p_kr uuid, p_before numeric, p_after numeric)` | INVOKER | `""` | - | oui | oui | ~`src/modules/kr-completions/constants.ts`<br>~`src/modules/okrs/local.repository.ts`<br>~`src/pages/statistics/okr-progress.ts` |
| `okr_kr_id(p_okr uuid, p_raw text)` | INVOKER | `""` | - | oui | oui | - |
| `okr_kr_rows(p_okr uuid, p_krs jsonb)` | INVOKER | `""` | - | oui | oui | - |
| `okr_kr_snapshot(p_okr uuid, p_order uuid[])` | INVOKER | `""` | - | oui | oui | - |
| `okr_lock(p_okr uuid)` | INVOKER | `""` | - | oui | oui | - |
| `okr_num(p_raw text, p_default numeric)` | INVOKER | `""` | - | oui | oui | - |
| `okr_progress(p_okr uuid, OUT progress integer, OUT completed boolean)` | INVOKER | `""` | - | oui | oui | - |
| `on_project_owner_change()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `org_admin_count(p_org uuid)` | DEFINER | `""` | - | - | oui | - |
| `org_domain_address_proven(p_org uuid, p_user uuid)` | DEFINER | `""` | - | - | oui | - |
| `org_has_other_active_admin(p_org uuid, p_user uuid)` | DEFINER | `""` | - | - | oui | - |
| `org_member_can_invite(p_org uuid, p_user uuid)` | DEFINER | `""` | - | - | oui | - |
| `org_member_default_perm(p_org uuid, p_key text)` | DEFINER | `""` | - | - | oui | ~`src/modules/organizations/permissions.ts` |
| `org_notifications_to_email(p_mode text)` | DEFINER | `""` | - | - | oui | `supabase/functions/org-digest/index.ts`<br>~`supabase/functions/_shared/org-digest-build.ts` |
| `org_saved_view_before_write()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `org_seats_allowed(p_org uuid)` | DEFINER | `""` | - | oui | oui | ~`src/components/organization/OrgBillingSeats.tsx`<br>~`src/pages/OrganizationPage.tsx`<br>~`supabase/functions/_shared/seat-alert-text.ts`<br>~`supabase/functions/seat-alert/index.ts`<br>~`supabase/functions/stripe-webhook/index.ts` |
| `org_settings_before_write()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `org_team_before_update()` (trigger) | INVOKER | `""` | - | - | oui | ~`src/modules/org-teams/supabase.repository.ts` |
| `org_verified_domain_before_insert()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `org_webhook_before_write()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `org_webhook_deliveries_due(p_limit integer)` | DEFINER | `""` | - | - | oui | `supabase/functions/org-webhook-dispatch/index.ts` |
| `orgs_due_for_renewal_notice(p_min_days integer, p_max_days integer)` | DEFINER | `""` | - | - | oui | `supabase/functions/renewal-notice/index.ts` |
| `orgs_for_seat_alert()` | DEFINER | `""` | - | - | oui | `supabase/functions/seat-alert/index.ts` |
| `orgs_missing_renewal_notice()` | DEFINER | `""` | - | - | oui | `supabase/functions/renewal-notice/index.ts` |
| `owns_task(p_task_id uuid)` | DEFINER | `""` | - | oui | oui | ~`src/modules/friends/share-link.repository.ts` |
| `payment_records_affiliate()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `post_kr_checkin(p_kr uuid, p_value numeric, p_status text, p_note text)` | INVOKER | `""` | - | oui | oui | `src/modules/team-okrs/execution.supabase.repository.ts`<br>~`src/modules/team-okrs/execution.local.repository.ts`<br>~`src/modules/team-okrs/local.repository.ts`<br>~`src/modules/team-okrs/types.ts` |
| `prevent_org_id_change()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `prevent_org_immutables()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `prevent_task_dependency_cycle()` (trigger) | INVOKER | `""` | - | - | oui | ~`src/modules/tasks/local.repository.ts` |
| `prevent_team_task_dependency_cycle()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `prevent_user_id_change()` (trigger) | INVOKER | `public, pg_temp` | - | - | oui | - |
| `preview_share_link(p_token uuid)` | DEFINER | `""` | oui | oui | oui | `src/modules/friends/share-link.hooks.ts`<br>~`src/pages/InvitePage.tsx` |
| `profiles_affiliation_frozen()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `prune_declined_org_invitations()` | DEFINER | `""` | - | - | oui | - |
| `prune_handled_profile_reports()` | DEFINER | `""` | - | - | oui | - |
| `prune_processed_stripe_events()` | DEFINER | `""` | - | - | oui | `supabase/functions/stripe-webhook/index.ts` |
| `purge_archived_team_project(p_project uuid)` | INVOKER | `""` | - | oui | oui | `src/modules/team-projects/audience.repository.ts`<br>~`src/components/organization/ProjectBulkBar.tsx`<br>~`src/modules/team-projects/local.repository.ts`<br>~`src/modules/team-projects/repository.ts` |
| `purge_expired_email_invitations()` | DEFINER | `""` | - | - | oui | - |
| `purge_org_absences()` | DEFINER | `""` | - | - | oui | - |
| `purge_org_audit_log()` | DEFINER | `""` | - | - | oui | ~`src/components/organization/OrgAuditLogSection.tsx` |
| `purge_project_memberships_on_leave()` (trigger) | DEFINER | `""` | - | - | oui | - |
| `purge_stale_rate_limits()` | DEFINER | `""` | - | - | oui | `supabase/functions/_shared/rate-limit.ts` |
| `purge_team_okr(p_okr uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/team-okrs/supabase.repository.ts`<br>~`src/components/organization/TeamTrashDialog.tsx` |
| `purge_team_okr_trash()` | DEFINER | `""` | - | - | oui | ~`src/modules/team-okrs/constants.ts` |
| `purge_team_task(p_task uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/team-projects/supabase.repository.ts`<br>~`src/components/organization/TeamTrashDialog.tsx` |
| `purge_team_task_trash()` | DEFINER | `""` | - | - | oui | ~`src/modules/team-projects/constants.ts` |
| `purge_traffic()` | INVOKER | `""` | - | - | oui | - |
| `purge_unclaimed_friend_requests()` | DEFINER | `""` | - | - | oui | - |
| `purge_user_from_team_assignments(p_user uuid)` | DEFINER | `""` | - | - | oui | `supabase/functions/delete-account/index.ts` |
| `record_demo_conversion(p_device_id uuid)` | DEFINER | `""` | - | oui | oui | `src/lib/demo-metrics.ts` |
| `record_demo_visit(p_device_id uuid)` | DEFINER | `""` | oui | oui | oui | `src/lib/demo-metrics.ts` |
| `record_support_report(p_category text)` | DEFINER | `""` | - | - | oui | `supabase/functions/report-bug/index.ts` |
| `regenerate_join_code(p_org uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/organizations/supabase.repository.ts` |
| `release_member_work(p_org uuid, p_user uuid)` | DEFINER | `""` | - | - | oui | ~`src/modules/organizations/local.repository.ts` |
| `remove_friendship(p_friend_row_id uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/friends/supabase.repository.ts` |
| `remove_member(p_org uuid, p_user uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/organizations/supabase.repository.ts` |
| `remove_task_from_list(p_task_id uuid, p_list_id uuid)` | INVOKER | `public, pg_temp` | - | oui | oui | `src/modules/lists/supabase.repository.ts` |
| `report_profile(p_username text, p_reason text)` | DEFINER | `""` | - | oui | oui | `src/modules/profile/supabase.repository.ts` |
| `request_join_organization(p_code text)` | DEFINER | `""` | - | oui | oui | `src/modules/organizations/supabase.repository.ts` |
| `reset_stripe_identifiers(p_apply boolean)` | INVOKER | `""` | - | - | oui | ~`supabase/functions/_shared/stripe-errors.ts` |
| `reset_task_recurrence_day()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `resolve_profile_by_email(p_email text)` | DEFINER | `""` | - | oui | oui | `src/modules/friends/supabase.repository.ts` |
| `resolve_profiles_by_emails(p_emails text[])` | DEFINER | `""` | - | oui | oui | `src/modules/friends/supabase.repository.ts` |
| `respond_join_request(p_request_id uuid, p_accept boolean)` | DEFINER | `""` | - | oui | oui | `src/modules/organizations/supabase.repository.ts` |
| `respond_org_invitation(p_invitation uuid, p_accept boolean)` | DEFINER | `""` | - | oui | oui | `src/modules/organizations/supabase.repository.ts` |
| `restore_team_okr(p_okr uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/team-okrs/supabase.repository.ts` |
| `restore_team_task(p_task uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/team-projects/supabase.repository.ts` |
| `revoke_weekly_share()` | DEFINER | `""` | - | oui | oui | `src/modules/weekly-share/supabase.repository.ts` |
| `run_overdue_reminders()` | DEFINER | `""` | - | - | oui | - |
| `run_team_task_automations()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `sanitize_display_name(raw text)` | INVOKER | `""` | oui | oui | oui | - |
| `save_org_absence(p_org uuid, p_user uuid, p_start date, p_end date, p_absence uuid, p_changes jsonb, p_request_cover boolean, p_expected_start date, p_expected_end date, p_expected_request timestamp with time zone)` | INVOKER | `""` | - | oui | oui | `src/modules/org-absences/supabase.repository.ts`<br>~`src/modules/org-absences/constants.ts`<br>~`src/modules/org-absences/local.repository.ts`<br>~`src/modules/org-absences/replacement.ts` |
| `seal_payment_period(p_month date)` | DEFINER | `""` | - | - | oui | - |
| `seal_payment_record()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `search_org(p_org uuid, p_query text, p_limit integer)` | INVOKER | `""` | - | oui | oui | `src/modules/organizations/governance.supabase.repository.ts`<br>~`src/components/CommandPalette.tsx`<br>~`src/components/organization/org-search.helpers.ts`<br>~`src/modules/organizations/governance.types.ts` |
| `seed_default_categories()` (trigger) | DEFINER | `public, pg_temp` | - | - | oui | - |
| `send_friend_request_by_username(p_username text)` | DEFINER | `""` | - | oui | oui | `src/modules/profile/supabase.repository.ts` |
| `set_friend_request_receiver_id()` (trigger) | DEFINER | `public, pg_temp` | - | - | oui | - |
| `set_friend_request_sender_email()` (trigger) | DEFINER | `public, pg_temp` | - | - | oui | - |
| `set_initial_visibility()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `set_key_result_completed_at()` (trigger) | INVOKER | `public, pg_temp` | - | - | oui | - |
| `set_member_access(p_org uuid, p_user uuid, p_suspended boolean, p_expires_at timestamp with time zone)` | DEFINER | `""` | - | oui | oui | `src/modules/organizations/governance.supabase.repository.ts`<br>~`src/components/organization/MemberDirectory.tsx`<br>~`src/components/organization/MemberLifecycleActions.tsx`<br>~`src/modules/organizations/governance.local.repository.ts` |
| `set_member_manager(p_org uuid, p_user uuid, p_manager uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/organizations/supabase.repository.ts`<br>~`src/components/organization/member-bulk.helpers.ts`<br>~`src/components/organization/pyramid.helpers.ts` |
| `set_member_role(p_org uuid, p_user uuid, p_role text)` | DEFINER | `""` | - | oui | oui | `src/modules/organizations/supabase.repository.ts` |
| `set_org_member_role(p_org uuid, p_role uuid, p_user uuid, p_ends_at timestamp with time zone)` | INVOKER | `""` | - | oui | oui | `src/modules/organizations/roles.supabase.repository.ts` |
| `set_tasks_updated_at()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `set_team_okr_audience(p_okr uuid, p_audience text, p_team_ids uuid[], p_member_ids uuid[])` | DEFINER | `""` | - | oui | oui | - |
| `set_team_okr_links(p_okr uuid, p_team_ids uuid[], p_member_ids uuid[])` | DEFINER | `""` | - | oui | oui | - |
| `shared_task_client_columns()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `shares_org_with(p_target uuid)` | DEFINER | `""` | - | oui | oui | - |
| `suggest_my_username()` | DEFINER | `""` | - | oui | oui | `src/modules/profile/supabase.repository.ts`<br>~`src/pages/profile/UsernameDialog.tsx` |
| `sync_google_photo(p_id uuid, p_old jsonb, p_new jsonb)` | DEFINER | `""` | - | - | oui | - |
| `sync_profile_email()` (trigger) | DEFINER | `""` | - | - | oui | - |
| `sync_task_status()` (trigger) | INVOKER | `""` | - | - | oui | ~`src/modules/tasks/status-sync.ts`<br>~`src/modules/tasks/types.ts` |
| `sync_team_task_status()` (trigger) | INVOKER | `""` | - | - | oui | ~`src/modules/team-projects/local.repository.ts` |
| `task_archive_owner_only()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `task_dependency_would_cycle(p_task_id uuid, p_depends_on_id uuid)` | DEFINER | `""` | - | oui | oui | - |
| `task_visibility_owner_only()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `team_automation_before_write()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `team_okr_health_stamp()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `team_okr_trash_guard()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `team_project_dependency_before_insert()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `team_project_dependency_would_cycle(p_project uuid, p_depends_on uuid)` | DEFINER | `""` | - | oui | oui | - |
| `team_project_health_stamp()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `team_project_member_before_write()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `team_project_status_before_write()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `team_project_unread_count(p_project uuid)` | INVOKER | `""` | - | oui | oui | `src/modules/team-projects/messages.supabase.repository.ts` |
| `team_task_before_update()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `team_task_dependency_would_cycle(p_task uuid, p_depends_on uuid)` | DEFINER | `""` | - | oui | oui | - |
| `team_task_validation_gate()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `team_task_webhook_events()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `toggle_habit_completion_v2(p_habit_id uuid, p_date text, p_days integer, p_today date)` | INVOKER | `""` | - | oui | oui | `src/modules/habits/supabase.repository.ts`<br>~`src/modules/habits/mappers.ts` |
| `toggle_task_bookmark(p_task_id uuid)` | INVOKER | `public, pg_temp` | - | oui | oui | `src/modules/tasks/supabase.repository.ts` |
| `toggle_task_complete(p_task_id uuid)` | INVOKER | `public, pg_temp` | - | oui | oui | - |
| `toggle_task_complete_v2(p_task_id uuid, p_next_deadline timestamp with time zone)` | INVOKER | `public, pg_temp` | - | oui | oui | `src/modules/tasks/supabase.repository.ts`<br>~`src/components/task-board/board.helpers.ts`<br>~`src/components/task-board/use-move-task.ts`<br>~`src/modules/tasks/local.repository.ts`<br>~`src/modules/tasks/mappers.ts`<br>~`src/modules/tasks/recurrence.ts`<br>~`src/modules/tasks/status-sync.ts`<br>~`src/modules/tasks/types.ts` |
| `touch_last_seen()` | DEFINER | `""` | - | oui | oui | `src/modules/auth/use-last-seen.ts` |
| `track_hit(p jsonb)` | INVOKER | `""` | - | - | oui | ~`api/collect.ts` |
| `transfer_org_ownership(p_org uuid, p_new_owner uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/organizations/supabase.repository.ts` |
| `trash_team_okr(p_okr uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/team-okrs/supabase.repository.ts` |
| `trash_team_task(p_task uuid)` | DEFINER | `""` | - | oui | oui | `src/modules/team-projects/supabase.repository.ts` |
| `update_okr(p_okr uuid, p_patch jsonb, p_key_results jsonb, p_opened jsonb)` | INVOKER | `""` | - | oui | oui | ~`src/modules/okrs/local.repository.ts`<br>~`src/modules/okrs/supabase.repository.ts` |
| `update_team_okr(p_okr uuid, p_patch jsonb, p_team_ids uuid[], p_member_ids uuid[], p_key_results jsonb, p_opened jsonb)` | INVOKER | `""` | - | oui | oui | ~`src/modules/team-okrs/local.repository.ts`<br>~`src/modules/team-okrs/supabase.repository.ts` |
| `update_updated_at_column()` (trigger) | INVOKER | `public, pg_temp` | - | - | oui | - |
| `username_from_name(p_name text)` | INVOKER | `""` | oui | oui | oui | ~`src/modules/profile/username.ts` |
| `validate_org_manager()` (trigger) | DEFINER | `""` | - | - | oui | - |
| `validate_project_team()` (trigger) | DEFINER | `""` | - | - | oui | - |
| `validate_task_dependency()` (trigger) | INVOKER | `""` | - | - | oui | ~`src/modules/tasks/local.repository.ts`<br>~`src/modules/tasks/supabase.repository.ts` |
| `validate_team_kr()` (trigger) | DEFINER | `""` | - | - | oui | - |
| `validate_team_kr_contributors()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `validate_team_kr_project()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `validate_team_membership()` (trigger) | DEFINER | `""` | - | - | oui | - |
| `validate_team_okr_parent()` (trigger) | INVOKER | `""` | - | - | oui | ~`src/modules/team-okrs/local.repository.ts` |
| `validate_team_okr_team()` (trigger) | DEFINER | `""` | - | - | oui | - |
| `validate_team_task()` (trigger) | DEFINER | `""` | - | - | oui | - |
| `validate_team_task_dependency()` (trigger) | INVOKER | `""` | - | - | oui | - |
| `verify_payment_chain()` | DEFINER | `""` | - | - | oui | - |
| `write_org_audit(p_org uuid, p_action text, p_target_type text, p_target_id uuid, p_target_user uuid, p_meta jsonb)` | DEFINER | `""` | - | - | oui | - |
