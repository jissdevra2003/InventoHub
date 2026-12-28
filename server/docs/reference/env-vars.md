# Environment Variables Reference

All `process.env.*` references found in `server/src/`. Load them via `server/.env` (gitignored); never commit real values.

| Variable | Required | Description | Example Value |
| --- | --- | --- | --- |
| `PORT` | No | HTTP port the Express server listens on (defaults to `3000`). | `10000` |
| `NODE_ENV` | No | Runtime mode. `development` enables `morgan('dev')` logging and error stack traces; `production` enables secure cookies and keep-alive pings (with `BACKEND_URL`). Set to `production` in `Dockerfile`. | `development` |
| `MONGO_URI` | Yes | MongoDB connection string used by `connectDB()` in `src/config/db.ts`. Server exits with code `1` if connection fails. | `mongodb://127.0.0.1:27017/inventohub` |
| `JWT_SECRET` | Yes | Secret used to sign and verify 7-day auth JWTs and 15-minute temporary tokens (`auth.controller`, `user.controller`, `auth.middleware`, `tempToken.utils`). | `replace-with-strong-random-secret` |
| `CORS_ORIGIN` | No | Comma-separated list of additional allowed CORS origins (appended to built-in `http://localhost:5173` and Vercel frontend origins). | `http://localhost:5173` |
| `BACKEND_URL` | No | Public server URL self-pinged at `<BACKEND_URL>/api/health` every 4 minutes when `NODE_ENV=production`. | `https://api.example.com` |
| `FRONTEND_URL` | For invites | Base frontend URL used to build `/accept-invite?token=...` links in invitation emails (`src/controllers/user.controller.ts`). | `http://localhost:5173` |
| `SMTP_HOST` | For email | SMTP server hostname for the lazy Nodemailer transporter (`src/utils/mail.ts`). | `smtp.example.com` |
| `SMTP_PORT` | For email | SMTP server port (`secure: false` is configured in `src/utils/mail.ts`). | `587` |
| `SMTP_USER` | For email | SMTP authentication username. | `user@example.com` |
| `SMTP_PASS` | For email | SMTP authentication password or app password. | `your-smtp-password` |
| `MAIL_FROM_NAME` | For email | Display name placed in the `From` header (`src/utils/sendEmail.ts`). | `InventoHub` |
| `MAIL_FROM_EMAIL` | For email | Sender address placed in the `From` header (`src/utils/sendEmail.ts`). | `noreply@example.com` |
| `SALT_ROUNDS` | Unused | Only appears in a commented-out block in `src/controllers/user.controller.ts`. `src/models/User.model.ts` currently hardcodes `bcrypt.genSalt(10)`. | `10` |
