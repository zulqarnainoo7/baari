# Put it online for free

You need a server for the app, a PostgreSQL database and a way to send email. This guide uses Render, Neon and Brevo. Free plans change often, so check their pages first. I have not tested this exact combination yet.

## 1. Database: Neon

1. Create a project on [neon.com](https://neon.com).
2. Copy the connection string and turn **connection pooling off**. The address must not contain `-pooler`, because live updates need a direct connection.

## 2. Email: Brevo

1. Create an account on [brevo.com](https://www.brevo.com) and verify the email address you want to send from.
2. Create an SMTP key.
3. Your `SMTP_URL` is `smtp://LOGIN:KEY@smtp-relay.brevo.com:2525`. Write `@` in the login as `%40`.

**Use port 2525.** Free Render services [block ports 25, 465 and 587](https://render.com/changelog/free-web-services-will-no-longer-allow-outbound-traffic-to-smtp-ports). With those ports, including Gmail, the app would start but no sign-in code would ever arrive.

## 3. Server: Render

Create a **Web Service** from your GitHub repository, with these settings:

| Setting       | Value                                   |
| ------------- | --------------------------------------- |
| Build command | `npm ci --include=dev && npm run build` |
| Start command | `npm start`                             |

Add these environment variables:

| Name                                    | Value                                              |
| --------------------------------------- | -------------------------------------------------- |
| `NODE_ENV`                              | `production`                                       |
| `DATABASE_URL`                          | From Neon                                          |
| `PUBLIC_URL`                            | The `https://....onrender.com` address of your app |
| `APP_SECRET`                            | A new random text with at least 32 characters      |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | From `npx web-push generate-vapid-keys`            |
| `SMTP_URL`, `MAIL_FROM`                 | From Brevo                                         |
| `TRUST_PROXY`                           | `1`                                                |

Do not copy `.env` from your computer. The server should have its own secrets.

## Before a real clinic uses it

Free Render services sleep after 15 minutes without visitors and need about a minute to wake up. That is fine for a demo. For a real clinic, use a paid plan, or the first visitor each morning will think it is broken.
