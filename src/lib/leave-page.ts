// Quitter la page volontairement, sans que le filet anti-chunk-périmé ne l'annule.
//
// Sous WebKit (Safari, iOS), `location.assign()` interrompt dès le départ de la
// navigation les `import()` encore en vol : ils rejettent avec « Importing a
// module script failed ». `lazyWithRetry` et `withChunkRetry` y lisaient un
// chunk périmé et rechargeaient l'URL COURANTE, ce qui remplaçait la navigation
// demandée : « Switch to English » rechargeait `/` au lieu d'ouvrir `/en/`.
//
// Un départ voulu passe donc par `leavePage()`, et les deux filets ne rechargent
// plus une page qui est en train d'être quittée.

let leaving = false;

/** Vrai dès qu'un départ a été demandé par `leavePage()`. */
export function isLeavingPage(): boolean {
  return leaving;
}

/** Navigation pleine page vers `url`, marquée comme voulue avant de partir. */
export function leavePage(url: string): void {
  leaving = true;
  window.location.assign(url);
}

/** Réservé aux tests : remet le marqueur à zéro. */
export function resetLeavingPageForTests(): void {
  leaving = false;
}
