# Zameen Dost Training Portal

A full-stack training and application portal. The frontend uses **Next.js 15 App Router**, JavaScript/JSX, React function components and hooks, Tailwind CSS v4, and Lucide icons. The backend is a **Laravel 11 JSON API** with Sanctum bearer-token authentication and **XAMPP MySQL/MariaDB** persistence.

## What is included

- Account registration and login backed by Laravel; training and application pages require login.
- Admin-only workspace protected in the interface and by server-side role middleware.
- Five seeded trainings in the required sequence: About Job, Short MBA in Real Estate, Our Projects, SOPs and KPIs, and Digital Tools Training.
- Sequential course unlocking, account-level training-time tracking, and configurable course and subsection time targets.
- Editable training hero headings/descriptions, course text, and ordered video, PDF, and image resources.
- Applications with a generated training-content test or an explicit “apply without test” choice; test choice/status, results, and each applicant’s total training time are visible to admins.
- Admin tools to regenerate, edit, or manually create tests and questions.

## Requirements

- XAMPP with MySQL/MariaDB enabled.
- PHP 8.2+ with `pdo_mysql`, `mbstring`, `openssl`, `fileinfo`, and `zip` enabled.
- Composer 2.
- Node.js 20+ and npm.

Start MySQL from the XAMPP Control Panel. Apache is optional when using Laravel’s built-in development server below.

## Database setup — recommended Laravel-migrations path

1. In phpMyAdmin, open **SQL** and run [`backend/database/create_database.sql`](backend/database/create_database.sql). This creates the empty `zameen_dost_portal` database.
2. In a terminal, enter the backend folder, install Laravel dependencies, and copy the environment template:

   ```bash
   cd backend
   composer install
   cp .env.example .env
   ```

   On Windows Command Prompt use `copy .env.example .env`; in PowerShell use `Copy-Item .env.example .env`.

3. Edit `backend/.env` and configure the database connection. For a default local XAMPP install, these values are usually:

   ```dotenv
   DB_CONNECTION=mysql
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=zameen_dost_portal
   DB_USERNAME=root
   DB_PASSWORD=
   ```

   If your XAMPP MySQL root account has a password or uses another port, set the matching values. Before seeding, replace `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ADMIN_NAME` in `backend/.env` with your own admin credentials.

4. Still in `backend/`, create the Laravel application key, build the schema, seed the admin and training courses, and expose uploaded files:

   ```bash
   php artisan key:generate
   php artisan migrate --seed
   php artisan storage:link
   ```

   The migration files under `backend/database/migrations/` are the canonical table schema. The seeders create the five courses and the configurable bootstrap admin. If PHP is not on your Windows PATH, run the commands using XAMPP’s PHP executable, for example `C:\xampp\php\php.exe artisan migrate --seed`.

### Alternative: import the complete SQL schema

For a direct phpMyAdmin schema import, run [`backend/database/xampp_schema.sql`](backend/database/xampp_schema.sql) instead of `create_database.sql`. It creates all tables and records the matching migrations as applied. Then, from `backend/`, run:

```bash
composer install
php artisan key:generate
php artisan db:seed
php artisan storage:link
```

Use this alternative only for a **new, empty database**. Do not import both SQL files. For future schema changes, continue using Laravel migrations.

## Configure and run the portal

1. Start Laravel from `backend/`:

   ```bash
   php artisan serve --host=127.0.0.1 --port=8000
   ```

2. In another terminal, from the project root, copy `.env.local.example` to `.env.local` (Windows Command Prompt: `copy .env.local.example .env.local`; PowerShell: `Copy-Item .env.local.example .env.local`) and set `LARAVEL_API_ORIGIN` to the Laravel server origin. The default is:

   ```dotenv
   LARAVEL_API_ORIGIN=http://127.0.0.1:8000
   ```

   Next.js proxies `/api/*` and `/storage/*` to this origin. If you use an Apache virtual host or a different port for Laravel, set the origin accordingly and restart Next.js.

3. Install and start the frontend from the project root:

   ```bash
   npm install
   npm run dev
   ```

4. Open `http://localhost:3000`. Create a regular account from **Sign up**, or sign in using the bootstrap admin credentials you configured in `backend/.env`.

## Production API routing

The frontend proxies `/api/*` and `/storage/*` through Next.js to the Laravel API. The production default is `https://api.zameendost.online`; set `LARAVEL_API_ORIGIN` to that value in the frontend hosting/build settings before building or restarting the Next.js server. Local development should keep `LARAVEL_API_ORIGIN=http://127.0.0.1:8000` in `.env.local`. These rewrites require the Next.js server runtime; a static-file-only deployment will not execute them.

The Laravel API CORS configuration allows `https://zameendost.online`. Its login endpoint is `POST /api/auth/login`; `/login` is the frontend page, not a Laravel API route.

## Bootstrap admin credentials

For development only, the seed configuration defaults to:

- Email: `raosaif1@gmail.com`
- Password: `Zm@2812`

These values are configurable through `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ADMIN_NAME` in `backend/.env`. **Change them to a strong, unique password before seeding or exposing the portal beyond local development.** Running the admin seeder again applies the configured values to that account.

## Uploads and PHP limits

PDFs and images are stored under `backend/storage/app/public/training`. The admin editor accepts files up to 10 MB; if uploads fail, check PHP’s `upload_max_filesize` and `post_max_size` in the active XAMPP `php.ini`, then restart Apache/PHP. The `storage:link` command makes those files available through Laravel’s `/storage` path.

## Checks

```bash
npm run lint
npm run build
```

The Laravel API requires the PHP/Composer and XAMPP prerequisites above. The browser never uses MySQL directly; the Next.js UI communicates with Laravel’s authenticated API.
