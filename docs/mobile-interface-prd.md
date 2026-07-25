# Product Requirements Document: Mobile Pallet-Count Interface

## Document status

- **Status:** Implemented with Counting Manuals in the working tree; final physical-device QA pending
- **Target branch:** `feature/mobile-interface`
- **Branch base:** The version before `feature/counting-manuals`
- **Primary users:** Warehouse loaders
- **Primary devices:** iPhone and Android phones in portrait orientation
- **Primary browsers:** Safari on iPhone and Chrome on Android

## Summary

Redesign the Box Pallet Count interface around the warehouse loader's mobile workflow. The loader must be able to enter the box counts for one or two pallets while the phone's numeric keyboard is open and still see:

- The current pallet entry or entries
- The live total number of boxes
- The live total number of pallets
- The **Save pallets** action

The current large sticky summary takes up too much of the reduced viewport when the phone keyboard is open. It can cover the pallet being edited, making the loader scroll to verify whether the correct count was entered. The new interface must keep the active work visible and make completed pallet counts available in a compact, editable history.

The branch also includes the session-scoped Counting Manuals helper described in
`Amigos_Meat_Counting_Manuals_PRD.md`. Manual and normal pallets use the same mobile
entry, history, validation, totals, persistence, and finish-load workflow.

## Integrated-feature decisions

- The mobile PRD's final-total confirmation takes precedence over the older Counting
  Manuals requirement to submit immediately.
- Manual categories remain temporary helper data for one truck and are never sent to
  Airtable.
- A fresh or successfully reset truck starts with only Manual #1.
- New default Manual numbers use the smallest currently available positive number,
  matching the latest Counting Manuals implementation decision.
- The 30-pallet limit applies to normal and Manual pallets together.

## Background and user workflow

A loader brings one or two pallets to the loading door, gets off the pallet jack, and scans the pallet IDs with a separate handheld scanner. The loader then opens this web app on a phone and enters the number of boxes on each pallet. They compare the app's total box count with the total shown on the handheld scanner, then return to the pallet jack and load the pallets into the truck.

The web app records only the number of boxes per pallet. Pallet IDs and scanner integration are outside this feature.

## Problem statement

On a phone in portrait orientation, opening the numeric keyboard greatly reduces the usable browser viewport. The existing sticky summary remains large and can cover the pallet row that has focus. A loader can type a value for a pallet and then lose sight of that value, forcing them to scroll and verify it.

The current input behavior also must not treat the first digit as a completed pallet count. Valid counts may contain one, two, or three digits, so entry completion must be explicit.

## Goals

1. Keep the live box total, live pallet total, active pallet fields, and **Save pallets** visible while the numeric keyboard is open.
2. Optimize entry for the loader's normal batch of one or two pallets.
3. Allow the loader to type a complete one-, two-, or three-digit count before saving.
4. Show unsaved valid counts in the totals as a live preview.
5. Make recent saved pallets easy to review, edit, and delete.
6. Preserve the unfinished truck and unsaved active values across refreshes or temporary browser closures.
7. Prevent accidental submission, clearing, deletion, or invalid counts.
8. Preserve the existing Airtable submission format and backend behavior.

## Non-goals

- Capturing or scanning pallet IDs in the web app
- Integrating with the separate handheld scanner
- Changing the Airtable schema or submitted record format
- Providing offline submission
- Rebuilding the app as a native iOS or Android application
- Requiring installation as a Progressive Web App

## Mobile information architecture

The mobile page should be ordered as follows:

1. Compact sticky summary
2. Active pallet-entry area
3. Compact saved-pallet history, newest first
4. Manual breakdown
5. Finish-load actions

### Compact sticky summary

The large logo and title area may collapse on mobile while the loader is entering counts. The sticky summary must prioritize the live total box count and also show the live pallet count.

Representative content:

```text
Total 420 boxes · 12 pallets
```

Exact typography and layout may vary, but the box total must be the most visually prominent value.

### Active pallet-entry area

Show up to two sequential pallet inputs at a time:

```text
Pallet 11    [ boxes ]
Pallet 12    [ boxes ]

[ Save pallets ]
```

Requirements:

- Use the phone's numeric keyboard.
- The first input is focused automatically when a fresh pair is presented.
- The second input remains disabled until the first contains a valid count.
- The keyboard's **Next** control should move from the first input to the second when supported.
- The keyboard's **Done** control may dismiss the keyboard but must not be the only way to save.
- **Save pallets** must remain visible and usable while the numeric keyboard is open.
- The app must allow the loader to finish typing the complete count before committing it.
- Do not commit a pallet on the first digit, on a typing pause, or merely because an input event fired.
- If only the first input has a valid count, **Save pallets** saves one pallet.
- If both inputs have valid counts, **Save pallets** saves both pallets together.
- The second input cannot be saved while the first is blank or invalid.
- After saving, show the next sequential pair and focus its first input.

### Live totals

The displayed totals must update immediately as valid active counts are typed:

- **Live boxes** = saved box total + valid unsaved active counts, adjusted for any saved pallet currently being edited
- **Live pallets** = saved pallet count + number of valid unsaved active entries

Examples:

- Saved state: 10 pallets and 340 boxes
- Active Pallet 11: `42`
- Active Pallet 12: blank
- Live summary: 11 pallets and 382 boxes

If Pallet 12 then receives `38`, the live summary becomes 12 pallets and 420 boxes.

An incomplete, blank, or invalid draft must not increase either total.

### Saved-pallet history

Show saved pallets immediately below the active entry area, ordered newest first.

Default state:

```text
Previous pallets

Pallet 10                   34 boxes
Pallet 9                    42 boxes
Pallet 8                    38 boxes
```

Requirements:

- The saved box count is a large enough touch target.
- Tapping a saved count places only that history item into edit mode.
- **Delete** is not shown in the default history state.
- A history item in edit mode shows a numeric input and explicit **Save**, **Cancel**, and **Delete** controls.
- The edited draft contributes to the live total before it is saved.
- **Save** validates and commits the changed count.
- **Cancel** restores the last saved count.
- **Delete** requires confirmation that identifies the pallet number and box count.
- Confirmed deletion removes the pallet and closes the numbering gap.
- After deletion, all following pallets are renumbered sequentially.
- At most one saved pallet should be in edit mode at a time.
- Each saved pallet shows its Manual category when applicable.
- Editing a saved pallet may switch between normal and Manual mode without changing
  its box count.

### Manual breakdown

Show the session's Manual categories after saved-pallet history and before finish-load
actions. Each category shows its label, pallet subtotal, and box subtotal. The loader
can expand a category to review its contributing pallet quantities. Tapping any
quantity starts one category-wide edit draft and exposes every contributing quantity
with shared **Save changes** and **Cancel** actions. Valid drafts update the overall
box total and category box subtotal live without changing saved pallet data. Saving
commits every changed quantity atomically; cancelling restores every saved value.
The category remains expanded after either action. Category creation, renaming,
duplicate merging,
reassignment, bulk deletion, and numeric product-code rules follow
`Amigos_Meat_Counting_Manuals_PRD.md`.

Example edit state:

```text
Pallet 10       [ 34 ]
                 Save  Cancel  Delete
```

Example delete confirmation:

```text
Delete Pallet 10 with 34 boxes?
```

## Validation and limits

- A pallet count must be a whole number from **1 through 300**, inclusive.
- Blank, zero, negative, decimal, nonnumeric, and greater-than-300 values are invalid.
- Invalid active inputs are not counted in live totals and cannot be saved.
- Show a concise inline validation message near the affected input.
- A truck may contain at most **30 saved pallets**.
- At 29 saved pallets, show only the Pallet 30 active input; do not show a second input.
- At 30 saved pallets, hide or disable new-entry controls and show:

```text
Truck has reached the 30-pallet limit.
```

- Editing an existing pallet at the limit remains allowed.
- Deleting an existing pallet at the limit re-enables entry for the newly available pallet number.

## Persistence

Persist the entire unfinished load in local browser storage, including:

- Saved pallet counts
- Pallet normal/Manual modes and Manual category references
- Session-scoped Manual categories and last-used selection
- Unsaved values in the active pallet inputs
- Unsaved Manual mode and category selections
- A saved-pallet edit draft, if one is active
- A category-wide Manual quantity edit draft, including every contributing pallet
- Enough state to restore sequential pallet numbering and live totals

After a refresh or temporary browser closure, restore the unfinished load as the loader left it. Recalculate totals from restored data rather than trusting persisted total values.

Do not clear persisted state until:

- A submission succeeds, or
- The loader confirms **Clear truck**

## Finish-load actions

Place **Submit load** and **Clear truck** at the bottom of the page after pallet history
and the Manual breakdown. They do not need to remain visible while the numeric
keyboard is open.

### Submit load

- Disable submission when no saved pallets exist.
- Unsaved active values must not be silently submitted. Prompt the loader to save them or otherwise prevent submission until they are resolved.
- Before submitting, require confirmation showing the final saved totals.

Example:

```text
Submit 27 pallets with 918 boxes?
```

- Submit the same payload and Airtable fields used by the existing pre-`feature/counting-manuals` implementation.
- Require a network connection for submission.
- While submitting, prevent duplicate submissions.
- If submission fails:
  - Keep all saved pallets, drafts, and local state intact.
  - Show a clear error message.
  - Provide a **Try again** action.
- If submission succeeds:
  - Clear saved pallets, drafts, edit state, and corresponding local storage.
  - Return to a fresh truck with blank Pallets 1 and 2.
  - Focus Pallet 1 when appropriate.

### Clear truck

- Keep **Clear truck** visually distinct from the primary submission action.
- Require confirmation before clearing.
- On confirmation, erase:
  - All saved pallets
  - Both active draft values
  - Any history edit draft
  - The persisted local truck state
- Return to blank Pallets 1 and 2.
- Reset Manual state to a new Manual #1 with no prior product codes or subtotals.

## Mobile keyboard and viewport requirements

This is the central acceptance requirement for the feature.

When either active input has focus and the numeric keyboard is visible:

- The live total box count is visible.
- The live pallet count is visible.
- The focused pallet number and full input value are visible.
- Both active pallet fields should remain visible when the available viewport permits.
- **Save pallets** is visible and tappable without first dismissing the keyboard.
- The focused input is not covered by the sticky summary, browser chrome, or keyboard.
- The page must not jump so that the focused input disappears after the first digit or after a rerender.
- Updating live totals must not steal focus or move the cursor.
- The layout must account for the reduced visual viewport on both iPhone Safari and Android Chrome.

Implementation may use responsive CSS, dynamic viewport units, safe-area insets, the Visual Viewport API, focus-aware layout classes, or a combination. The user-facing behavior above is required regardless of the chosen technique.

## Desktop and wider-screen behavior

- Preserve a usable desktop layout.
- The compact mobile entry workflow may expand into a wider layout on larger screens.
- Desktop behavior must use the same validation, two-pallet save rules, live-total calculations, history ordering, editing behavior, persistence, and 30-pallet limit.
- The mobile acceptance requirements take priority for this feature.

## Accessibility and usability

- Use a minimum touch target of approximately 44 by 44 CSS pixels for interactive controls.
- Provide visible focus states.
- Associate every input with its pallet label.
- Announce validation and submission results accessibly.
- Do not rely on color alone for errors or destructive actions.
- Make disabled controls visually and semantically disabled.
- Respect iPhone safe-area insets.
- Avoid horizontal scrolling at supported phone widths.
- Use clear warehouse-friendly language and high-contrast values.

## State and calculation rules

Codex should keep saved data separate from drafts:

- **Saved pallets:** Values eligible for submission
- **Active drafts:** Up to two new, unsaved pallet counts
- **Edit draft:** Temporary replacement value for one saved pallet

Derived values:

```text
live pallet count =
  saved pallet count
  + number of valid active drafts

live box count =
  sum of saved pallet counts
  + sum of valid active drafts
  - original value of the pallet being edited, if any
  + valid edit draft value, if any
```

If an edit draft is invalid, retain the original saved value in the displayed live total until the edit becomes valid or is cancelled.

## Functional acceptance criteria

1. On iPhone Safari in portrait orientation, a loader can type a three-digit pallet count and see the complete value, live totals, pallet label, and **Save pallets** while the numeric keyboard remains open.
2. The same behavior works on Android Chrome in portrait orientation.
3. Typing the first digit does not prematurely create or save a pallet.
4. A first active count may be saved alone.
5. Two valid active counts may be saved together.
6. The second active input cannot be used until the first count is valid.
7. Saved pallets appear newest first.
8. Tapping a saved count opens an explicit edit state with **Save**, **Cancel**, and **Delete**.
9. Editing a count previews the adjusted live total without changing the saved submission data until **Save** is pressed.
10. Deletion requires confirmation, removes the selected pallet, and closes numbering gaps.
11. Counts outside 1–300 cannot be saved.
12. The app does not allow more than 30 saved pallets.
13. At 29 saved pallets, only Pallet 30 is offered.
14. At 30 saved pallets, new entry is replaced with the pallet-limit message.
15. Refreshing the browser restores saved pallets, active drafts, and an active edit draft.
16. Submission requires a final-total confirmation.
17. Failed submission preserves all truck data and permits retry.
18. Successful submission clears the truck and returns to blank Pallets 1 and 2.
19. **Clear truck** requires confirmation and removes all local truck state.
20. The Airtable request and stored record remain compatible with the pre-`feature/counting-manuals` implementation.
21. Tapping a quantity in an expanded Manual category starts a grouped edit whose valid
    changes update Total Boxes and the category subtotal live.
22. Manual **Save changes** commits all changed category quantities together, while
    **Cancel** restores every saved value.
23. Refresh restores an unfinished Manual edit, and collapse, competing edits, new
    pallet saves, category mutations, and Submit remain blocked until Save or Cancel.

## Suggested test scenarios

### Entry and keyboard

- Enter `7`, `42`, and `300` as separate pallet counts.
- Pause between digits when entering `125`; verify that `1` and `12` are not prematurely saved.
- Enter one pallet and save.
- Enter two pallets and save together.
- Keep the keyboard open through entry and verify required controls remain visible.
- Use keyboard **Next** from the first to the second field.
- Dismiss the keyboard with **Done** and verify that no unintended save occurs.

### Validation

- Attempt blank, `0`, `301`, negative, decimal, and nonnumeric values.
- Make the first input invalid and verify the second remains disabled.
- Verify invalid drafts do not change live totals.

### History

- Verify newest-first ordering.
- Edit a saved value and observe the live total before saving.
- Cancel an edit and verify the original value and total return.
- Delete a middle pallet, confirm deletion, and verify renumbering and totals.
- Cancel a deletion and verify no state changes.

### Manual breakdown editing

- Expand a Manual category and verify that review mode does not create an edit draft.
- Tap one count, change multiple category quantities, and verify the overall box total
  and category subtotal update live while pallet counts remain unchanged.
- Enter blank, `0`, and `301`; verify the saved quantity remains in live totals and
  **Save changes** is disabled.
- Cancel the grouped edit and verify every saved value returns.
- Save the grouped edit and verify every change commits together.
- Refresh during an edit and verify the category reopens with all draft values.
- Attempt to collapse, edit history, edit another category, save new pallets, rename or
  delete a category, and Submit before resolving the Manual edit.

### Limits

- Save through Pallet 29 and verify only Pallet 30 is offered.
- Save Pallet 30 and verify the limit message.
- Edit a pallet while at the limit.
- Delete a pallet while at the limit and verify one new entry becomes available.

### Persistence and submission

- Refresh with one or two unsaved active values.
- Refresh while a history item has an edit draft.
- Simulate a submission failure and verify all state remains.
- Retry successfully and verify the state clears.
- Clear a populated truck, first cancelling and then confirming.

## Definition of done

- All functional acceptance criteria pass.
- Automated tests cover state calculations, validation, saving one or two pallets, edit preview, deletion and renumbering, persistence, the 30-pallet limit, and submission-state transitions.
- The interface is manually tested on representative iPhone Safari and Android Chrome portrait viewports with the real numeric keyboard visible.
- Counting Manuals behavior is integrated without changing the Airtable record shape.
- Airtable submission compatibility is preserved.

## Implementation verification

The implementation is contained in `pallet-state.js`, `app.js`, `index.html`, and
`styles.css`, with server-side validation in `api/submit.js`.

Verified in the implementation workspace:

- JavaScript syntax checks pass for the state module, browser application, and submit handler.
- Fourteen Manual-state tests, twenty-two mobile pallet-state tests, and three Airtable
  submission tests pass.
- Browser interaction tests cover one- and two-pallet entry, live totals, explicit
  saving, newest-first history, edit preview and save, confirmed deletion and
  renumbering, Manual selection, category rename with leading zeros, duplicate merge,
  reassignment, grouped Manual live previews, atomic grouped Save/Cancel, Manual draft
  refresh restoration, competing-action guards, unresolved-draft submission blocking,
  final-total confirmation, failed-submit preservation with **Try again**, and
  confirmed clearing.
- Reduced-height portrait checks pass at 390 by 500 CSS pixels and 412 by 520 CSS pixels.
  In both checks the live totals, focused Manual input, **Save changes**, and **Cancel**
  are fully visible with no horizontal overflow.
- A 1024 by 768 CSS-pixel desktop check has no horizontal overflow and keeps both application
  columns visible.
- The browser console reports no errors or warnings during the verified workflows.

Still required before production sign-off:

- Test the deployed build on physical iPhone Safari with the real numeric keyboard open.
- Test the deployed build on physical Android Chrome with the real numeric keyboard open.
