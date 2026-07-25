const test = require("node:test");
const assert = require("node:assert/strict");

const handler = require("../api/submit");

test("Airtable receives only the existing standard fields for pallet totals", async (context) => {
  const originalFetch = global.fetch;
  const originalEnv = {
    AIRTABLE_API_KEY: process.env.AIRTABLE_API_KEY,
    AIRTABLE_BASE_ID: process.env.AIRTABLE_BASE_ID,
    AIRTABLE_TABLE_NAME: process.env.AIRTABLE_TABLE_NAME,
  };
  context.after(() => {
    global.fetch = originalFetch;
    Object.entries(originalEnv).forEach(([key, value]) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  });

  process.env.AIRTABLE_API_KEY = "test-key";
  process.env.AIRTABLE_BASE_ID = "app-test";
  process.env.AIRTABLE_TABLE_NAME = "Truck Loads";

  let airtableRequest;
  global.fetch = async (url, options) => {
    airtableRequest = { url, options };
    return {
      ok: true,
      json: async () => ({}),
    };
  };

  let statusCode;
  let responsePayload;
  const response = {
    status(value) {
      statusCode = value;
      return this;
    },
    json(value) {
      responsePayload = value;
    },
  };

  await handler({
    method: "POST",
    body: {
      pallets: [35, 35, 84, 84, 45, 17],
      manuals: [{ id: "manual-1", label: "001234" }],
      lastManualId: "manual-1",
    },
  }, response);

  assert.equal(statusCode, 200);
  assert.equal(responsePayload.ok, true);
  assert.equal(responsePayload.row.totalBoxes, 300);
  assert.equal(responsePayload.row.palletCount, 6);
  assert.equal(responsePayload.row.palletCounts, "35, 35, 84, 84, 45, 17");

  const airtableBody = JSON.parse(airtableRequest.options.body);
  assert.deepEqual(Object.keys(airtableBody.fields).sort(), [
    "Date",
    "Day",
    "Finish Time",
    "Pallet Count",
    "Pallet Counts",
    "Total Boxes",
  ].sort());
});

test("invalid or empty pallet payloads are rejected before Airtable", async () => {
  let fetchCalled = false;
  const originalFetch = global.fetch;
  global.fetch = async () => {
    fetchCalled = true;
  };

  let statusCode;
  let responsePayload;
  const response = {
    status(value) {
      statusCode = value;
      return this;
    },
    json(value) {
      responsePayload = value;
    },
  };

  try {
    await handler({ method: "POST", body: { pallets: [0, -1, "bad"] } }, response);
    assert.equal(statusCode, 400);
    assert.equal(responsePayload.ok, false);
    assert.equal(fetchCalled, false);
  } finally {
    global.fetch = originalFetch;
  }
});

test("counts above 300 and trucks above 30 pallets are rejected", async () => {
  let fetchCalled = false;
  const originalFetch = global.fetch;
  global.fetch = async () => {
    fetchCalled = true;
  };

  function createResponse() {
    return {
      statusCode: null,
      payload: null,
      status(value) {
        this.statusCode = value;
        return this;
      },
      json(value) {
        this.payload = value;
      },
    };
  }

  try {
    const invalidCountResponse = createResponse();
    await handler(
      { method: "POST", body: { pallets: [42, 301] } },
      invalidCountResponse,
    );
    assert.equal(invalidCountResponse.statusCode, 400);
    assert.match(invalidCountResponse.payload.message, /1 to 300/);

    const tooManyResponse = createResponse();
    await handler(
      { method: "POST", body: { pallets: Array.from({ length: 31 }, () => 42) } },
      tooManyResponse,
    );
    assert.equal(tooManyResponse.statusCode, 400);
    assert.match(tooManyResponse.payload.message, /30 pallets/);
    assert.equal(fetchCalled, false);
  } finally {
    global.fetch = originalFetch;
  }
});
