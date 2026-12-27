# NestFlow Database Sync (Export & Import)

Because PostgreSQL data lives inside your local Docker volume (`nestflow_pgdata`), pulling code from GitHub alone does **not** bring over societies, flats, users, complaints, bills, or family records.

These scripts export and restore the **central DB** (`nestflow_platform`) and **every tenant DB** (`nestflow_society_*`), then apply Alembic `upgrade head`.

> Ephemeral tokens (`refresh_tokens` and `push_tokens`) are automatically excluded from dumps.

---

## 1. Teammate Setup (After `git pull`)

Make sure Docker Desktop and the `nestflow-postgres` container are running:

```bash
docker compose -f infrastructure/docker-compose.yml up -d
```

Then restore the databases:

- **Windows (PowerShell):**
  ```powershell
  .\database\sync\import.ps1
  ```
- **macOS / Linux:**
  ```bash
  chmod +x database/sync/import.sh
  ./database/sync/import.sh
  ```

After importing, **restart the FastAPI backend** so it refreshes pooled connections.

---

## 2. Export Your Local DB (Before Pushing Changes)

Whenever you add societies, seed data, or change DB records that teammates need:

- **Windows (PowerShell):**
  ```powershell
  .\database\sync\export.ps1
  ```
- **macOS / Linux:**
  ```bash
  chmod +x database/sync/export.sh
  ./database/sync/export.sh
  ```

Then commit and push `database/sync/dumps/`.

---

## Default Dev Credentials

- **Host:** `localhost`
- **Port:** `5433` (or `5435` if using `infrastructure/docker-compose.override.yml`)
- **Username:** `nestflow`
- **Password:** `nestflow_dev_pw`
- **Central DB:** `nestflow_platform`
