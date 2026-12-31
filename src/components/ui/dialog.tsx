"use client"

import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { XIcon } from "lucide-react"
import { useT } from "@/i18n/useT"
import { StackedSurface, useRadixFocusReturn, useStackedEscape } from "@/hooks/use-modal-a11y"

import { cn } from "@/lib/utils"

function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

// Radix (Primitive.div.SlotClone) passe un ref à ce composant. Depuis React 19
// `ref` est une prop ordinaire : plus besoin de `forwardRef` (il en fallait un
// sous React 18, sinon « Function components cannot be given refs »).
function DialogOverlay({
  className,
  ref,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      ref={ref}
      data-slot="dialog-overlay"
      className={cn(
        "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-black/30 backdrop-blur-md",
        className
      )}
      {...props}
    />
  )
}
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName

function DialogContent({
  className,
  children,
  showCloseButton = true,
  variant = 'default',
  overlayClassName,
  ref,
  onCloseAutoFocus,
  onEscapeKeyDown,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean
  variant?: 'default' | 'bottom-sheet'
  /** Classes supplémentaires sur l'overlay — ex. relever son z-index quand ce
   *  Dialog est imbriqué dans un conteneur déjà positionné très haut (les
   *  modales entreprise custom, hors Radix, montent à z-[9999]). */
  overlayClassName?: string
}) {
  // Le nom accessible de la croix était `<span className="sr-only">Close</span>`,
  // en dur dans la source shadcn amont : sept composants du produit montent ce
  // bouton par défaut, et un lecteur d'écran francophone entendait « Close ».
  // `i18n:scan` ne pouvait pas le voir — il cherche du FRANÇAIS en dur.
  const { t } = useT('common')
  // FRO-01 : Radix ne rend le focus qu'a `DialogTrigger`, que le produit n'utilise jamais.
  const focusReturn = useRadixFocusReturn(onCloseAutoFocus, ref)
  const stacked = useStackedEscape(onEscapeKeyDown)
  return (
    <DialogPortal data-slot="dialog-portal">
      {/* Un portail remonte ses clics React : sans arrêt, fermer par le voile
          ouvrirait la ligne qui a monté ce dialogue. */}
      <DialogOverlay className={overlayClassName} onClick={(e) => e.stopPropagation()} />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        aria-modal="true"
        ref={focusReturn.ref}
        onCloseAutoFocus={focusReturn.onCloseAutoFocus}
        onEscapeKeyDown={stacked.onEscapeKeyDown}
        className={cn(
          "bg-background fixed z-50 grid w-full gap-4 border p-6 shadow-lg",
          variant === 'bottom-sheet'
            ? "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:slide-in-from-bottom-full data-[state=closed]:slide-out-to-bottom-full data-[state=open]:[animation-duration:320ms] data-[state=closed]:[animation-duration:420ms] data-[state=open]:[animation-timing-function:cubic-bezier(0.32,0.72,0,1)] data-[state=closed]:[animation-timing-function:cubic-bezier(0.4,0,1,1)]"
            : "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 top-[50%] left-[50%] max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] rounded-lg duration-200 sm:max-w-lg",
          className
        )}
        {...props}
      >
        <StackedSurface id={stacked.id} />
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            className="ring-offset-background focus:ring-ring data-[state=open]:bg-accent data-[state=open]:text-muted-foreground absolute top-4 right-4 rounded-xs opacity-70 transition-opacity hover:opacity-100 focus:ring-2 focus:ring-offset-2 focus:outline-none disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
          >
            <XIcon />
            <span className="sr-only">{t('actions.close')}</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2 text-center sm:text-left", className)}
      {...props}
    />
  )
}

function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    />
  )
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("text-lg leading-none font-semibold", className)}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
