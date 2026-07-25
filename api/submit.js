const TIME_ZONE = "America/Chicago";
const MIN_BOXES = 1;
const MAX_BOXES = 300;
const MAX_PALLETS = 30;

function sendJson(response, statusCode, payload) {
  response.status(statusCode).json(payload);
}

function validatePallets(values) {
  if (!Array.isArray(values) || values.length === 0) {
    return { error: "Enter at least one pallet before submitting." };
  }
  if (values.length > MAX_PALLETS) {
    return { error: `A truck cannot contain more than ${MAX_PALLETS} pallets.` };
  }

  const pallets = values.map((value) => Number(value));
  if (
    pallets.some(
      (value) => !Number.isInteger(value) || value < MIN_BOXES || value > MAX_BOXES,
    )
  ) {
    return { error: `Each pallet must contain ${MIN_BOXES} to ${MAX_BOXES} boxes.` };
  }
  return { pallets };
}

function getCentralTimeParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    weekday: "long",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(date);

  const lookup = Object.fromEntries(parts.map((part) => [part.type, part.value]));

  return {
    date: `${lookup.month}/${lookup.day}/${lookup.year}`,
    day: lookup.weekday,
    finishTime: `${lookup.hour}:${lookup.minute} ${lookup.dayPeriod}`,
  };
}

function buildTruckRow(pallets) {
  const totalBoxes = pallets.reduce((sum, value) => sum + value, 0);
  const centralTime = getCentralTimeParts();

  return {
    date: centralTime.date,
    day: centralTime.day,
    finishTime: centralTime.finishTime,
    totalBoxes,
    palletCount: pallets.length,
    palletCounts: pallets.join(", "),
  };
}

function getMissingAirtableSettings() {
  return [
    ["AIRTABLE_API_KEY", process.env.AIRTABLE_API_KEY],
    ["AIRTABLE_BASE_ID", process.env.AIRTABLE_BASE_ID],
    ["AIRTABLE_TABLE_NAME", process.env.AIRTABLE_TABLE_NAME],
  ]
    .filter(([, value]) => !value)
    .map(([key]) => key);
}

async function submitToAirtable(row) {
  const missingSettings = getMissingAirtableSettings();
  if (missingSettings.length > 0) {
    const error = new Error(`Airtable is not configured yet. Missing: ${missingSettings.join(", ")}.`);
    error.isSetupError = true;
    throw error;
  }

  const baseId = encodeURIComponent(process.env.AIRTABLE_BASE_ID);
  const tableName = encodeURIComponent(process.env.AIRTABLE_TABLE_NAME);
  const airtableUrl = `https://api.airtable.com/v0/${baseId}/${tableName}`;

  const response = await fetch(airtableUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.AIRTABLE_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      typecast: true,
      fields: {
        Date: row.date,
        Day: row.day,
        "Finish Time": row.finishTime,
        "Total Boxes": row.totalBoxes,
        "Pallet Count": row.palletCount,
        "Pallet Counts": row.palletCounts,
      },
    }),
  });
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    const airtableMessage = payload.error?.message || payload.error?.type || `Airtable returned ${response.status}.`;
    throw new Error(`Could not save to Airtable. ${airtableMessage}`);
  }
}

module.exports = async function handler(request, response) {
  if (request.method !== "POST") {
    sendJson(response, 405, { ok: false, message: "Method not allowed." });
    return;
  }

  try {
    const validation = validatePallets(request.body?.pallets);
    if (validation.error) {
      sendJson(response, 400, { ok: false, message: validation.error });
      return;
    }

    const { pallets } = validation;
    const row = buildTruckRow(pallets);
    await submitToAirtable(row);
    sendJson(response, 200, { ok: true, row });
  } catch (error) {
    const message = error.message || "The load could not be submitted.";
    const statusCode = error.isSetupError ? 503 : 500;
    sendJson(response, statusCode, { ok: false, message });
  }
};
