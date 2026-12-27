# How it works

This page follows one visitor through the project. Each step names the file, so you can open it and read along.

## 1. The receptionist signs in

There are no passwords. The person types an email and gets a 6-digit code.

`apps/api/src/auth/auth.service.ts` does this:

1. It makes a random code and saves only a **hash** of it. A hash cannot be turned back into the code.
2. A code works for 10 minutes and allows 5 tries. The try is counted **before** the code is compared. Otherwise someone could send 1,000 guesses at the same moment, before the first one is counted.
3. When the code is right, the browser gets a session cookie. JavaScript cannot read this cookie (`HttpOnly`), so a bad script cannot steal it.

`auth.guard.ts` checks the cookie on every request. The shop always comes from the session. If it came from the request, one shop could name another shop and control its queue.

## 2. Sara gets a number

She scans the QR code and opens `/q/ABC234` (`apps/web/src/pages/JoinPage.vue`). She types her name.

Two people may press the button at the same moment. Both must not get number 9. `change` in `apps/api/src/shops/queue.store.ts` prevents this:

1. It **locks** the row of today's queue. The second request waits here.
2. It loads the queue and gives it to a function from `packages/queue`.
3. It saves only what changed, and the lock opens.

Sara's address is `/t/` and 24 random letters. That address is her key, so nobody else can leave the queue for her. The database has only the hash of it.

## 3. The rules

`packages/queue/src/queue.ts` has the rules: `join`, `callNext`, `bringBack`, `leave`, `pause`, `close`.

These functions know nothing about databases or browsers. They take a queue and return a new one. That has two benefits:

- They can be tested in a few milliseconds.
- The online demo has no server, so it runs the same functions in the browser.

`callNext` needs the number the receptionist sees on the screen. If the button is pressed twice, the second press still says "I see 5", but the queue is already at 6. It is refused, and nobody is skipped.

## 4. Every phone changes

When a change is saved, PostgreSQL sends a message with `NOTIFY`. `apps/api/src/live/live.service.ts` is listening. It loads the new board and sends it to every open page.

The connection is called **Server-Sent Events**. The browser opens one request, and the server keeps adding messages to it.

The board has numbers only, never names. It is the same for everyone, and each phone finds its own place in it (`findPlace` in `packages/queue/src/estimate.ts`).

Phones lose connections all the time. `apps/web/src/lib/api-http.ts` connects again after an error, after a silence of 60 seconds, and when the page becomes visible. Until then the page says how old its number is.

## 5. How long will it take?

`typicalMinutes` looks at the last 10 finished visits and takes the **median**, the one in the middle.

Take visits of 5, 5, 5 and 120 minutes. The average is about 34 minutes, which is wrong for almost everybody. The median is 5.

Before there are 3 visits, it uses the number from the settings. The result is rounded to 5 minutes, because "23 minutes" would sound more certain than it is.

## 6. Sara gets an alert

After every change, `apps/api/src/notify/alerts.service.ts` looks for people whose turn is close.

It **marks** them first and sends the alert second. If two copies of the server look at the same moment, only one can mark Sara, so she gets one alert.

- **Browser push:** the server gives the message to Google, Apple or Mozilla, and they wake up the phone. `apps/web/public/sw.js` shows it, even when the page is closed. It is free.
- **Email:** sent with any normal email account.

If sending fails, the queue still moves. The error is only written to the log.

## 7. The day ends

"Close for today" ends every ticket and deletes the names, emails and push addresses. The numbers and times stay.

## The 3D tokens

`apps/web/src/lib/token-scene.ts` draws the line on the home page with three.js.

- It is loaded after the text, so the page does not wait for it.
- It draws only while something moves. A scene that draws all the time would empty a phone's battery.
- Without WebGL, flat tokens are shown instead.
- People who asked their device for less motion see the tokens change without jumping.

It is not on the visitor's page. Sara needs a number, not an animation.

## The database

`apps/api/migrations/001_baari.sql` creates the tables. Two rules are in the database itself, so even a mistake in the code cannot break them:

- a shop can have only one open queue
- a queue can serve only one person at a time
