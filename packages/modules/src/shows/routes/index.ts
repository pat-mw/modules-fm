export { ShowsIndex } from './ShowsIndex';
export { ShowPage } from './ShowPage';
export { ShowsListSkeleton } from './ShowsListSkeleton';
export { ShowDetailSkeleton } from './ShowDetailSkeleton';
// Client-only components live in `./client` so error.tsx shims
// (which are `'use client'`) don't drag the server-side route
// components above into the client bundle.
