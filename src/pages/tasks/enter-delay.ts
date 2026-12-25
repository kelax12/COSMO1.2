/** Entrée en cascade sur ordinateur ; sur téléphone la page s'affiche d'un coup, comme une app native. */
export const enterDelay = (isMobile: boolean, delay: number) => ({ delay: isMobile ? 0 : delay });
