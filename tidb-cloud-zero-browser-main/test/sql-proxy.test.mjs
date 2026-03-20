import test from "node:test";
import assert from "node:assert/strict";

import {
  buildTidbSqlApiUrl,
  normalizeTidbHost,
  proxySqlRequest,
} from "../lib/sql-proxy.mjs";

const validHost = "gateway01.us-west-2.prod.aws.tidbcloud.com";

test("normalizeTidbHost accepts a TiDB Cloud host", () => {
  assert.equal(normalizeTidbHost(validHost), validHost);
});

for (const invalidHost of [
  "a@169.254.169.254",
  "http://gateway01.us-west-2.prod.aws.tidbcloud.com",
  "gateway01.us-west-2.prod.aws.tidbcloud.com:443",
  "gateway01.us-west-2.prod.aws.tidbcloud.com/path",
  "gateway01.us-west-2.prod.aws.tidbcloud.com?x=1",
  "gateway01.us-west-2.prod.aws.tidbcloud.com ",
  " gateway01.us-west-2.prod.aws.tidbcloud.com",
  ".gateway01.us-west-2.prod.aws.tidbcloud.com",
  "gateway01..us-west-2.prod.aws.tidbcloud.com",
  "gateway01.us-west-2.prod.aws.tidbcloud.com.",
]) {
  test(`normalizeTidbHost rejects ${JSON.stringify(invalidHost)}`, () => {
    assert.throws(() => normalizeTidbHost(invalidHost), /Invalid host/);
  });
}

test("buildTidbSqlApiUrl pins the upstream hostname", () => {
  const upstreamUrl = new URL(buildTidbSqlApiUrl(validHost));
  assert.equal(upstreamUrl.hostname, `http-${validHost}`);
  assert.equal(upstreamUrl.pathname, "/v1beta/sql");
});

test("proxySqlRequest returns 400 and never fetches for invalid hosts", async () => {
  let fetchCalls = 0;

  const response = await proxySqlRequest({
    body: {
      host: "a@169.254.169.254",
      username: "user",
      password: "pass",
      database: "test",
      query: "SELECT 1",
    },
    fetchImpl: async () => {
      fetchCalls += 1;
      throw new Error("fetch should not run");
    },
    encodeBase64: (value) => Buffer.from(value).toString("base64"),
  });

  assert.equal(response.status, 400);
  assert.deepEqual(response.data, { error: "Invalid host" });
  assert.equal(fetchCalls, 0);
});

test("proxySqlRequest forwards valid requests to the pinned upstream URL", async () => {
  const calls = [];

  const response = await proxySqlRequest({
    body: {
      host: validHost,
      username: "user",
      password: "pass",
      database: "appdb",
      query: "SELECT 1",
    },
    fetchImpl: async (url, init) => {
      calls.push({ url, init });
      return {
        status: 200,
        async json() {
          return { rows: [[1]] };
        },
      };
    },
    encodeBase64: (value) => Buffer.from(value).toString("base64"),
  });

  assert.equal(response.status, 200);
  assert.deepEqual(response.data, { rows: [[1]] });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `https://http-${validHost}/v1beta/sql`);
  assert.equal(calls[0].init.headers["TiDB-Database"], "appdb");
});
