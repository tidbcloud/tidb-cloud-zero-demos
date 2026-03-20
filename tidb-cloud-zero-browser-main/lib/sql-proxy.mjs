const DNS_HOST_RE = /^[a-z0-9.-]+$/;
const INVALID_HOST_CHARS_RE = /[:/?#@%\s]/;

function invalidHost(message = "Invalid host") {
  const error = new Error(message);
  error.code = "INVALID_HOST";
  return error;
}

export function normalizeTidbHost(host) {
  if (typeof host !== "string" || host.length === 0) {
    throw invalidHost();
  }

  if (host !== host.trim() || INVALID_HOST_CHARS_RE.test(host)) {
    throw invalidHost();
  }

  const normalizedHost = host.toLowerCase();
  if (
    !DNS_HOST_RE.test(normalizedHost) ||
    normalizedHost.startsWith(".") ||
    normalizedHost.endsWith(".") ||
    normalizedHost.includes("..") ||
    !normalizedHost.endsWith(".tidbcloud.com")
  ) {
    throw invalidHost();
  }

  for (const label of normalizedHost.split(".")) {
    if (
      label.length === 0 ||
      label.length > 63 ||
      label.startsWith("-") ||
      label.endsWith("-")
    ) {
      throw invalidHost();
    }
  }

  return normalizedHost;
}

export function buildTidbSqlApiUrl(host) {
  const normalizedHost = normalizeTidbHost(host);
  const upstreamUrl = new URL(`https://http-${normalizedHost}/v1beta/sql`);

  if (upstreamUrl.hostname !== `http-${normalizedHost}`) {
    throw invalidHost();
  }

  return upstreamUrl.toString();
}

export async function proxySqlRequest({
  body,
  fetchImpl,
  encodeBase64,
  missingFieldsMessage,
}) {
  const { host, username, password, database, query } = body ?? {};

  if (!host || !username || !password || !query) {
    return {
      status: 400,
      data: { error: missingFieldsMessage ?? "Missing required fields" },
    };
  }

  let apiUrl;
  try {
    apiUrl = buildTidbSqlApiUrl(host);
  } catch (error) {
    return { status: 400, data: { error: error.message } };
  }

  const auth = encodeBase64(`${username}:${password}`);

  try {
    const upstream = await fetchImpl(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Basic ${auth}`,
        "TiDB-Database": database || "test",
      },
      body: JSON.stringify({ query }),
    });

    const data = await upstream.json();
    return { status: upstream.status, data };
  } catch (error) {
    return { status: 502, data: { error: error.message } };
  }
}
