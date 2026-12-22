import { getStore } from '@netlify/blobs';
import { randomUUID } from 'node:crypto';

export default async () => {
    const now = Date.now();
    if (now < Date.parse('2026-12-22T08:50:00Z') || now > Date.parse('2026-12-22T08:55:00Z')) return;
    const store = getStore({ name: 'staging-cas-probe', consistency: 'strong' });
    const key = randomUUID();
    const check = (ok, label) => { if (!ok) throw new Error(label); };
    const single = (rows) => rows.every(x => x.status === 'fulfilled' && typeof x.value.modified === 'boolean') && rows.filter(x => x.value.modified).length === 1;
    try {
        const initial = await Promise.allSettled(Array.from({ length: 8 }, (_, i) => store.setJSON(key, { phase: 0, i }, { onlyIfNew: true })));
        check(single(initial), 'onlyIfNew');
        const before = await store.getWithMetadata(key, { type: 'json', consistency: 'strong' });
        check(before && typeof before.etag === 'string' && before.data.phase === 0, 'initial read');
        const updates = await Promise.allSettled(Array.from({ length: 8 }, (_, i) => store.setJSON(key, { phase: 1, i }, { onlyIfMatch: before.etag })));
        check(single(updates), 'onlyIfMatch');
        const after = await store.getWithMetadata(key, { type: 'json', consistency: 'strong' });
        check(after && after.data.phase === 1 && after.etag !== before.etag, 'updated read');
        const stale = await store.setJSON(key, { phase: 2 }, { onlyIfMatch: before.etag });
        check(stale && stale.modified === false, 'stale write');
        const final = await store.getWithMetadata(key, { type: 'json', consistency: 'strong' });
        check(final && final.etag === after.etag && final.data.phase === 1, 'final read');

    } finally {
        await store.delete(key);

    }
    console.log('STAGING_CAS_PROBE PASS');

}

export const config = { schedule: '50 8 22 12 *' };
