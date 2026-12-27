// src/components/org-guide/scenarios/company.ts
import type { GuideAction } from '../guide-types';

const k = (id: string, b: string) => `actions.${id}.${b}`;

/** Les rubriques de Paramètres. */
export const COMPANY_ACTIONS: GuideAction[] = [
  // L'export est un CSV de toutes les tâches, sans format ni filtre à régler.
  { id: 'tasks.export', category: 'company', requires: 'admin', steps: [
    { kind: 'goto', section: 'settings', via: 'nav-settings' },
    { kind: 'click', target: 'settings-panel-export' },
    { kind: 'field', target: 'export-hint', bubbleKey: k('tasks.export', 'b1') },
  ] },
  // Le profil n'a pas de fuseau horaire : la bulle 3 vise la description.
  // Paramètres garde sa rubrique tant qu'on y reste : cliquer Profil, ne pas le supposer.
  { id: 'org.profile', category: 'company', requires: 'admin', steps: [
    { kind: 'goto', section: 'settings', via: 'nav-settings' },
    { kind: 'click', target: 'settings-panel-profile' },
    { kind: 'field', target: 'org-profile-name', bubbleKey: k('org.profile', 'b1') },
    { kind: 'field', target: 'org-profile-logo', bubbleKey: k('org.profile', 'b2') },
    { kind: 'field', target: 'org-profile-description', bubbleKey: k('org.profile', 'b3') },
  ] },
  { id: 'org.settings', category: 'company', requires: 'admin', steps: [
    { kind: 'goto', section: 'settings', via: 'nav-settings' },
    { kind: 'click', target: 'settings-panel-general' },
    { kind: 'field', target: 'settings-general', bubbleKey: k('org.settings', 'b1') },
  ] },
  { id: 'org.security', category: 'company', requires: 'admin', steps: [
    { kind: 'goto', section: 'settings', via: 'nav-settings' },
    { kind: 'click', target: 'settings-panel-security' },
    { kind: 'field', target: 'settings-security', bubbleKey: k('org.security', 'b1') },
  ] },
  { id: 'category.manage', category: 'company', requires: 'category.manage', steps: [
    { kind: 'goto', section: 'settings', via: 'nav-settings' },
    { kind: 'click', target: 'settings-panel-categories' },
    { kind: 'field', target: 'settings-categories', bubbleKey: k('category.manage', 'b1') },
  ] },
  { id: 'me.notifications', category: 'company', steps: [
    { kind: 'goto', section: 'settings', via: 'nav-settings' },
    { kind: 'click', target: 'settings-panel-notifications' },
    { kind: 'field', target: 'settings-notifications', bubbleKey: k('me.notifications', 'b1') },
  ] },
  { id: 'org.audit', category: 'company', requires: 'admin', steps: [
    { kind: 'goto', section: 'settings', via: 'nav-settings' },
    { kind: 'click', target: 'settings-panel-audit' },
    { kind: 'field', target: 'settings-audit', bubbleKey: k('org.audit', 'b1') },
  ] },
  { id: 'org.billing', category: 'company', requires: 'owner', steps: [
    { kind: 'goto', section: 'settings', via: 'nav-settings' },
    { kind: 'click', target: 'settings-panel-plan' },
    { kind: 'field', target: 'settings-plan', bubbleKey: k('org.billing', 'b1') },
  ] },
  { id: 'org.switch', category: 'company', steps: [
    { kind: 'goto', section: 'settings', via: 'nav-settings' },
    { kind: 'click', target: 'settings-panel-orgs' },
    { kind: 'field', target: 'settings-orgs', bubbleKey: k('org.switch', 'b1') },
    { kind: 'field', target: 'settings-orgs-add', bubbleKey: k('org.switch', 'b2') },
  ] },
  { id: 'org.transferOwnership', category: 'company', requires: 'owner', steps: [
    { kind: 'goto', section: 'settings', via: 'nav-settings' },
    { kind: 'click', target: 'settings-panel-danger' },
    { kind: 'click', target: 'settings-transfer-ownership' },
    { kind: 'field', target: 'transfer-new-owner', bubbleKey: k('org.transferOwnership', 'b1') },
    { kind: 'field', target: 'transfer-warning', bubbleKey: k('org.transferOwnership', 'b2') },
  ] },
];
