// Ancre de la bulle de la boîte de réception : l'avatar de `AccountMenu`
// (mig. 269, lot 2). Une seule barre latérale est montée à la fois ; sur
// mobile l'ancre reste vide et la bulle devient une feuille (`InboxMenu`).
// Fichier à part : `AccountOverlays` n'exporte que des composants (Fast refresh).
import { createRef } from 'react';

export const accountAnchorRef = createRef<HTMLDivElement>();
