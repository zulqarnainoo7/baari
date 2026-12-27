# Baari

A live token queue for clinics, salons and repair shops. Visitors get a number on their own phone, wait wherever they like, and come back when their turn is close.

"Baari" means "turn" in Urdu.

[Online demo](https://zulqarnainoo7.github.io/baari/) (runs in your browser, with invented people)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/home-dark.png">
  <img alt="Home page with a line of 3D tokens standing on a painted green wall" src="docs/images/home-light.png">
</picture>

## What it does

**For visitors**

- Scan a QR code, type a first name, get a number. No app and no account.
- See who is being served now, how many people are before you, and about how long it takes.
- Get a browser alert or an email when your turn is close.

**For the reception**

- One button calls the next person. Every phone and the waiting room screen change together.
- Mark someone who did not come, and put them next when they return.
- Add people without a phone, take a break with a message, close for the day.
- Sign in with a 6-digit code sent by email. Owners can add staff.

**For the waiting room**

- A full-screen page for a TV, with a voice that reads out the number.

![The reception desk: the current token, the people waiting and the buttons](docs/images/desk.png)

![Three phone screens: waiting, time to come back, and your turn](docs/images/phones.png)

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer and [PostgreSQL](https://www.postgresql.org/download/) 14 or newer, running on your computer.

**1. Get the code**

```
git clone https://github.com/zulqarnainoo7/baari.git
cd baari
```

**2. Install the packages**

```
npm install
```

**3. Create the settings file.** This makes `.env` with your own secret keys, then stops and asks for the database password.

```
npm run setup
```

**4. Open `.env` and replace `YOUR_PASSWORD`** with your PostgreSQL password. Write symbols percent-encoded: `@` is `%40` and `#` is `%23`. Then run setup again to create the database:

```
npm run setup
```

**5. Start the app**

```
npm run dev
```

Open http://localhost:5173 and choose **Start a queue**. You do not need an email account to try it: **the sign-in code is printed in the terminal.**

To play the visitor, open the link on the Poster page in a private window.

### The database

You do not create a database or run a migration yourself.

- `npm run setup` creates two empty databases: `baari` for the app and `baari_test` for the tests.
- The app creates its tables when it starts. It runs every new file in `apps/api/migrations` once, in order of name, and remembers it in the `migrations` table.
- To change the tables later, add a new file such as `002_add_phone.sql`. Do not edit a file that has already run.

The user in `DATABASE_URL` needs permission to create databases. The default `postgres` user has it.

### If it does not start

| Message                            | What to do                                                                       |
| ---------------------------------- | -------------------------------------------------------------------------------- |
| `Open .env, replace YOUR_PASSWORD` | Write your PostgreSQL password in `.env`, save it, and run `npm run setup` again |
| `PostgreSQL refused the password`  | Correct the password in `DATABASE_URL`. Symbols must be percent-encoded          |
| `PostgreSQL is not running`        | Start the PostgreSQL service                                                     |
| `The database does not exist yet`  | Run `npm run setup`                                                              |
| `ECONNREFUSED 127.0.0.1:4100`      | The API is still starting. Wait until the terminal says `Ready`                  |

## Settings

Everything is in `.env`. Only the first two groups are needed.

| Setting                             | What it is for                                                      |
| ----------------------------------- | ------------------------------------------------------------------- |
| `DATABASE_URL`                      | Your PostgreSQL database                                            |
| `APP_SECRET`, `VAPID_*`             | Created by `npm run setup`                                          |
| `SMTP_URL`, `MAIL_FROM`             | Sends real emails. Without them, emails are printed in the terminal |
| `PUBLIC_URL`, `PORT`, `TRUST_PROXY` | Needed when you [put it online](docs/put-it-online.md)              |

Phones cannot open `localhost` on your computer. For real visitors, the app must be online with `https`. [Put it online](docs/put-it-online.md) shows how to do that on free plans.

## How it is built

```mermaid
flowchart LR
  desk[Reception] -- calls next --> api[API<br>Nest.js]
  api -- saves --> db[(PostgreSQL)]
  db -- NOTIFY --> api
  api -- live update --> phones[Phones, desk and TV<br>Vue]
  api -- alert --> push[Browser push<br>or email]
  rules[Queue rules<br>TypeScript] --- api
  rules --- phones
```

| Folder           | What it does                                                   | Built with                                    |
| ---------------- | -------------------------------------------------------------- | --------------------------------------------- |
| `apps/web`       | All screens and the 3D tokens                                  | Vue, TypeScript, Vite, Tailwind CSS, three.js |
| `apps/api`       | Sign-in, tickets, live updates, alerts                         | Nest.js, TypeScript, PostgreSQL               |
| `packages/queue` | The rules of the queue and the waiting time. Used by both apps | TypeScript with no other packages             |

[How it works](docs/how-it-works.md) follows one visitor through the code. [Decisions](docs/decisions.md) explains why it is built this way.

## Tests

| Command            | What it runs                                                                                                                  |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `npm test`         | Queue rules, and the API with a real database                                                                                 |
| `npm run test:e2e` | A real browser: desk, two phones and the TV together, with real test emails. First run `npx playwright install chromium` once |
| `npm run lint`     | Code style and types                                                                                                          |

The tests use a separate database whose name ends in `_test`. Some things they check:

- 40 people who join at the same moment get 40 different numbers
- pressing "next" ten times at once moves the queue one step, not ten
- names and addresses are gone after the queue closes
- a sign-in code stops working after five wrong guesses, even if they arrive together

## Privacy

Baari stores a first name and a number, and an email or a browser address only if the visitor asks for an alert. All of that is deleted when the reception closes the queue. If nobody closes it, it stays, so the desk shows a reminder the next day. It never asks why someone came.

## Limits of version 1

- One queue per shop. A clinic with three doctors needs three shops.
- The internet must work at the reception. If it stops, the desk shows this and its buttons are off until it returns. Phones keep the last known number and say how old it is.
- iPhones allow alerts only after the page is added to the home screen. Email works without that.
- An alert can arrive late or not at all, because Google, Apple and Mozilla deliver it. The page says to keep it open when no alert is set.
- Real alerts were tested in desktop Chrome, not yet on phones.

## License

[MIT](LICENSE). Made by [Muhammad ZulqarNain](https://zulqarnain-dev.netlify.app).
