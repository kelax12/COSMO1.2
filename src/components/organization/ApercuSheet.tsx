import type { ReactNode } from 'react';
import ApercuWidgetGrid, { type ApercuWidgetGridProps } from './ApercuWidgetGrid';

/** Sous « À décider » : les conseils de départ puis les widgets, dans la feuille sur téléphone (maquette 399). */
const ApercuSheet = <Id extends string>({ hints, ...grid }: ApercuWidgetGridProps<Id> & { hints: ReactNode }) => (
  <div className="m-sheet md:contents">
    {hints}
    <ApercuWidgetGrid {...grid} />
  </div>
);

export default ApercuSheet;
