import React from 'react';
import { motion } from 'framer-motion';
import { Check } from 'lucide-react';

interface SubmitLabelProps {
  succeeded: boolean;
  loading: boolean;
  idleLabel: string;
  loadingLabel: string;
  successLabel: string;
}

/** Libellé du bouton d'envoi : repos, attente, puis coche de réussite avant la redirection. */
const SubmitLabel: React.FC<SubmitLabelProps> = ({ succeeded, loading, idleLabel, loadingLabel, successLabel }) => {
  if (succeeded) {
    return (
      <motion.span
        className="inline-flex items-center justify-center gap-1.5"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2 }}
      >
        <Check size={16} aria-hidden="true" /> {successLabel}
      </motion.span>
    );
  }
  return <>{loading ? loadingLabel : idleLabel}</>;
};

export default SubmitLabel;
