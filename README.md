# Cloud Inventory (browser app)

Pure **HTML / CSS / JavaScript** in the browser: **no Node.js, no npm, no bundlers, no ES modules**. Scripts load with `<script src="...">` only.

## Run

Open `index.html` via a static server (recommended):

```bash
cd app && python3 -m http.server 8080
```

Then visit `http://127.0.0.1:8080/`.

## Implemented phases

| Phase | Scope |
|-------|--------|
| **1** | AWS: STS test, region discovery, large multi-service catalog (~**110** logical services / SDK clients), batched concurrency (`AWS_SCAN_CONFIG` in `js/core/services.js`). |
| **2** | Export JSON/CSV; last scan per provider in `localStorage` (results only, no secrets). |
| **3** | Azure: management token + `fetch`, `nextLink` pagination, VMs / App Services & Functions (single sites list) / Storage / SQL / Key Vault. |
| **4** | GCP: OAuth access token + REST — CRM projects, Storage buckets, Cloud SQL (CORS may block some origins). |

Phases **5–6** (security rules, honeytokens, etc.) are not implemented here yet.

## Files

- `index.html` — entry + script order  
- `css/style.css`  
- `js/core/utils.js` — UI helpers, storage, CSV  
- `js/core/services.js` — `AWS_SERVICES` catalog  
- `js/providers/aws.js`, `azure.js`, `gcp.js`  
- `js/app.js` — tabs, scans, export  
