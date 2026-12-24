# Deploying OpenArchive on your own domain

This guide puts OpenArchive online at `https://your-domain` with a free, auto-renewing HTTPS certificate, daily database backups and automatic restarts. It takes about 30 minutes.

## What you need

- **A domain name** from any registrar (Namecheap, Cloudflare, Porkbun, GoDaddy…).
- **A Linux server (VPS)** with at least 2 GB RAM (4 GB recommended: the web archive worker runs a headless browser) and 20 GB disk, running Ubuntu 24.04. Hetzner, DigitalOcean, Linode or AWS Lightsail all work, from about $5 a month.
- **An SMTP account** for account emails (confirmation and password reset). Free tiers from Brevo, Mailgun, Resend or Amazon SES are enough to start.

## 1. Point the domain at the server

In your registrar's DNS settings, create two records using the server's public IP address:

| Type | Name | Value |
| --- | --- | --- |
| A | `@` | `203.0.113.10` (your server IP) |
| A | `www` | `203.0.113.10` |

DNS changes can take from a few minutes to a few hours. Check with `dig +short your-domain`.

## 2. Prepare the server

Log in with SSH, then install Docker and open the web ports:

```bash
curl -fsSL https://get.docker.com | sh
sudo ufw allow OpenSSH && sudo ufw allow 80 && sudo ufw allow 443 && sudo ufw --force enable
```

## 3. Get the code and configure it

```bash
git clone https://github.com/secretcloak/openarchive.git
cd openarchive/deploy
cp .env.example .env
nano .env
```

Fill in `.env`:

- `DOMAIN`: your domain without `https://`, for example `openarchive.org`
- `ACME_EMAIL`: your email, for certificate notices
- `POSTGRES_PASSWORD`: a long random password (`openssl rand -base64 32`)
- `SMTP_URL`: from your email provider, for example `smtps://user:password@smtp.example.org:465`
- `MAIL_FROM`: the sender, for example `OpenArchive <no-reply@openarchive.org>`
- `APP_SECRET`: at least 32 random characters (`openssl rand -base64 32`). It encrypts two-step login secrets, so keep it safe and never change it, or everyone with two-step login has to set it up again. The site refuses to start without it.
- `CONTACT_EMAIL` (optional): an inbox that gets a copy of every contact-form message. Messages always appear under Admin › Messages too.

## 4. Start it

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

The first start builds the app and the capture worker, creates the database tables and requests the HTTPS certificate. After a minute or two, open `https://your-domain`.

Check that everything is healthy:

```bash
docker compose -f docker-compose.prod.yml ps
curl https://your-domain/healthz      # {"status":"ok","db":"ok"}
```

## 5. Make yourself an administrator

Register an account on the site and confirm your email, then:

```bash
docker compose -f docker-compose.prod.yml exec db \
  psql -U openarchive -c "UPDATE users SET role = 'admin' WHERE username = 'your-username';"
```

Log out and back in. Administrators must use **two-step login**: the first time you open an admin page you are sent to **My account › Security** to scan a QR code with an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password, Bitwarden, Aegis…) and save ten recovery codes. Until then your account works like a member's. Uploads wait in the review queue at `/admin/review` until an administrator approves them.

### If an administrator loses their phone and recovery codes

Another administrator can use **Reset two-step…** on the Accounts page. If you are the only administrator, reset it in the database (replace `your-username`), then log in and set it up again:

```bash
docker compose -f docker-compose.prod.yml exec db psql -U openarchive -c \
  "DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE username = 'your-username');
   UPDATE users SET totp_secret = NULL, totp_enabled_at = NULL, totp_last_step = NULL, recovery_codes = '{}' WHERE username = 'your-username';"
```

## Free demo hosting on Render

`render.yaml` describes a free demo of the site on [Render](https://render.com): one container (`Dockerfile.render`) with the site and the capture worker, plus a free PostgreSQL database. In Render, choose **New › Blueprint**, pick this repository and confirm. The administrator's password is the generated `SEED_ADMIN_PASSWORD` under the service's **Environment** tab.

The free plan has limits that a server of your own does not:

- The site sleeps after 15 minutes without visitors, and the next visit takes about a minute to wake it. Scheduled captures only run while it is awake.
- The disk is wiped on every restart, so `STORAGE_BACKUP=database` keeps uploaded and archived files in PostgreSQL (1 GB in total) and restores them on start.
- Email cannot be sent, so `EMAIL_VERIFICATION=off` activates new accounts at once and password-reset links only appear in the service log.
- A free Render database expires 30 days after it is created. Upgrade it, or point `DATABASE_URL` at another PostgreSQL server, to keep the site longer.

## Everyday operations

| Task | Command (run in `deploy/`) |
| --- | --- |
| Update to the latest version | `git pull && docker compose -f docker-compose.prod.yml up -d --build` |
| View app logs | `docker compose -f docker-compose.prod.yml logs -f app` |
| View capture worker logs | `docker compose -f docker-compose.prod.yml logs -f worker` |
| Capture more pages at once | `docker compose -f docker-compose.prod.yml up -d --scale worker=2` |
| Restart everything | `docker compose -f docker-compose.prod.yml restart` |
| Stop the site | `docker compose -f docker-compose.prod.yml down` (data is kept) |

## The web archive worker

The `worker` service saves pages for the web archive. It takes jobs from the database, opens each page in headless Chromium and writes the copy into the same `storage` volume as the app. If it is stopped, "Archive now" still accepts addresses and they are captured once it is back. Jobs stuck for more than 5 minutes (for example after a crash) are picked up again automatically.

Captures never reach private or internal addresses, so the worker cannot be used to look into your server's network. To stop a site from being archived at its owner's request, use **Account → Web archive settings** as an administrator.

## Backups

The `backup` service saves a compressed copy of the database every day into `deploy/backups/`, keeping 14 daily, 4 weekly and 6 monthly copies. Copy that folder off the server regularly (for example with `rsync` or your VPS provider's snapshot feature).

Uploaded files and archived pages live in the `storage` Docker volume, not in the database. Back it up as well, for example once a day:

```bash
docker run --rm -v deploy_storage:/data -v "$PWD/backups:/backup" alpine \
  tar czf /backup/storage-$(date +%F).tar.gz -C /data .
```

(Run `docker volume ls` to check the volume's exact name.)

To restore a backup:

```bash
gunzip -c backups/daily/openarchive-YYYYMMDD.sql.gz | \
  docker compose -f docker-compose.prod.yml exec -T db psql -U openarchive openarchive
```

## Uptime monitoring

Add `https://your-domain/healthz` to a free monitor such as UptimeRobot or Better Stack. It returns `200` when the site and database are working and `503` when the database is unreachable.

## Security checklist

- [ ] `.env` is filled in and never committed (it is in `.gitignore`), with a random `APP_SECRET`.
- [ ] Every administrator has two-step login on and their recovery codes stored safely.
- [ ] Only ports 22, 80 and 443 are open.
- [ ] SSH uses keys, not passwords.
- [ ] Backups are copied off the server.
- [ ] The site scores A or A+ on [securityheaders.com](https://securityheaders.com) and [SSL Labs](https://www.ssllabs.com/ssltest/).
