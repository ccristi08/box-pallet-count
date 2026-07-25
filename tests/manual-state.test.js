const test = require("node:test");
const assert = require("node:assert/strict");

const {
  addManual,
  addPallet,
  createFreshSession,
  deleteManual,
  deleteManualAndPallets,
  getManualBreakdown,
  getTotals,
  hydrateSession,
  inspectRename,
  mergeManual,
  normalizeProductCode,
  reassignManual,
  renameManual,
  setPalletMode,
  updatePalletBoxes,
  validateSession,
} = require("../manual-state");

function add(session, boxes, mode = "normal", manualId = null) {
  const result = addPallet(session, boxes, mode, manualId);
  assert.equal(result.error, undefined);
  return result;
}

test("fresh sessions start with only Manual #1 and Manual #2 available next", () => {
  const session = createFreshSession();

  assert.equal(session.pallets.length, 0);
  assert.equal(session.manuals.length, 1);
  assert.equal(session.manuals[0].label, "Manual #1");
  assert.equal(session.lastManualId, session.manuals[0].id);
  assert.equal(session.nextManualOrdinal, 2);
  assert.deepEqual(validateSession(session), []);
});

test("old localStorage arrays migrate to ordered normal pallets", () => {
  const session = hydrateSession(["35", "", 0, "42"]);

  assert.deepEqual(getTotals(session), {
    totalPallets: 2,
    totalBoxes: 77,
    palletCounts: [35, 42],
  });
  assert.ok(session.pallets.every((pallet) => pallet.mode === "normal"));
  assert.deepEqual(validateSession(session), []);
});

test("manual pallets select the last category and derive live subtotals", () => {
  let session = createFreshSession();
  const manualId = session.manuals[0].id;
  session = add(session, 84, "manual", manualId).session;
  session = add(session, 45, "manual").session;

  const [breakdown] = getManualBreakdown(session);
  assert.equal(breakdown.palletCount, 2);
  assert.equal(breakdown.boxSubtotal, 129);
  assert.equal(session.lastManualId, manualId);
  assert.deepEqual(validateSession(session), []);
});

test("new categories reuse the smallest available ordinal with a new identity and creation order", () => {
  let session = createFreshSession();
  const second = addManual(session);
  session = second.session;
  assert.equal(second.manual.label, "Manual #2");
  assert.equal(session.nextManualOrdinal, 3);

  const third = addManual(session);
  session = third.session;
  assert.equal(third.manual.label, "Manual #3");
  assert.equal(session.nextManualOrdinal, 4);

  session = deleteManual(session, second.manual.id).session;
  assert.equal(session.nextManualOrdinal, 2);

  const replacement = addManual(session);
  assert.equal(replacement.manual.label, "Manual #2");
  assert.notEqual(replacement.manual.id, second.manual.id);
  assert.ok(replacement.manual.createdOrder > third.manual.createdOrder);
  assert.equal(replacement.session.nextManualOrdinal, 4);
  assert.deepEqual(validateSession(replacement.session), []);
});

test("renamed categories reserve their original ordinal", () => {
  let session = createFreshSession();
  const firstId = session.manuals[0].id;
  session = renameManual(session, firstId, "707032").session;

  const second = addManual(session);

  assert.equal(second.manual.label, "Manual #2");
  assert.equal(second.manual.ordinal, 2);
  assert.equal(second.session.manuals[0].label, "707032");
  assert.equal(second.session.manuals[0].ordinal, 1);
});

test("hydration repairs a stale saved counter without clearing session data", () => {
  const session = hydrateSession({
    version: 2,
    pallets: [{
      id: "pallet-1",
      boxes: 84,
      mode: "manual",
      manualCategoryId: "manual-1",
      createdOrder: 1,
    }],
    manuals: [{
      id: "manual-1",
      label: "707032",
      kind: "productCode",
      ordinal: 1,
      createdOrder: 1,
    }],
    lastManualId: "manual-1",
    nextManualOrdinal: 8,
  });

  assert.equal(session.nextManualOrdinal, 2);
  assert.equal(session.pallets[0].boxes, 84);
  assert.equal(session.pallets[0].manualCategoryId, "manual-1");
  assert.equal(addManual(session).manual.label, "Manual #2");
  assert.deepEqual(validateSession(session), []);
});

test("numeric rename preserves leading zeros and stable category identity", () => {
  let session = createFreshSession();
  const manualId = session.manuals[0].id;
  session = add(session, 18, "manual", manualId).session;
  const originalOrder = session.manuals[0].createdOrder;

  const result = renameManual(session, manualId, " 001234 ");
  session = result.session;

  assert.equal(session.manuals[0].id, manualId);
  assert.equal(session.manuals[0].label, "001234");
  assert.equal(session.manuals[0].kind, "productCode");
  assert.equal(session.manuals[0].createdOrder, originalOrder);
  assert.equal(session.pallets[0].manualCategoryId, manualId);
});

test("product-code validation rejects non-digit input without coercion", () => {
  assert.deepEqual(normalizeProductCode("000001"), { ok: true, code: "000001" });
  ["", " ", "12 34", "-12", "12.4", "1e3", "abc"].forEach((value) => {
    assert.equal(normalizeProductCode(value).ok, false, value);
  });
});

test("duplicate rename is non-mutating until an explicit merge", () => {
  let session = createFreshSession();
  const firstId = session.manuals[0].id;
  session = renameManual(session, firstId, "707032").session;
  const second = addManual(session);
  session = second.session;
  session = add(session, 84, "manual", second.manual.id).session;
  const before = session;

  const inspection = inspectRename(session, second.manual.id, "707032");
  assert.equal(inspection.duplicate.id, firstId);
  const conflict = renameManual(session, second.manual.id, "707032");
  assert.equal(conflict.session, before);
  assert.equal(conflict.conflictId, firstId);

  session = mergeManual(session, second.manual.id, firstId).session;
  assert.equal(session.manuals.length, 1);
  assert.equal(session.manuals[0].id, firstId);
  assert.equal(session.pallets[0].manualCategoryId, firstId);
  assert.equal(session.lastManualId, firstId);
  assert.deepEqual(validateSession(session), []);
});

test("mode toggles preserve boxes and maintain exclusive manual assignment", () => {
  let session = createFreshSession();
  const manualId = session.manuals[0].id;
  session = add(session, 45, "manual", manualId).session;
  const palletId = session.pallets[0].id;

  session = setPalletMode(session, palletId, "normal").session;
  assert.equal(session.pallets[0].boxes, 45);
  assert.equal(session.pallets[0].mode, "normal");
  assert.equal("manualCategoryId" in session.pallets[0], false);

  session = setPalletMode(session, palletId, "manual").session;
  assert.equal(session.pallets[0].boxes, 45);
  assert.equal(session.pallets[0].mode, "manual");
  assert.equal(session.pallets[0].manualCategoryId, manualId);
  assert.deepEqual(validateSession(session), []);
});

test("expanded-style quantity edits update overall and category boxes only", () => {
  let session = createFreshSession();
  const manualId = session.manuals[0].id;
  session = add(session, 45, "manual", manualId).session;
  const palletId = session.pallets[0].id;

  session = updatePalletBoxes(session, palletId, 48).session;

  assert.deepEqual(getTotals(session), {
    totalPallets: 1,
    totalBoxes: 48,
    palletCounts: [48],
  });
  assert.equal(getManualBreakdown(session)[0].boxSubtotal, 48);
});

test("reassign and bulk delete update references and totals atomically", () => {
  let session = createFreshSession();
  const sourceId = session.manuals[0].id;
  const second = addManual(session);
  session = second.session;
  const targetId = second.manual.id;
  session = add(session, 20, "manual", sourceId).session;
  session = add(session, 30, "manual", sourceId).session;
  session = add(session, 40, "manual", targetId).session;

  session = reassignManual(session, sourceId, targetId).session;
  assert.equal(session.manuals.length, 1);
  assert.ok(session.pallets.every((pallet) => pallet.manualCategoryId === targetId));
  assert.equal(getManualBreakdown(session)[0].boxSubtotal, 90);

  session = deleteManualAndPallets(session, targetId).session;
  assert.deepEqual(getTotals(session), {
    totalPallets: 0,
    totalBoxes: 0,
    palletCounts: [],
  });
  assert.equal(session.manuals.length, 0);
  assert.equal(session.lastManualId, null);
  assert.deepEqual(validateSession(session), []);
});

test("acceptance data reconciles mixed pallets and category totals", () => {
  let session = createFreshSession();
  const firstId = session.manuals[0].id;
  session = renameManual(session, firstId, "707032").session;
  const second = addManual(session);
  session = second.session;
  session = renameManual(session, second.manual.id, "101049").session;

  session = add(session, 35).session;
  session = add(session, 35).session;
  session = add(session, 84, "manual", firstId).session;
  session = add(session, 84, "manual", firstId).session;
  session = add(session, 45, "manual", firstId).session;
  session = add(session, 17, "manual", second.manual.id).session;

  assert.deepEqual(getTotals(session), {
    totalPallets: 6,
    totalBoxes: 300,
    palletCounts: [35, 35, 84, 84, 45, 17],
  });
  const breakdown = getManualBreakdown(session);
  assert.deepEqual(
    breakdown.map(({ label, palletCount, boxSubtotal }) => ({ label, palletCount, boxSubtotal })),
    [
      { label: "707032", palletCount: 3, boxSubtotal: 213 },
      { label: "101049", palletCount: 1, boxSubtotal: 17 },
    ],
  );
  assert.deepEqual(validateSession(session), []);
});

test("successful reset semantics discard every prior manual value", () => {
  let session = createFreshSession();
  const firstId = session.manuals[0].id;
  session = renameManual(session, firstId, "001234").session;
  session = add(session, 50, "manual", firstId).session;

  const reset = createFreshSession();
  assert.equal(reset.pallets.length, 0);
  assert.equal(reset.manuals.length, 1);
  assert.equal(reset.manuals[0].label, "Manual #1");
  assert.notEqual(reset.manuals[0].id, firstId);
  assert.equal(reset.lastManualId, reset.manuals[0].id);
  assert.equal(reset.nextManualOrdinal, 2);
});
