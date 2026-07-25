# Box Pallet Count

Mobile-friendly truck loading counter with session-only Manual product helpers. It
submits one finished truck record to Airtable without adding Manual metadata to the
record.

## Local Setup

1. Copy `.env.example` to `.env`.
2. Fill in the Airtable values:

```text
PORT=3000
AIRTABLE_API_KEY=pat_your_personal_access_token
AIRTABLE_BASE_ID=app_your_base_id
AIRTABLE_TABLE_NAME=Truck Loads
```

`AIRTABLE_BASE_ID` should only be the `app...` part of the Airtable URL. For example, if the URL starts with `https://airtable.com/appABC123/tblXYZ...`, use only `appABC123`.

3. Start the app by double-clicking `Start Box Pallet Count.cmd`.

If you prefer PowerShell, you can also run:

```powershell
& "$env:USERPROFILE\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" server.js
```

4. Open `http://localhost:3000`.

## Vercel Deployment

Deploy this project to Vercel when you want a public phone-friendly URL.

1. Create or sign in to a Vercel account.
2. Create a new Vercel project from this project folder or from a Git repository containing these files.
3. In Vercel Project Settings, add these environment variables:

```text
AIRTABLE_API_KEY
AIRTABLE_BASE_ID
AIRTABLE_TABLE_NAME
```

4. Deploy the project.
5. Open the Vercel URL on a phone and submit a test load.

The public page submits to `/api/submit`. On Vercel, that route is handled by `api/submit.js`, so the Airtable token stays private on the server side.

## Airtable Setup

Create an Airtable base named `Box Pallet Count`, then create a table named `Truck Loads` with these fields:

```text
Date
Day
Finish Time
Total Boxes
Pallet Count
Pallet Counts
```

Use number fields for `Total Boxes` and `Pallet Count`. Use text fields for `Date`, `Day`, `Finish Time`, and `Pallet Counts`.

Create an Airtable personal access token with permission to create records in this base. Store it only in `.env`; do not put it in frontend code.

## Submitted Row

The backend calculates these fields in Central Time:

```text
Date
Day
Finish Time
Total Boxes
Pallet Count
Pallet Counts
```

`Pallet Counts` stores the individual pallet counts as a comma-separated list, such as `42, 40, 39`. Airtable can export these records to CSV for opening in Excel.
