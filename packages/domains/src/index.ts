/**
 * Barrel — the common consumer surface. Specific subpaths
 * (`/operations`, `/reconciler`, `/client`, `/view`) exist for
 * callers that want a single surface without the others, but most
 * call sites import from the root.
 */

// Client factory + contract
export {
  createDomainsClient,
  __resetDomainsClientForTests,
} from './client/factory';
export type { DomainsClient } from './client/types';

// Shared types (DNSRecord, DomainInfo, error classes)
export {
  DomainsAlreadyRegisteredError,
  DomainsConfigError,
  DomainsNotFoundError,
} from './client/types';
export type {
  AddDomainOptions,
  DNSRecord,
  DNSRecordType,
  DomainInfo,
} from './client/types';

// Operations
export {
  addDomain,
  getDomainInfo,
  isValidDomain,
  normaliseDomain,
  removeDomain,
  verifyDomain,
} from './operations';
export type {
  AddDomainArgs,
  GetDomainInfoArgs,
  RemoveDomainArgs,
  VerifyDomainArgs,
} from './operations';

// Reconciler
export { reconcileDomains } from './reconciler';
export type {
  ReconcileDomainsArgs,
  ReconcileDomainsResult,
} from './reconciler';

// View (Vercel Platforms block adapters)
export { toBlockStatus, toDNSRecords } from './view';
export type { BlockStatus, BlockStatusResponse } from './view';
