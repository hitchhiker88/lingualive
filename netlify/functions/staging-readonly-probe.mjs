// LOCAL DRAFT: review, dependency and staging deployment approval required.
// Read-only pool trial only; independent sessions are not row-lock validation.
export async function trial(pool) {
    let a, b;
    try {
        a = await pool.connect();
        b = await pool.connect();
        const start = Date.now();
        const run = async client => {
            await client.query("BEGIN READ ONLY");
            await client.query("SET LOCAL statement_timeout = '5s'");
            const result = await client.query({ text: "SELECT pg_backend_pid() AS pid, pg_sleep(2)", query_timeout: 7000 });
            return result.rows[0].pid;

        };
        const results = await Promise.allSettled([run(a), run(b)]);
        if (results.some(r => r.status !== "fulfilled")) throw new Error("read-only trial failed");
        const [x, y] = results.map(r => r.value);
        return { distinct: Number.isInteger(x) && Number.isInteger(y) && x !== y, elapsedMs: Date.now() - start };

    } finally {
        try { if (a) a.release(true); } finally { if (b) b.release(true); }

    }
}

// Local draft only. Deployment and runtime DB access require separate approval.
export default async function handler() {
    const now = Date.now();
    if (!allowed(process.env.SITE_ID, now)) {
        console.log("STAGING_READONLY_SKIP");
        return;

    }
    try {
        const { getDatabase } = await import("@netlify/database");
        const result = await trial(getDatabase().pool);
        console.log("STAGING_READONLY_OBSERVED", result);

    } catch {
        throw new Error("STAGING_READONLY_INCONCLUSIVE");

}
}
export const config = { schedule: "35 9 22 12 *" };
export function allowed(site, now) {
    return site === "4db81002-7d04-4245-be9c-fb903c63c86c" && now >= Date.parse("2026-12-22T09:35:00Z") && now < Date.parse("2026-12-22T09:40:00Z");
    
}
