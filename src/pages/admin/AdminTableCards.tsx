// Cartes en tableau de la console admin, qui lisent chacune leur RPC et
// disent elles-mêmes quand leur migration manque : usage par fonctionnalité
// (mig. 268) et signalements de profils (mig. 270).
import React from 'react';
import { FeatureUsageCard } from './FeatureUsageCard';
import { ProfileReportsCard } from './ProfileReportsCard';

export const AdminTableCards: React.FC = () => (
  <>
    <FeatureUsageCard />
    <ProfileReportsCard />
  </>
);
