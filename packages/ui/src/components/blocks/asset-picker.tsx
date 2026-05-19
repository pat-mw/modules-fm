'use client';

import { useEffect, useRef, useState } from 'react';
import { ImageIcon, Loader2, Trash2, Upload } from 'lucide-react';
import { toast } from 'sonner';

import { getAssetPublicUrl } from '@modules-fm/db/storage/url';

import { Button } from '../button';
import {
  DialogDrawer,
  DialogDrawerContent,
  DialogDrawerDescription,
  DialogDrawerHeader,
  DialogDrawerTitle,
  DialogDrawerTrigger,
} from '../dialog-drawer';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../tabs';
import { cn } from '../../lib/utils';

/**
 * Structural shape of the oRPC client `AssetPicker` consumes. Modules
 * pass `useModuleOrpc<CoreRouter>()` (or the appRouter narrowing) as
 * the prop. Defining the shape locally — instead of importing from
 * `@modules-fm/orpc` — keeps `@modules-fm/ui` from depending on the
 * orpc package.
 *
 * The current `@orpc/client` returns a callable proxy where each
 * procedure is invoked directly (e.g. `orpcClient.assets.list()`).
 * The previous `.query()` / `.mutate()` suffix style was dropped
 * upstream — calling `.mutate()` on a procedure now POSTs to
 * `/api/orpc/<path>/mutate`, which 404s.
 */
export type AssetPickerOrpc = {
  assets: {
    list: () => Promise<
      Array<{
        id: string;
        storageKey: string;
        mimeType: string;
        width: number | null;
        height: number | null;
      }>
    >;
    signUpload: (input: {
      filename: string;
      mimeType: string;
      sizeBytes: number;
    }) => Promise<{
      assetId: string;
      storageKey: string;
      uploadUrl: string;
      token: string;
    }>;
    register: (input: {
      assetId: string;
      storageKey: string;
      mimeType: string;
      sizeBytes: number;
      width?: number | null;
      height?: number | null;
    }) => Promise<unknown>;
    delete: (input: { assetId: string }) => Promise<unknown>;
  };
};

type Asset = Awaited<ReturnType<AssetPickerOrpc['assets']['list']>>[number];

const ALLOWED_MIME = 'image/jpeg,image/png,image/webp,image/gif';

/**
 * Read an `<input type="file">` File's intrinsic dimensions. Returns
 * `{ width, height }` for image mimes, `{ width: null, height: null }`
 * for anything else. Used to populate `assets.register`'s width /
 * height columns at upload time so future renders pick the right
 * `next/image` dimensions.
 */
async function probeImageDimensions(
  file: File,
): Promise<{ width: number | null; height: number | null }> {
  if (!file.type.startsWith('image/')) {
    return { width: null, height: null };
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve) => {
      const img = new window.Image();
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => resolve({ width: null, height: null });
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Single-image picker. Shows the current selection as a thumbnail
 * (or a placeholder when empty); click → `<Dialog>` with two tabs:
 *
 *   - Upload (default): drag-and-drop or click to pick a file.
 *     Calls `signUpload` → PUTs to Storage → calls `register` →
 *     fires `onChange(assetId)`.
 *   - Browse: lists existing tenant assets via `assets.list`. Pick
 *     any → `onChange(assetId)`. Each row has a delete control (calls
 *     `assets.delete`) for housekeeping.
 *
 * v1 supports image mimes only (JPEG, PNG, WebP, GIF). Single-asset
 * selection. The current `assetId` thumbnail is loaded from
 * `assets.list` to show what's currently picked — slightly more work
 * than a one-off lookup, but means we share one query path with the
 * Browse tab.
 */
export function AssetPicker({
  assetId,
  onChange,
  orpcClient,
  label,
  className,
}: {
  assetId: string | null;
  onChange: (assetId: string | null) => void;
  orpcClient: AssetPickerOrpc;
  label?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [assetList, setAssetList] = useState<Asset[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refresh = async () => {
    setLoadingList(true);
    try {
      const rows = await orpcClient.assets.list();
      setAssetList(rows);
    } finally {
      setLoadingList(false);
    }
  };

  // Refresh on dialog open so newly-uploaded assets land in Browse,
  // AND on mount whenever the picker boots with a pre-existing
  // `assetId` — without this the trigger button can't render the
  // current selection's thumbnail (it depends on `assetList` being
  // populated, which previously only happened on first dialog open).
  // The "edit show" flow hit this: opening Edit immediately mounted
  // the picker with `assetId` set but the trigger showed the
  // placeholder until the user clicked into the picker.
  useEffect(() => {
    if (open || assetId) void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, assetId]);

  const currentAsset = assetList.find((a) => a.id === assetId);

  const handleFile = async (file: File) => {
    setUploadError(null);
    setUploading(true);
    try {
      const dims = await probeImageDimensions(file);
      const signed = await orpcClient.assets.signUpload({
        filename: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
      });
      const putResp = await fetch(signed.uploadUrl, {
        method: 'PUT',
        body: file,
        headers: { 'content-type': file.type },
      });
      if (!putResp.ok) {
        throw new Error(`Storage PUT failed: ${putResp.status} ${putResp.statusText}`);
      }
      await orpcClient.assets.register({
        assetId: signed.assetId,
        storageKey: signed.storageKey,
        mimeType: file.type,
        sizeBytes: file.size,
        width: dims.width,
        height: dims.height,
      });
      onChange(signed.assetId);
      await refresh();
      setOpen(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      // Surface via toast — when this picker is mounted inside another
      // DialogDrawer, nested vaul drawers can dismount the inline error
      // before the user reads it. The toast lives outside the drawer
      // tree so it survives.
      toast.error(`Image upload failed: ${message}`, { duration: 10_000 });
      // eslint-disable-next-line no-console
      console.error('[AssetPicker] upload failed', err);
      setUploadError(message);
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: string) => {
    await orpcClient.assets.delete({ assetId: id });
    if (assetId === id) onChange(null);
    await refresh();
  };

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {label ? <label className="text-sm font-medium">{label}</label> : null}
      <DialogDrawer open={open} onOpenChange={setOpen}>
        <DialogDrawerTrigger asChild>
          <button
            type="button"
            className="border-border bg-card hover:bg-accent group relative flex h-32 w-full items-center justify-center overflow-hidden rounded-md border border-dashed text-sm transition-colors"
          >
            {currentAsset ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={getAssetPublicUrl(currentAsset.storageKey)}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="text-muted-foreground flex flex-col items-center gap-1">
                <ImageIcon className="size-6" />
                <span>Click to add an image</span>
              </div>
            )}
          </button>
        </DialogDrawerTrigger>
        <DialogDrawerContent>
          <DialogDrawerHeader>
            <DialogDrawerTitle>Choose an image</DialogDrawerTitle>
            <DialogDrawerDescription>
              Upload a new file or pick from your existing assets. JPEG, PNG, WebP, GIF up to 10 MB.
            </DialogDrawerDescription>
          </DialogDrawerHeader>
          <Tabs defaultValue="upload">
            <TabsList>
              <TabsTrigger value="upload">Upload</TabsTrigger>
              <TabsTrigger value="browse">
                Browse {assetList.length > 0 ? `(${assetList.length})` : null}
              </TabsTrigger>
            </TabsList>
            <TabsContent value="upload">
              <div
                className="border-border hover:bg-accent/30 relative flex h-48 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed transition-colors"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const file = e.dataTransfer.files?.[0];
                  if (file) void handleFile(file);
                }}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ALLOWED_MIME}
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFile(file);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                />
                {uploading ? (
                  <>
                    <Loader2 className="text-muted-foreground size-6 animate-spin" />
                    <span className="text-muted-foreground text-sm">Uploading…</span>
                  </>
                ) : (
                  <>
                    <Upload className="text-muted-foreground size-6" />
                    <span className="text-sm">Drop a file or click to choose</span>
                    <span className="text-muted-foreground text-xs">
                      JPEG, PNG, WebP, GIF · max 10 MB
                    </span>
                  </>
                )}
              </div>
              {uploadError ? (
                <p className="text-destructive mt-2 text-sm">{uploadError}</p>
              ) : null}
              {assetId ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    onChange(null);
                    setOpen(false);
                  }}
                  className="mt-2"
                >
                  Clear current image
                </Button>
              ) : null}
            </TabsContent>
            <TabsContent value="browse">
              {loadingList ? (
                <div className="flex h-48 items-center justify-center">
                  <Loader2 className="text-muted-foreground size-6 animate-spin" />
                </div>
              ) : assetList.length === 0 ? (
                <p className="text-muted-foreground py-12 text-center text-sm">
                  No assets yet. Upload one in the Upload tab.
                </p>
              ) : (
                <div className="grid max-h-96 grid-cols-3 gap-2 overflow-y-auto md:grid-cols-4">
                  {assetList.map((a) => (
                    <div
                      key={a.id}
                      className={cn(
                        'group relative aspect-square cursor-pointer overflow-hidden rounded-md border',
                        a.id === assetId ? 'border-primary ring-primary ring-2' : 'border-border',
                      )}
                      onClick={() => {
                        onChange(a.id);
                        setOpen(false);
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={getAssetPublicUrl(a.storageKey)}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDelete(a.id);
                        }}
                        className="absolute right-1 top-1 hidden rounded-md bg-black/60 p-1 text-white group-hover:block"
                        aria-label="Delete asset"
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </DialogDrawerContent>
      </DialogDrawer>
    </div>
  );
}
