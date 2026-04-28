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
} from "@modules-fm/ui/components/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@modules-fm/ui/components/drawer"
import { cn } from "@modules-fm/ui/lib/utils"

/**
 * Responsive dialog: renders as a centered `<Dialog>` on desktop
 * (≥768px) and as a bottom-anchored `<Drawer>` (Vaul) on mobile.
 *
 * Pass `drawerDesktop` to force the `<Drawer>` variant at every
 * viewport — useful for forms tall enough that the desktop dialog
 * would overflow the viewport. The drawer caps at 92dvh and scrolls
 * its body internally, so a tall form stays usable.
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
 *
 * // Force drawer mode at every viewport:
 * <DialogDrawer drawerDesktop open={open} onOpenChange={setOpen}>
 *   …
 * </DialogDrawer>
 * ```
 *
 * The internal context lets children pick the right primitive without
 * each one calling `useIsMobile` (and risking divergent breakpoints
 * during a viewport resize).
 */

type DialogDrawerContextValue = { useDrawer: boolean }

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
  drawerDesktop = false,
  ...props
}: React.ComponentProps<typeof Dialog> & {
  /**
   * Force the Drawer variant at every viewport. Use for forms tall
   * enough that the desktop dialog would overflow — the drawer caps
   * at 92dvh and scrolls its body internally.
   */
  drawerDesktop?: boolean
}) {
  const isMobile = useIsMobile()
  const useDrawer = drawerDesktop || isMobile
  const Root = useDrawer ? Drawer : Dialog
  return (
    <DialogDrawerContext.Provider value={{ useDrawer }}>
      <Root {...props}>{children}</Root>
    </DialogDrawerContext.Provider>
  )
}

function DialogDrawerContent({
  className,
  children,
  ...props
}: React.ComponentProps<"div">) {
  const { useDrawer } = useDialogDrawerContext()
  if (useDrawer) {
    // The Vaul drawer pane stays full-width — that's the slide-up
    // sheet's natural shape, and on desktop the wide pane against
    // the dimmed overlay reads correctly as a modal. The visible
    // *contents* (header, scrolling form, sticky footer) live
    // inside an `mx-auto max-w-2xl` container so a tall form on
    // a 1440px desktop doesn't span gutter-to-gutter — the
    // sticky footer's `-mx-4` extension matches the inner
    // container's edges, not the full drawer pane.
    return (
      <DrawerContent
        className={cn("max-h-[92dvh]", className)}
        {...props}
      >
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 overflow-y-auto px-4 pb-4">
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
  const { useDrawer } = useDialogDrawerContext()
  if (useDrawer) {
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
  const { useDrawer } = useDialogDrawerContext()
  if (useDrawer) {
    return <DrawerTitle className={className} {...props} />
  }
  return <DialogTitle className={className} {...props} />
}

function DialogDrawerDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogDescription>) {
  const { useDrawer } = useDialogDrawerContext()
  if (useDrawer) {
    return <DrawerDescription className={className} {...props} />
  }
  return <DialogDescription className={className} {...props} />
}

function DialogDrawerFooter({
  className,
  ...props
}: React.ComponentProps<"div">) {
  const { useDrawer } = useDialogDrawerContext()
  if (useDrawer) {
    // Drawer mode: pin the footer to the bottom edge of the
    // scrolling viewport so primary actions (Cancel / Save) are
    // always reachable on a tall form. `sticky bottom-0` with a
    // `bg-background` backdrop covers content scrolling underneath;
    // `-mx-4 -mb-4 px-4 pb-4` extends the bar edge-to-edge inside
    // the parent's `px-4 pb-4` scroll container so there's no
    // visible gutter under the buttons.
    //
    // Buttons render side-by-side via `flex-row` + `[&>*]:flex-1`
    // so Cancel + Save share screen width equally on mobile —
    // overrides Vaul's default stacked `flex-col gap-2` and matches
    // the shadcn DialogFooter behaviour at the small viewport
    // (which would also be `flex-row`).
    return (
      <DrawerFooter
        className={cn(
          "sticky bottom-0 -mx-4 -mb-4 mt-auto flex-row gap-2 border-t bg-background px-4 pb-4 pt-3",
          "[&>*]:flex-1",
          className,
        )}
        {...props}
      />
    )
  }
  return <DialogFooter className={className} {...props} />
}

export {
  DialogDrawer,
  DialogDrawerContent,
  DialogDrawerHeader,
  DialogDrawerTitle,
  DialogDrawerDescription,
  DialogDrawerFooter,
}
