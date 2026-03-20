import { proxySqlRequest } from "../lib/sql-proxy.mjs";

export default async function handler(req, res) {
  // Only allow POST
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const response = await proxySqlRequest({
    body: req.body,
    fetchImpl: fetch,
    encodeBase64: (value) => Buffer.from(value).toString('base64'),
    missingFieldsMessage: 'Missing required fields: host, username, password, query',
  });

  return res.status(response.status).json(response.data);
}
