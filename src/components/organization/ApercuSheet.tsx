import type { ReactNode } from 'react';
import ApercuWidgetGrid, { type ApercuWidgetGridProps } from './ApercuWidgetGrid';

/** Sous « À décider » : les conseils de départ puis les widgets, dans la feuille sur téléphone (maquette 399). */
const ApercuSheet = <Id extends string>({ hints, ...grid }: ApercuWidgetGridProps<Id> & { hints: ReactNode }) => (
  // Bloc et non `contents` sur ordinateur : il porte l'espacement de la colonne.
  <div className="m-sheet md:space-y-5">
    {hints}
    <ApercuWidgetGrid {...grid} />
  </div>
);

export default ApercuSheet;
