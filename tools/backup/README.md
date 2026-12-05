# Database backup

Every night at 02:17 UTC, the GitHub Action "Nightly database backup" (.github/workflows/backup.yml) copies the
Supabase database, locks the copy with a passphrase (GPG, AES-256) and puts it in the Cloudflare R2 bucket, in `db/`.
The last 30 nights are kept. A failed night shows as a red run under Actions, and GitHub emails the repository owner.

## Setting it up (once, by Ivan; nothing here goes in chat)

1. **Cloudflare R2:** Cloudflare dashboard → R2 → Create bucket, name `yamb-backups`, location Europe.
   Then R2 → Manage API tokens → Create API token: permission "Object Read & Write", only that bucket.
   Note the Access Key ID, the Secret Access Key and the endpoint (`https://<account id>.r2.cloudflarestorage.com`).
2. **Supabase connection string:** Supabase → Connect (top bar) → Session pooler → copy the URI and put the database
   password into it. (The direct connection does not work from GitHub: it is IPv6 only.)
3. **A passphrase:** a long one you keep in your password manager. Without it a backup cannot be opened, by anyone.
4. **GitHub:** the repository → Settings → Secrets and variables → Actions → New repository secret, six times:
   `SUPABASE_DB_URL`, `BACKUP_PASSPHRASE`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ENDPOINT`, `R2_BUCKET`.
5. **First run:** Actions → Nightly database backup → Run workflow. It should end green with "uploaded yamb-….dump.gpg".

## Restoring

On a computer with the Postgres 17 tools and the AWS command line (or download the file from the R2 dashboard):

    gpg --decrypt yamb-2026-12-13.dump.gpg > yamb.dump          # asks for the passphrase
    pg_restore --list yamb.dump | head                          # check it opens
    pg_restore --clean --if-exists --no-owner --dbname "<connection string>" yamb.dump

Restore into a fresh Supabase project first when in doubt, never straight over the live one without a reason.

The whole launch list (backup, email sign-in, Polar live) is the tab "Launch checklist" in the plan doc.
