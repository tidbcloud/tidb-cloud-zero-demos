import { proxySqlRequest } from "../../lib/sql-proxy.mjs";

export default async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405 });
  }

  const response = await proxySqlRequest({
    body: await req.json(),
    fetchImpl: fetch,
    encodeBase64: btoa,
  });

  return new Response(JSON.stringify(response.data), {
    status: response.status,
    headers: { 'Content-Type': 'application/json' },
  });
};

export const config = { path: "/api/sql" };
