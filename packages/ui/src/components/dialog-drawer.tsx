"use client"

import * as React from "react"

import { useIsMobile } from "@modules-fm/ui/hooks/use-mobile"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@modules-fm/ui/components/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@modules-fm/ui/components/drawer"
import { cn } from "@modules-fm/ui/lib/utils"

/**
 * Responsive dialog: renders as a centered `<Dialog>` on desktop
 * (≥768px) and as a bottom-anchored `<Drawer>` (Vaul) on mobile.
 *
 * The compound API mirrors shadcn's `<Dialog>` so it can be a
 * drop-in replacement for any dialog whose content makes sense in
 * both modes (settings panels, simple forms, confirmation prompts).
 *
 * Use it like:
 *
 * ```tsx
 * <DialogDrawer open={open} onOpenChange={setOpen}>
 *   <DialogDrawerContent>
 *     <DialogDrawerHeader>
 *       <DialogDrawerTitle>Page settings</DialogDrawerTitle>
 *       <DialogDrawerDescription>…</DialogDrawerDescription>
 *     </DialogDrawerHeader>
 *     <div>… body …</div>
 *     <DialogDrawerFooter>
 *       <Button>Cancel</Button>
 *       <Button>Save</Button>
 *     </DialogDrawerFooter>
 *   </DialogDrawerContent>
 * </DialogDrawer>
 * ```
 *
 * The internal context lets children pick the right primitive without
 * each one calling `useIsMobile` (and risking divergent breakpoints
 * during a viewport resize).
 */

type DialogDrawerContextValue = { isMobile: boolean }

const DialogDrawerContext =
  React.createContext<DialogDrawerContextValue | null>(null)

function useDialogDrawerContext() {
  const ctx = React.useContext(DialogDrawerContext)
  if (!ctx) {
    throw new Error(
      "DialogDrawer compound components must be used inside <DialogDrawer>",
    )
  }
  return ctx
}

function DialogDrawer({
  children,
  ...props
}: React.ComponentProps<typeof Dialog>) {
  const isMobile = useIsMobile()
  const Root = isMobile ? Drawer : Dialog
  return (
    <DialogDrawerContext.Provider value={{ isMobile }}>
      <Root {...props}>{children}</Root>
    </DialogDrawerContext.Provider>
  )
}

function DialogDrawerTrigger({
  ...props
}: React.ComponentProps<typeof DialogTrigger>) {
  const { isMobile } = useDialogDrawerContext()
  // Vaul's `DrawerTrigger` and Radix's `DialogTrigger` share the
  // same prop shape (both accept `asChild`, both forward refs to
  // the trigger element), so the cast is structural rather than
  // a contract change.
  if (isMobile) {
    return <DrawerTrigger {...props} />
  }
  return <DialogTrigger {...props} />
}

function DialogDrawerContent({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  const { isMobile } = useDialogDrawerContext()
  if (isMobile) {
    return (
      <DrawerContent
        className={cn("max-h-[92dvh]", className)}
        {...props}
      >
        <div className="flex flex-col gap-4 overflow-y-auto px-4 pb-4">
          {children}
        </div>
      </DrawerContent>
    )
  }
  return (
    <DialogContent className={className} {...props}>
      {children}
    </DialogContent>
  )
}

function DialogDrawerHeader({
  className,
  ...props
}: React.ComponentProps<"div">) {
  const { isMobile } = useDialogDrawerContext()
  if (isMobile) {
    // Drawer's built-in DrawerHeader centers its text on bottom
    // drawers; override with `text-left` so settings forms read
    // naturally.
    return (
      <DrawerHeader
        className={cn("px-0 text-left", className)}
        {...props}
      />
    )
  }
  return <DialogHeader className={className} {...props} />
}

function DialogDrawerTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogTitle>) {
  const { isMobile } = useDialogDrawerContext()
  if (isMobile) {
    return <DrawerTitle className={className} {...props} />
  }
  return <DialogTitle className={className} {...props} />
}

function DialogDrawerDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogDescription>) {
  const { isMobile } = useDialogDrawerContext()
  if (isMobile) {
    return <DrawerDescription className={className} {...props} />
  }
  return <DialogDescription className={className} {...props} />
}

function DialogDrawerFooter({
  className,
  ...props
}: React.ComponentProps<"div">) {
  const { isMobile } = useDialogDrawerContext()
  if (isMobile) {
    // Vaul's DrawerFooter stacks vertically (`flex-col gap-2`). For
    // dialogs ported here, that mirrors the shadcn DialogFooter's
    // mobile breakpoint behaviour, so default styles already match.
    return <DrawerFooter className={cn("px-0", className)} {...props} />
  }
  return <DialogFooter className={className} {...props} />
}

export {
  DialogDrawer,
  DialogDrawerTrigger,
  DialogDrawerContent,
  DialogDrawerHeader,
  DialogDrawerTitle,
  DialogDrawerDescription,
  DialogDrawerFooter,
}
