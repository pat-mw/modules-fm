#!/usr/bin/env tsx
/**
 * Smoke script for the fix/domains-dns-records verification checklist.
 *
 * Exercises the `@modules-fm/domains` data layer end-to-end against the
 * local Supabase + dev stub, without depending on browser / cookie /
 * session flow. Each scenario prints a PASS/FAIL line.
 *
 * Usage: `tsx tooling/scripts/smoke-domains.ts` from repo root.
 */

import { and, eq } from 'drizzle-orm';

import { db } from '@modules-fm/db';
import { customDomains } from '@modules-fm/db/schema/core';
import {
  addDomain,
  createDomainsClient,
  getDomainInfo,
  removeDomain,
  toBlockStatus,
  toDNSRecords,
  __resetDomainsClientForTests,
} from '@modules-fm/domains';
import { serverEnv } from '@modules-fm/env/server';

const TENANT_ID = '00000000-0000-0000-0000-0000000000a1';

type Scenario = {
  name: string;
  run: () => Promise<void>;
};

const results: { name: string; ok: boolean; msg?: string }[] = [];

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

async function withCleanRows(
  domains: string[],
  fn: () => Promise<void>,
): Promise<void> {
  for (const d of domains) {
    await db
      .delete(customDomains)
      .where(and(eq(customDomains.tenantId, TENANT_ID), eq(customDomains.domain, d)))
      .catch(() => undefined);
  }
  try {
    await fn();
  } finally {
    for (const d of domains) {
      await db
        .delete(customDomains)
        .where(and(eq(customDomains.tenantId, TENANT_ID), eq(customDomains.domain, d)))
        .catch(() => undefined);
    }
  }
}

async function queryRow(domain: string) {
  const [row] = await db
    .select()
    .from(customDomains)
    .where(and(eq(customDomains.tenantId, TENANT_ID), eq(customDomains.domain, domain)))
    .limit(1);
  return row;
}

const scenarios: Scenario[] = [
  {
    name: 'apex add auto-pairs www with redirect',
    run: async () => {
      const APEX = 'smoke-apex.test';
      const WWW = `www.${APEX}`;
      await withCleanRows([APEX, WWW], async () => {
        const result = await addDomain({ db, tenantId: TENANT_ID, domain: APEX });
        assert(result.row.domain === APEX, `apex row.domain = ${result.row.domain}`);
        assert(result.row.isApex === true, 'apex row isApex should be true');
        assert(result.sibling.attempted === true, 'sibling should have been attempted');
        assert(
          result.sibling.attempted && result.sibling.ok === true,
          `sibling should be ok, got: ${JSON.stringify(result.sibling)}`,
        );
        assert(
          result.sibling.attempted && result.sibling.ok && result.sibling.row.domain === WWW,
          'sibling row.domain should equal www.<apex>',
        );
        assert(
          result.sibling.attempted && result.sibling.ok && result.sibling.row.isApex === false,
          'sibling row isApex should be false',
        );
        const dbApex = await queryRow(APEX);
        const dbWww = await queryRow(WWW);
        assert(dbApex && dbApex.status === 'pending', 'apex row should be pending in DB');
        assert(dbWww && dbWww.status === 'pending', 'www row should be pending in DB');
      });
    },
  },
  {
    name: 'subdomain input does NOT auto-pair apex',
    run: async () => {
      const SUB = 'artist.example.test';
      const APEX = 'example.test';
      await withCleanRows([SUB, APEX], async () => {
        const result = await addDomain({ db, tenantId: TENANT_ID, domain: SUB });
        assert(result.row.domain === SUB, 'row should be the sub');
        assert(result.sibling.attempted === false, 'sibling should NOT be attempted for sub input');
        const dbApex = await queryRow(APEX);
        assert(!dbApex, 'apex should not have been auto-added');
      });
    },
  },
  {
    name: 'resurrect: re-adding a soft-removed apex resurrects the row',
    run: async () => {
      const APEX = 'resurrect-apex.test';
      const WWW = `www.${APEX}`;
      await withCleanRows([APEX, WWW], async () => {
        // First add — both apex + www rows land. Use direct SQL soft-
        // remove to simulate the previous user session's Remove click
        // without dragging `invalidateTenantByHost`'s Next runtime
        // dependency into this node-only smoke script.
        const first = await addDomain({ db, tenantId: TENANT_ID, domain: APEX });
        const firstApexId = first.row.id;
        const firstWwwId =
          first.sibling.attempted && first.sibling.ok ? first.sibling.row.id : null;
        await db
          .update(customDomains)
          .set({ status: 'removed' })
          .where(eq(customDomains.id, firstApexId));
        if (firstWwwId) {
          await db
            .update(customDomains)
            .set({ status: 'removed' })
            .where(eq(customDomains.id, firstWwwId));
        }
        // Re-add — must NOT throw DomainsAlreadyRegisteredError, must
        // reuse the existing row ids rather than inserting duplicates.
        const second = await addDomain({ db, tenantId: TENANT_ID, domain: APEX });
        assert(
          second.row.id === firstApexId,
          `resurrected apex should reuse row id: expected ${firstApexId}, got ${second.row.id}`,
        );
        assert(second.row.status === 'pending', 'resurrected apex status should be pending');
        assert(
          second.sibling.attempted && second.sibling.ok === true,
          `sibling should be attempted + ok on resurrect; got: ${JSON.stringify(second.sibling)}`,
        );
        if (firstWwwId) {
          assert(
            second.sibling.attempted &&
              second.sibling.ok &&
              second.sibling.row.id === firstWwwId,
            'resurrected www sibling should reuse its row id',
          );
        }
        const apexRows = await db
          .select()
          .from(customDomains)
          .where(and(eq(customDomains.tenantId, TENANT_ID), eq(customDomains.domain, APEX)));
        assert(apexRows.length === 1, `only one apex row should exist after resurrect; got ${apexRows.length}`);
      });
    },
  },
  {
    name: 'same-tenant refresh: re-adding a non-removed row in the same tenant resurrects (no conflict)',
    run: async () => {
      const APEX = 'refresh.test';
      await withCleanRows([APEX, `www.${APEX}`], async () => {
        const first = await addDomain({ db, tenantId: TENANT_ID, domain: APEX });
        // Simulate the user's "I removed it from Vercel manually but my
        // DB still says pending" state — leave the row as-is, just
        // re-call addDomain.
        const second = await addDomain({ db, tenantId: TENANT_ID, domain: APEX });
        assert(
          second.row.id === first.row.id,
          `same-tenant refresh should reuse row id: expected ${first.row.id}, got ${second.row.id}`,
        );
        assert(second.row.status === 'pending', 'refreshed row status should be pending');
        const apexRows = await db
          .select()
          .from(customDomains)
          .where(eq(customDomains.domain, APEX));
        assert(apexRows.length === 1, `only one apex row should exist; got ${apexRows.length}`);
      });
    },
  },
  {
    name: 'cross-tenant conflict: a non-removed row in a different tenant blocks the add',
    run: async () => {
      const APEX = 'cross-tenant.test';
      const OTHER_TENANT = '414a55f2-b434-4ed6-96f3-84e3047b112d'; // luna-test-site
      await withCleanRows([APEX, `www.${APEX}`], async () => {
        // Pre-seed a non-removed row owned by the OTHER tenant.
        await db.insert(customDomains).values({
          tenantId: OTHER_TENANT,
          domain: APEX,
          isApex: true,
          status: 'pending',
          vercelConfig: { source: 'smoke-cross-tenant' },
        });
        let threw = false;
        try {
          await addDomain({ db, tenantId: TENANT_ID, domain: APEX });
        } catch (err) {
          threw = true;
          const msg = err instanceof Error ? err.message : String(err);
          assert(msg.includes('already registered'), `expected 'already registered' in: ${msg}`);
        }
        assert(threw, 'cross-tenant non-removed row should throw');
      });
    },
  },
  {
    name: 'cross-tenant takeover: a removed row in a different tenant is taken over by the new caller',
    run: async () => {
      const APEX = 'takeover.test';
      const OTHER_TENANT = '414a55f2-b434-4ed6-96f3-84e3047b112d';
      await withCleanRows([APEX, `www.${APEX}`], async () => {
        // Pre-seed a soft-removed row owned by the OTHER tenant.
        const seeded = await db
          .insert(customDomains)
          .values({
            tenantId: OTHER_TENANT,
            domain: APEX,
            isApex: true,
            status: 'removed',
            vercelConfig: { source: 'smoke-takeover' },
          })
          .returning();
        const seededId = seeded[0].id;
        const result = await addDomain({ db, tenantId: TENANT_ID, domain: APEX });
        assert(result.row.id === seededId, 'takeover should reuse the existing row id');
        assert(result.row.tenantId === TENANT_ID, 'takeover should re-assign tenantId to the new caller');
        assert(result.row.status === 'pending', 'taken-over row status should be pending');
      });
    },
  },
  {
    name: 'idempotence: www already present skips sibling attempt',
    run: async () => {
      const APEX = 'idempot.test';
      const WWW = `www.${APEX}`;
      await withCleanRows([APEX, WWW], async () => {
        await addDomain({ db, tenantId: TENANT_ID, domain: WWW });
        const result = await addDomain({ db, tenantId: TENANT_ID, domain: APEX });
        assert(
          result.sibling.attempted === false,
          `sibling attempt expected false when www already exists; got: ${JSON.stringify(result.sibling)}`,
        );
      });
    },
  },
  {
    name: 'partial failure: sibling failure leaves apex intact + reports error',
    run: async () => {
      // Force failure by pre-inserting a removed www row — the sibling
      // add would fail because the `removed` branch falls through to
      // client.addDomain, which succeeds for stub. So instead, simulate
      // the Vercel-side failure by monkey-patching the client.
      const APEX = 'partialfail.test';
      const WWW = `www.${APEX}`;
      await withCleanRows([APEX, WWW], async () => {
        __resetDomainsClientForTests();
        const baseClient = createDomainsClient();
        const patched = {
          ...baseClient,
          addDomain: async (domain: string, options?: any) => {
            if (domain.startsWith('www.')) throw new Error('simulated www failure');
            return baseClient.addDomain(domain, options);
          },
          verifyDomain: baseClient.verifyDomain.bind(baseClient),
          removeDomain: baseClient.removeDomain.bind(baseClient),
          getDomainInfo: baseClient.getDomainInfo.bind(baseClient),
        };
        const result = await addDomain({
          db,
          tenantId: TENANT_ID,
          domain: APEX,
          client: patched,
        });
        assert(result.row.domain === APEX, 'apex row should still be inserted');
        assert(
          result.sibling.attempted && !result.sibling.ok,
          `sibling should be attempted + failed, got: ${JSON.stringify(result.sibling)}`,
        );
        assert(
          result.sibling.attempted && !result.sibling.ok && result.sibling.error.includes('simulated www failure'),
          'sibling.error should carry the simulated message',
        );
        const dbApex = await queryRow(APEX);
        const dbWww = await queryRow(WWW);
        assert(dbApex, 'apex row should exist in DB');
        assert(!dbWww, 'www row should NOT exist in DB');
        __resetDomainsClientForTests();
      });
    },
  },
  {
    name: 'DomainInfo shape: apexName + dnsRecords populated by stub',
    run: async () => {
      const APEX = 'shape-apex.test';
      const SUB = 'sub.shape.test';
      await withCleanRows([APEX, `www.${APEX}`, SUB], async () => {
        __resetDomainsClientForTests();
        const client = createDomainsClient();
        const apexInfo = await client.addDomain(APEX);
        assert(apexInfo.apexName === APEX, `apexName should be ${APEX}; got ${apexInfo.apexName}`);
        assert(apexInfo.dnsRecords.length === 1, `dnsRecords should have 1 entry; got ${apexInfo.dnsRecords.length}`);
        assert(apexInfo.dnsRecords[0].type === 'A', 'apex dnsRecord should be type A');
        assert(apexInfo.dnsRecords[0].name === '@', 'apex dnsRecord name should be @');
        assert(
          apexInfo.dnsRecords[0].value === serverEnv.VERCEL_APEX_IP,
          `apex A value should equal VERCEL_APEX_IP (${serverEnv.VERCEL_APEX_IP}); got ${apexInfo.dnsRecords[0].value}`,
        );
        assert(apexInfo.verification.length === 0, 'verification should be empty from stub');
        const subInfo = await client.addDomain(SUB);
        assert(subInfo.apexName === 'shape.test', `sub apexName should be shape.test; got ${subInfo.apexName}`);
        assert(subInfo.dnsRecords[0].type === 'CNAME', 'sub dnsRecord should be CNAME');
        assert(subInfo.dnsRecords[0].name === 'sub', 'sub CNAME name should be leading label');
        assert(
          subInfo.dnsRecords[0].value === 'cname.vercel-dns.com',
          `sub CNAME value should be cname.vercel-dns.com; got ${subInfo.dnsRecords[0].value}`,
        );
        await client.removeDomain(APEX);
        await client.removeDomain(SUB);
      });
    },
  },
  {
    name: 'toDNSRecords concatenates dnsRecords + verification (A/CNAME first)',
    run: async () => {
      __resetDomainsClientForTests();
      const client = createDomainsClient();
      const info = await client.addDomain('concat.test');
      // Synthetic TXT verification entry to prove ordering.
      const withTxt = {
        ...info,
        verification: [
          { type: 'TXT' as const, name: '_vercel', value: 'txt-challenge-value' },
        ],
      };
      const records = toDNSRecords(withTxt);
      assert(records.length === 2, `should have 2 records; got ${records.length}`);
      assert(records[0].type === 'A', `first record should be A (dnsRecords first); got ${records[0].type}`);
      assert(records[1].type === 'TXT', `second record should be TXT; got ${records[1].type}`);
      await client.removeDomain('concat.test');
    },
  },
  {
    name: 'toBlockStatus surfaces merged records for pending row',
    run: async () => {
      const APEX = 'blockstatus.test';
      await withCleanRows([APEX, `www.${APEX}`], async () => {
        const result = await addDomain({ db, tenantId: TENANT_ID, domain: APEX });
        const info = await getDomainInfo({
          db,
          tenantId: TENANT_ID,
          domainId: result.row.id,
        });
        assert(info.info, 'getDomainInfo should return a DomainInfo');
        const block = toBlockStatus(result.row, info.info);
        assert(block.status === 'Pending Verification', `status should be Pending Verification; got ${block.status}`);
        assert(
          block.dnsRecordsToSet.length >= 1,
          `dnsRecordsToSet should have at least the A record; got ${block.dnsRecordsToSet.length}`,
        );
        assert(
          block.dnsRecordsToSet[0].type === 'A',
          'first dns record should be A (A/CNAME before TXT)',
        );
      });
    },
  },
  {
    name: 'VERCEL_APEX_IP env override feeds stub default',
    run: async () => {
      // We can't mutate serverEnv after import, so just sanity-check the
      // defaulted value is reachable and matches the expected shape.
      assert(
        serverEnv.VERCEL_APEX_IP && serverEnv.VERCEL_APEX_IP.split('.').length === 4,
        `VERCEL_APEX_IP should be an IPv4; got ${serverEnv.VERCEL_APEX_IP}`,
      );
    },
  },
];

async function main() {
  console.log('running domains smoke scenarios\n');
  for (const s of scenarios) {
    try {
      await s.run();
      results.push({ name: s.name, ok: true });
      console.log(`  ✓ ${s.name}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      results.push({ name: s.name, ok: false, msg });
      console.log(`  ✗ ${s.name}`);
      console.log(`    ${msg}`);
    }
  }
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} scenarios passed`);
  if (failed.length > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('fatal', err);
  process.exit(1);
});
