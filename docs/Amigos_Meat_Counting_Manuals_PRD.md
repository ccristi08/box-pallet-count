# Counting Manuals

**Product Requirements Document**

**Amigos Meat Box Pallet Count App**

| Document detail | Value |
| --- | --- |
| Branch | `feature/mobile-interface` |
| Status | Integrated and implemented; physical-device QA pending |
| Audience | Codex and application maintainers |
| Document version | 1.0 |
| Prepared | July 23, 2026 |

> **Product decision:** Manual categories are session-scoped helper data. They support counting and Telnet entry during one truck, but they never change the Airtable record structure and are discarded after a successful submission.

> **Integration note:** This document is implemented together with
> `mobile-interface-prd.md`. Where the documents conflict, the newer mobile workflow
> takes precedence: Submit requires a final-total confirmation, all pallets share the
> 30-pallet limit, and available default Manual numbers may be reused.

## Purpose and executive summary

This PRD defines the Counting Manuals feature for the Amigos Meat Box Pallet Count App. The feature lets a loader identify a pallet that cannot be scanned, assign it to a temporary manual product category, enter its box count, and view a live breakdown by manual product. The standard pallet count, box total, pallet-count sequence, and Airtable submission remain the system of record.

A manual category begins with a generated label such as Manual #1. The loader may rename that category to a numeric product code. Renaming affects every pallet assigned to the category. Additional categories are created only through Add new manual. Duplicate product codes cannot coexist, and the app offers a merge flow when a duplicate is entered.

The implementation must preserve the existing normal-pallet workflow. Manual metadata
is visible and editable only during the active count. After the loader confirms the
final saved totals, submission sends the existing Airtable payload, shows a brief
success confirmation, clears all count and manual state, and starts a fresh truck.

### Document authority and implementation assumptions

- This PRD is the behavioral source of truth for Counting Manuals behavior on
  `feature/mobile-interface`, subject to the integrated-feature decisions in the
  mobile PRD.
- The application source was not included with the project reference files. Codex must first map the current pallet-entry state, totals, submit handler, Airtable payload builder, and reset routine before modifying code.
- Existing validation and formatting rules for normal pallet quantities, date, day, finish time, reconcile data, and Airtable field names remain authoritative unless this PRD explicitly changes them.
- Manual categories may follow the existing active-session persistence mechanism, if one exists, but they must never become a global or cross-submission manual catalog.
- There is no post-submission revision workflow in scope.

## Goals, success measures, and non-goals

### Goals

- Let loaders enter non-scannable pallets without disrupting the existing scanned-pallet workflow.
- Group manual pallets by a temporary product identity during the active truck count.
- Show manual box and pallet subtotals that help the loader enter product totals in the Telnet Handheld.
- Make category creation, renaming, merging, reassignment, deletion, and quantity correction safe and understandable.
- Keep the final Airtable record fully compatible with the current schema and downstream processes.
- Reset all temporary helper data after successful submission so the next truck begins cleanly.

### Success measures

- A loader can record the first manual pallet with one checkbox action, one quantity entry, and the existing pallet-save action.
- A repeated manual pallet automatically selects the last manual category used, reducing unnecessary choices.
- Displayed totals always reconcile to the underlying pallet entries after every add, edit, toggle, merge, reassign, or delete action.
- The Airtable payload produced with manual pallets is indistinguishable in shape from the current payload.
- No manual labels, product codes, or subtotals remain after a successful submit and reset.

### Non-goals

- Creating a persistent product master or saved manual list.
- Adding manual product fields to Airtable.
- Changing the Telnet Handheld or integrating directly with it.
- Supporting more than one manual product on a single pallet.
- Supporting a pallet that is both normal and manual at the same time.
- Adding combined totals for all manual pallets or all manual boxes.
- Adding post-submission edits, revisions, or audit versions.
- Changing historical Airtable records.

## Scope

| **In scope** | **Out of scope** |
| --- | --- |
| Manual checkbox and conditional selector during pallet entry | Changes to the normal scanning mechanism |
| Session-only Manual #n categories and numeric renaming | Cross-truck or cross-user manual catalogs |
| Live manual subtotals by boxes and pallets | Combined manual totals or new Airtable columns |
| Merge, reassign, delete, edit, and mode-toggle behaviors | Post-submit correction or revision workflow |
| Existing Airtable payload and clean reset after success | Direct Telnet integration |

## Users and terminology

**Loader** The primary user who records pallets and uses the manual breakdown to enter product totals into the Telnet Handheld.

**Normal pallet** A scannable pallet handled by the current scan-and-count workflow.

**Manual pallet** A non-scannable pallet that has one manual category and a manually entered box quantity.

**Manual category** A temporary, session-scoped identity such as Manual #1 or product code 707032. It is not submitted to Airtable.

**Default manual label** A generated label in the form Manual #n. It remains unchanged until the loader explicitly renames it.

**Manual breakdown** The live list of manual categories with per-category pallet count, box subtotal, and expandable pallet quantities.

**Active session** The count for one truck, beginning with an empty count and ending only after a successful Airtable submission and reset.

## Core product rules

**RULE-01** Every pallet is exactly one mode: normal or manual.

**RULE-02** A manual pallet is assigned to exactly one manual category.

**RULE-03** The first session category is Manual #1.

**RULE-04** Additional categories are created only when the loader chooses Add new manual.

**RULE-05** A category rename changes the displayed identity of every pallet assigned to that category.

**RULE-06** Product codes are stored as digit strings so leading zeros are preserved.

**RULE-07** Two categories cannot have the same numeric product code.

**RULE-08** Manual categories appear in their creation order. Renaming does not reorder them.

**RULE-09** Manual subtotals are derived from pallet entries and are never authoritative stored totals.

**RULE-10** The Airtable submission contains standard count data only.

## Primary user flows

### Record a normal pallet

1. The loader follows the existing scanning flow.
1. The loader enters or confirms the pallet box quantity using the current control.
1. The app saves a normal pallet entry and updates Total Boxes, Pallet Count, and Pallet Counts.
1. No manual category is attached, and the manual breakdown does not change.

### Record the first manual pallet

1. The loader checks Manual.
1. The scan-dependent control is bypassed or hidden according to the existing screen layout.
1. The manual selector appears with Manual #1 selected.
1. The loader enters the box quantity and saves the pallet.
1. The app records a manual pallet linked to Manual #1, sets Manual #1 as the last used category, updates overall totals, and updates the Manual #1 breakdown row.

### Record another pallet for the same manual

1. The loader checks Manual for the next pallet.
1. The app automatically selects the last manual category used on a saved manual pallet.
1. The loader may accept the selection or choose another category.
1. Saving the pallet updates the selected category subtotal and makes that category the last used category.

### Add a new manual category

1. From the manual selector, the loader chooses Add new manual.
1. The app creates the next session ordinal, such as Manual #2.
1. The new category is selected for the current pallet immediately.
1. The new category becomes the fallback selection for the next time Manual is checked.
1. The loader may keep the default label or rename it to a numeric product code.

> **Ordinal rule:** Use the smallest currently available positive Manual number. A
> renamed or deleted Manual #n makes that number available again, while stable IDs and
> creation order keep categories distinct.

## Primary user flows, continued

### Rename a manual category

1. The loader chooses Rename for the selected category during pallet entry or from the breakdown row.
1. The app accepts digits only and preserves the value as a string.
1. If the code is unique, the app shows a confirmation that includes the old label, new code, and number of affected pallet entries.
1. Confirming updates the category label while preserving its stable category ID and creation position.
1. Every linked pallet immediately displays the new code because pallet entries reference the stable category ID.

```text
Rename Manual #1 to 707032?
This will update 3 manual pallet entries.
[Cancel]  [Rename]
```

### Handle a duplicate product code

1. If the entered code already belongs to another category, the app does not rename immediately.
1. The app offers Merge with [existing code] or Enter another number.
1. Enter another number closes the conflict prompt, preserves all data, and returns focus to the rename field.
1. Merge reassigns every pallet from the source category to the existing target category, removes the source category, recomputes subtotals, and selects the target category.
1. The target category keeps its original creation position. The removed source row disappears.

```text
707032 already exists.
[Merge with 707032]  [Enter another number]
```

### Change pallet mode before submission

- Manual to normal: unchecking Manual hides the selector, removes the pallet's manual-category link, and preserves its box quantity.
- Normal to manual: checking Manual shows the selector and automatically selects the last valid manual category.
- If no manual category exists, the app creates the next default category and selects it.
- Each mode change recomputes overall totals and manual subtotals immediately.

## Editing and deletion flows

### Edit from the manual breakdown

1. The loader opens a manual breakdown row.
1. The app displays each contributing pallet in original pallet order as a reviewable
   count.
1. Tapping any count starts one edit draft for the category and exposes all contributing
   quantities with the same numeric rules as the main entry control.
1. Every valid draft quantity updates Total Boxes and the category box subtotal live;
   pallet counts remain unchanged and saved pallet data is not mutated.
1. **Save changes** validates and commits every changed quantity atomically.
1. **Cancel** discards every category draft and restores the saved totals.
1. The expansion remains open after Save or Cancel so the loader can verify the result.
1. An unfinished Manual edit persists across refresh and must be saved or cancelled
   before collapse, another edit, a new-pallet save, category mutation, or submission.

### Delete an unused manual category

If no pallet references the category, Delete manual asks for confirmation and then
removes only that category. The app then selects the most recently used surviving
category. If no category survives, the next time manual mode is requested the app
creates the next default category.

### Delete a manual category that has pallets

1. The app shows the category label and affected pallet count.
1. The loader chooses Reassign all pallets, Delete all pallet entries, or Cancel.
1. Reassign all pallets requires a different target category, reassigns every affected pallet in one action, deletes the source category, and recomputes subtotals.
1. Delete all pallet entries deletes the affected pallet entries and the category in one confirmed action, then recomputes overall totals, pallet order, Pallet Counts, and manual subtotals.
1. Cancel closes the prompt without changing state.

```text
Manual #2 is used by 3 pallets.
[Reassign all pallets]  [Delete all 3 pallet entries]  [Cancel]
```

### Submit the truck count

1. The totals and manual breakdown remain visible on the counting screen. There is no separate review screen.
1. The loader presses Submit.
1. The app validates the count and shows the mobile workflow's final saved pallet and
   box totals for confirmation.
1. After confirmation, the app disables duplicate submit actions and sends the
   standard Airtable payload.
1. On success, the app shows a brief confirmation message and performs a full session reset.
1. On failure, the app shows an actionable error, re-enables Submit, and preserves every pallet and manual category for retry.

## UI and interaction requirements

### Pallet entry area

**UI-01** Add a clearly labeled Manual checkbox to the pallet entry control.

**UI-02** The checkbox is off by default in a fresh session and after each saved pallet unless the existing app intentionally retains entry-mode controls. In all cases, checking it must select the current last-used manual.

**UI-03** When Manual is off, preserve the existing scan and quantity interface.

**UI-04** When Manual is on, show the manual selector and quantity input. Hide or bypass any control that would otherwise require a scan.

**UI-05** The selector lists categories in creation order and exposes Add new manual.

**UI-06** Creating a category switches the current pallet to that category immediately.

**UI-07** Unchecking Manual hides the selector without clearing the entered quantity.

**UI-08** Renaming and deleting must be available during pallet entry and from the matching breakdown row.

### Live totals and manual breakdown

**UI-09** Keep Total Pallets and Total Boxes visible using the app's current placement and formatting.

**UI-10** Show a Manual breakdown section during the active count. Do not show a combined manual total.

**UI-11** Each category row shows its current label, pallet subtotal, and box subtotal.

**UI-12** Rows appear in category creation order and do not reorder after renaming.

**UI-13** Each row is expandable. Expansion is review-only until a contributing count
is tapped; that tap starts a grouped edit with shared **Save changes** and **Cancel**
actions.

**UI-14** A category with zero assigned pallets may remain visible so it can be selected, renamed, or deleted.

**UI-15** During grouped editing, Total Boxes and the category box subtotal preview
every valid draft replacement. Total Pallets and the category pallet count do not
change.

**UI-16** Keep the live totals, focused Manual quantity, **Save changes**, and
**Cancel** visible and usable in the reduced mobile keyboard viewport.

```text
Total pallets: 8
Total boxes: 331

Manual breakdown
707032     3 pallets     252 boxes
  Pallet 3: 84   Pallet 4: 84   Pallet 5: 84
101049     2 pallets      50 boxes
  Pallet 7: 25   Pallet 8: 25
```

### Dialogs, feedback, and accessibility

- Use explicit action labels such as Rename, Merge, Reassign all pallets, and Delete all pallet entries. Avoid a generic OK label for destructive or bulk actions.
- Show the number of affected pallets before rename, merge, reassignment, or bulk deletion.
- Return keyboard focus to the initiating control after Cancel or to the next logical field after success.
- Associate the Manual checkbox, selector, quantity input, and validation messages with accessible labels.
- Expose expanded and collapsed state for breakdown rows and ensure all actions are keyboard reachable.
- Use text and iconography together for errors and confirmations so meaning does not depend on color.

## Functional requirements

### Session and category management

**FR-001** Initialize every fresh truck session with one category whose stable ID is unique, ordinal is 1, and display label is Manual #1.

**FR-002** Track nextManualOrdinal as the smallest currently available positive
Manual number. It starts at 2 in a fresh session.

**FR-003** Add new manual creates Manual #[nextManualOrdinal], recalculates the next
available number, selects the new category, and sets it as the manual fallback.

**FR-004** Do not read or write a global saved-manual list.

**FR-005** Keep category order based on the immutable createdOrder field.

### Pallet entry behavior

**FR-006** Store each pallet as an individual entry because the final submission preserves the ordered Pallet Counts sequence.

**FR-007** A normal entry has no manualCategoryId.

**FR-008** A manual entry requires one valid manualCategoryId.

**FR-009** Checking Manual selects lastManualId when it references a surviving category.

**FR-010** Saving a manual pallet sets lastManualId to its selected category.

**FR-011** Changing a manual pallet to normal removes manualCategoryId and preserves boxes.

**FR-012** Changing a normal pallet to manual assigns the valid lastManualId or creates a default category if none exists.

### Rename and merge behavior

**FR-013** Accept a rename only after trimming whitespace and confirming that the remaining value contains one or more ASCII digits and no other characters.

**FR-014** Preserve product codes as strings, including leading zeros.

**FR-015** A unique rename requires confirmation and updates the category label without changing its stable ID.

**FR-016** A duplicate rename presents Merge or Enter another number and does not change state until the loader chooses an action.

**FR-017** Merge reassigns all source pallets to the target, removes the source category, keeps the target's createdOrder, sets lastManualId to the target, and recalculates derived values.

### Edit, reassign, and delete behavior

**FR-018** Expanded breakdown rows expose individual pallet quantities in review mode;
tapping one starts a single persisted edit draft containing all pallets in that
category.

**FR-018A** Valid Manual drafts replace their saved values in the live overall and
category box totals. Invalid drafts retain the corresponding saved value in both
previews and block grouped saving.

**FR-018B** Save commits all grouped quantity changes atomically. Cancel discards all
draft values. Both actions leave the category expanded.

**FR-018C** Only one Manual category edit may exist. Collapse, competing edits,
new-pallet saves, category mutations, and Submit are blocked until it is saved or
cancelled. Clear truck remains available through its existing confirmation.

**FR-019** Reassign all moves every source pallet to one different target category in one atomic state update.

**FR-020** Bulk delete removes all source pallets and the source category in one confirmed atomic state update.

**FR-021** Deleting an unused category removes only the category.

**FR-022** No pallet may reference a deleted category after any operation.

## State and data model

Use stable IDs for category and pallet identity. Display labels are mutable, so pallet entries must reference manualCategoryId rather than copying a label. The exact TypeScript or framework syntax may differ, but the following logical model is required.

| **Entity / field** | **Type** | **Required behavior** |
| --- | --- | --- |
| CountSession.pallets | PalletEntry[] | Ordered source of truth for Pallet Count, Total Boxes, and Pallet Counts. |
| CountSession.manuals | ManualCategory[] | Session-scoped categories ordered by createdOrder. |
| CountSession.lastManualId | string or null | Fallback selection when Manual is checked. |
| CountSession.nextManualOrdinal | positive integer | Smallest available positive number for a new Manual #n label. |
| PalletEntry.id | stable string | Unique identity for editing and deletion. |
| PalletEntry.boxes | positive integer | Contributes to overall and manual totals. |
| PalletEntry.mode | normal \| manual | Mutually exclusive pallet mode. |
| PalletEntry.manualCategoryId | string or absent | Required only when mode is manual. |
| PalletEntry.createdOrder | integer | Preserves the Pallet Counts sequence. |
| ManualCategory.id | stable string | Reference target that survives rename. |
| ManualCategory.label | string | Manual #n or a numeric product code. |
| ManualCategory.kind | default \| productCode | Supports validation and presentation. |
| ManualCategory.ordinal | positive integer | Original Manual #n number, retained after rename. |
| ManualCategory.createdOrder | integer | Controls breakdown order. |

### Required invariants

- Every pallet ID and category ID is unique within the session.
- Every boxes value is a valid positive integer under the app's existing quantity rules.
- A normal pallet has no manualCategoryId.
- A manual pallet has a manualCategoryId that resolves to a current category.
- No two productCode categories have the same exact digit string.
- nextManualOrdinal is the smallest positive ordinal not used by a current category.
- Manual breakdown totals are derived from current pallet entries, not incrementally maintained counters.
- The sum of all manual category pallet counts equals the number of pallets whose mode is manual.
- The sum of all manual category box subtotals equals the boxes on manual pallets.

### Derived selectors

```text
totalPallets = pallets.length
totalBoxes = sum(pallet.boxes for each pallet)
palletCounts = pallets ordered by createdOrder, mapped to boxes
manualPallets(categoryId) = manual pallets matching categoryId
manualPalletCount(categoryId) = manualPallets(categoryId).length
manualBoxSubtotal(categoryId) = sum(manualPallets(categoryId).boxes)
```

> **Implementation preference:** Use reducer-style or transactional state updates for merge, reassign, bulk delete, and reset. Each action should produce one coherent next state so totals and references cannot be observed halfway through a bulk operation.

## Validation and error handling

| **Input or action** | **Validation** | **User-facing result** |
| --- | --- | --- |
| Box quantity | Reuse the existing pallet quantity rules. At minimum, require a positive whole number. | Inline error; do not save or submit invalid data. |
| Manual product code | Trim whitespace; require one or more digits only; preserve the resulting string. | Inline message: Enter numbers only. |
| Duplicate product code | Compare exact normalized digit strings against other productCode categories. | Offer Merge or Enter another number. |
| Manual pallet without category | Block save if no valid category resolves after fallback creation. | Show an actionable category error. |
| Delete category with pallets | Require explicit Reassign all, Delete all pallet entries, or Cancel. | Show affected pallet count before mutation. |
| Reassign target | Target must exist and differ from the source. | Keep prompt open until a valid target is chosen. |
| Submit while request is pending | Allow only one in-flight request. | Disable Submit and show progress. |
| Airtable failure | Treat any rejected or unsuccessful response as failure. | Preserve state, re-enable Submit, and offer retry. |

### Normalization rules

- Product codes are compared after surrounding whitespace is removed.
- Do not parse product codes as numbers. Parsing would remove leading zeros and can introduce numeric-size limits.
- Reject spaces inside a product code, signs, decimals, commas, letters, and scientific notation.
- Default labels such as Manual #1 are generated by the app and are not accepted through the numeric rename field.
- Category label comparison for duplicates applies to numeric product-code categories. Default labels are unique by ordinal.

### Submission failure safety

- Never clear the session before Airtable confirms success.
- Never discard manual metadata on a failed request.
- Prevent double submission while the first request is unresolved.
- Use the existing app's idempotency or duplicate-prevention mechanism if available.
- Log technical failure details through the current app mechanism while showing a concise message to the loader.

## Airtable submission behavior

Counting Manuals must not change the Airtable schema or record shape. The submit handler derives the same values from the ordered pallet list regardless of whether a pallet was normal or manual. Manual labels, category IDs, category subtotals, lastManualId, and nextManualOrdinal are excluded.

### Expected record shape

```text
Date: 07/17/2026
Day: Friday
Finish Time: 10:49 AM
Total Boxes: 331
Pallet Count: 10
Pallet Counts: 35, 35, 35, 42, 42, 42, 25, 25, 25, 25
Reconcile:
```

**SUB-01** Date, Day, Finish Time, and Reconcile follow the existing implementation.

**SUB-02** Total Boxes equals the sum of boxes across all normal and manual pallets.

**SUB-03** Pallet Count equals the total number of pallet entries.

**SUB-04** Pallet Counts preserves all pallet quantities in the existing display and submission order.

**SUB-05** Manual metadata is never serialized into the Airtable payload.

**SUB-06** Pressing Submit runs current validation and opens the mobile workflow's
final-total confirmation. Confirming sends the request; no separate review page is
added.

**SUB-07** Show a brief success confirmation only after Airtable confirms the record was created.

## Reset behavior after successful submission

1. Clear all pallet entries and any current entry draft.
1. Clear all prior manual categories and product-code labels.
1. Create a new Manual #1 category with a new stable ID.
1. Set lastManualId to the new Manual #1 ID.
1. Set nextManualOrdinal to 2.
1. Return the pallet entry control to its normal fresh-session state with Manual unchecked.
1. Reset totals, expanded breakdown state, validation errors, dialogs, pending flags, and transient notifications according to existing app behavior.
1. Keep only application-level configuration that already survives between trucks. Do not retain any truck-specific manual data.

> **Reset gate:** Run reset only on confirmed success. A timeout, network error, rejected Airtable request, or unknown response must leave the active session intact.

## Edge cases and required outcomes

| **Scenario** | **Required outcome** |
| --- | --- |
| Manual #1 is renamed after three pallets use it. | All three pallets display the new code through their shared category reference; totals do not change. |
| A renamed category is used on the next pallet. | Checking Manual selects that same category if it was last used. |
| A new category is added while editing the current pallet. | The new category becomes the current selection and lastManualId immediately. |
| Loader enters an existing product code. | No state changes until Merge or Enter another number is selected. |
| Source category is merged into an earlier target. | Target keeps its original list position; source row is removed; pallets and boxes combine. |
| Source category is merged into a later target. | Target keeps its original list position; source row is removed; pallets and boxes combine. |
| Last-used category is deleted. | Use the most recently used surviving category if determinable; otherwise use the earliest surviving category. If none survives, create on the next manual request. |
| Manual is unchecked after quantity entry. | Quantity remains; category assignment is removed; manual subtotal decreases accordingly. |
| Normal pallet is changed to manual. | Quantity remains; valid last manual category is assigned. |
| Expanded quantity edit changes 45 to 48. | Total Boxes and that category's box subtotal each increase by 3; pallet counts do not change. |
| All pallets for a category are bulk deleted. | Those pallets and the category disappear; pallet order and all totals are recomputed. |
| A category has zero pallets. | It may remain as a selectable 0-pallet row until deleted or used. |
| Product code is 001234. | Store and display 001234 exactly; do not convert it to 1234. |
| Product code is very long but digits only. | Accept it unless an existing application-wide field-length safety limit applies; never coerce it to a number. |
| Submit is clicked twice quickly. | Only one Airtable request is sent while the first is pending. |
| Airtable submission fails. | All entries and manual helper data remain available for correction or retry. |
| Submission succeeds. | Show brief confirmation, discard the helper data, and begin a clean session with Manual #1 only. |

## Acceptance criteria

- AC-01: Given a fresh session, when the loader checks Manual, then Manual #1 is selected.
- AC-02: Given Manual #1 was used on the previous saved manual pallet, when the loader checks Manual for another pallet, then Manual #1 is selected automatically.
- AC-03: Given the loader creates Manual #2, then it becomes the current selection and the next manual fallback.
- AC-04: Given several pallets reference Manual #1, when the loader confirms a rename to 707032, then every linked pallet and the breakdown row display 707032 without changing any quantities.
- AC-05: Given 707032 already exists, when another category is renamed to 707032, then the app offers Merge or Enter another number and performs no mutation before a choice.
- AC-06: Given Merge is chosen, then all source pallets point to the target, the source category is removed, the target stays in its original creation position, and totals reconcile.
- AC-07: Given a manual pallet quantity is present, when Manual is unchecked, then the pallet becomes normal and its quantity is preserved.
- AC-08: Given a normal pallet quantity is present, when Manual is checked, then the quantity is preserved and the last valid manual is assigned.
- AC-09: Given a Manual breakdown row is opened, then its contributing quantities are
  visible in pallet order without starting an edit.
- AC-10: Given a contributing quantity is tapped, then all category quantities enter
  one grouped edit with shared Save changes and Cancel actions.
- AC-10A: Given one or more valid Manual drafts, then Total Boxes and the category box
  subtotal update immediately while saved data and pallet counts remain unchanged.
- AC-10B: Given Save changes, all grouped changes commit atomically; given Cancel, all
  saved values and totals are restored.
- AC-10C: Given refresh during a Manual edit, the draft and expanded category restore;
  competing actions remain blocked until Save or Cancel.
- AC-11: Given an unused category, when Delete is chosen, then only the category is removed.
- AC-12: Given a category with pallets, when Delete is chosen, then the app requires Reassign all pallets, Delete all pallet entries, or Cancel.
- AC-13: Given Reassign all is confirmed, then all affected pallets move atomically to the selected category and the source category is removed.
- AC-14: Given Delete all pallet entries is confirmed, then all affected pallets and the category are removed and totals are recomputed.
- AC-15: Given product code 001234, when rename succeeds, then 001234 is preserved exactly.
- AC-16: Given letters, signs, decimals, spaces, or an empty value, when entered as a product code, then rename is blocked with an inline numeric-only error.
- AC-17: Given a count containing normal and manual pallets, when submitted, then Total Boxes and Pallet Count include both modes.
- AC-18: Given a count containing manual pallets, when the Airtable request is built, then no manual metadata or subtotal fields are present.
- AC-19: Given Submit is pressed, then a final-total confirmation is shown, there is no
  separate review page, and only one request can be in flight after confirmation.
- AC-20: Given Airtable returns success, then a brief confirmation appears and the app resets to zero pallets with only a new Manual #1 category.
- AC-21: Given Airtable fails, then the app preserves all count and manual state and allows retry.
- AC-22: Given a successful reset, when the next truck begins, then no prior product code, manual subtotal, last selection, expanded row, or validation state remains.

### Acceptance test data set

| **Pallet** | **Mode** | **Manual category** | **Boxes** |
| --- | --- | --- | --- |
| 1 | Normal |  | 35 |
| 2 | Normal |  | 35 |
| 3 | Manual | 707032 | 84 |
| 4 | Manual | 707032 | 84 |
| 5 | Manual | 707032 | 45 |
| 6 | Manual | 101049 | 17 |

Expected result: Total Pallets = 6, Total Boxes = 300, Pallet Counts = 35, 35, 84, 84, 45, 17, 707032 = 3 pallets and 213 boxes, and 101049 = 1 pallet and 17 boxes.

## Suggested implementation tasks for Codex

### Repository discovery and branch setup

1. Create or switch to feature/mobile-interface without overwriting unrelated local changes.
1. Identify the pallet-entry component, active count state owner, totals selectors, pallet list renderer, submit handler, Airtable client, success message, and reset routine.
1. Run the existing test suite and record the baseline before feature changes.
1. Document any existing active-session persistence and decide how session-only manual metadata fits it.

### State and domain logic

1. Add the pallet mode and optional manualCategoryId fields while preserving compatibility with current pallet data.
1. Add ManualCategory, lastManualId, and nextManualOrdinal to the active session state.
1. Implement pure selectors for overall totals, Pallet Counts, and category breakdowns.
1. Implement atomic actions for add category, rename, merge, reassign all, bulk delete, mode toggle, quantity edit, and reset.
1. Add invariant checks or tests that prevent dangling manualCategoryId values and duplicate product codes.

### User interface

1. Add the Manual checkbox and conditional manual selector to pallet entry.
1. Add Add new manual, Rename, and Delete controls using the app's existing interaction patterns.
1. Build confirmation dialogs for rename, duplicate merge, reassignment, and bulk deletion.
1. Build the live manual breakdown with expandable pallet details and inline quantity editing.
1. Add accessible labels, focus handling, keyboard behavior, pending states, and inline validation.

### Submission and reset integration

1. Verify the Airtable payload builder reads only the standard ordered pallet data.
1. Add a regression assertion that manual metadata is excluded from the request.
1. Prevent duplicate submits while the request is pending.
1. Preserve the full active session on failure.
1. Extend the existing success reset to replace all manual state with a fresh Manual #1 category.

### Testing and release

1. Add unit tests for selectors, numeric-code normalization, fallback selection, merge, reassign, bulk delete, and reset.
1. Add component tests for checkbox visibility, auto-selection, dialogs, expanded editing, and accessible interaction.
1. Add integration tests for mixed normal and manual pallets through Airtable payload construction.
1. Add failure-path tests proving that submission errors preserve state and duplicate clicks do not create duplicate requests.
1. Run the complete acceptance criteria set with the supplied test data.
1. Perform responsive testing on the loader's primary device sizes and verify that dropdowns and dialogs remain usable with the on-screen keyboard.
1. Confirm no Airtable schema migration is needed, then prepare a focused review of the feature branch.

## Recommended test layers

| **Layer** | **Coverage** |
| --- | --- |
| Unit | Category identity, ordinal generation, validation, selectors, fallback selection, merge, reassignment, deletion, and reset. |
| Component | Manual checkbox, conditional selector, Add new manual, dialogs, expanded rows, inline quantity editing, focus, and error text. |
| Integration | Mixed pallet session through totals, Airtable payload construction, successful reset, and failed-submit preservation. |
| Regression | Normal-only truck count behaves exactly as before and produces the same payload. |
| Exploratory | Rapid entry, repeated toggles, long digit codes, leading zeros, category deletion order, mobile keyboard, and network retry. |

## Definition of done

- All functional requirements and acceptance criteria pass.
- Normal-only counting has no behavioral or Airtable payload regression.
- Manual categories remain session-scoped and do not appear in Airtable.
- Totals and subtotals reconcile after every supported mutation.
- Submit failure preserves state and successful submit fully resets state.
- Automated tests cover the domain actions and critical user flows.
- Keyboard and screen-reader labels are verified for the new controls and dialogs.
- Responsive layout is verified on the devices used by loaders.
- The integrated implementation is contained on feature/mobile-interface and is ready
  for code review after physical-device QA.

## Codex handoff checklist

- Read this PRD before editing.
- Inspect the current code and test conventions before choosing component or state architecture.
- Prefer stable IDs and derived subtotals over copied labels and mutable counters.
- Do not expand the Airtable schema.
- Do not add post-submit revisions.
- Do not persist a global manual catalog.
- Stop and surface any conflict between this PRD and the existing production workflow before changing established behavior.
