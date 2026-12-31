# Slipstitch

A group card that turns into one picture. Everyone draws one square of a quilt and sees only a sliver of the finished squares beside it. Nobody, the organizer included, can see the whole until it is unfolded. The person it is for gets a link, a picture and a page to print.

The hiding is done by the database, not by the screen. Press "Try to peek" on a quilt: the app asks for every drawing, then shows the request and what came back.

## Try it on your computer

You need Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

This runs without any backend: the example quilt and "Pass one phone around" work, and shared quilts are switched off. A quilt made by passing one phone around is kept in that browser's local storage, names and drawings included, until somebody presses "Start over" or clears the browser. It is not sent anywhere.

For shared quilts you also need Docker and the AWS CLI 2.44 or newer. No AWS account is involved.

```sh
npm ci
aws amplifygen3 local run
```

That starts Postgres, sign-in and the data API in a container, applies `migrations/`, and opens the app on http://localhost:5173. Emails, such as password resets, land in the mail catcher on http://localhost:8025. `aws amplifygen3 local stop` ends it, and `local destroy` also deletes its data.

To fill it with made-up quilts, three half finished and one unfolded:

```sh
npm run demo -- --backend http://localhost:3001 --key hpk_v1.local --site http://localhost:5173
```

To put it online, see [docs/DEPLOY_STEPS.md](docs/DEPLOY_STEPS.md).

## How it works

| Part | Where |
|---|---|
| Tables, access rules, edge cutting | `migrations/` |
| Drawing model, seams, shapes | `src/lib/` |
| Backend calls, and a stand-in with the same rules for tests | `src/data/` |
| Screens | `src/pages/`, `src/ui/` |
| Made-up quilts to look at | `demo/` |
| Hosting, sign-in and backend settings | `amplify.jsonc` |

**A square** is a list of strokes on a 1000 by 1000 grid, stored as JSON. The database checks its shape and size before it accepts one, and refuses a drawing with any field it does not know.

**A seam** is the strip, 120 units wide, along the edge of a finished square. When somebody finishes a square, a database function cuts its strips and stores them for the squares next door. The person holding the square next door can read the strip. They cannot read the square.

**The access rules** are row level security policies:

- before the unfolding, a drawing is returned to its maker and to nobody else;
- a seam is returned to whoever holds the square it borders;
- after the unfolding, finished squares are returned to the people on the quilt;
- names are returned for the organizer and for people who hold a square, not for somebody who only opened the invitation;
- tables take almost no direct writes. Joining, taking a square, finishing and unfolding go through functions that check who is asking.

The recipient has no account. Their link carries a random token, and one function returns the finished quilt for it.

What the rules do not stop is collecting strips. The four strips of a square cover about 42% of it. To see one, you have to hold the square next to it. A person can give back two squares that showed an edge, and after that the quilt gives them no other square, so one account cannot walk around a drawing by taking and returning. Two ways remain:

- finishing all the squares around it, which takes real squares and leaves your name on them;
- signing up with more accounts. Email addresses are not verified, so the invitation link is what keeps strangers out.

Neither gets past the strips. The middle of a square is not readable before the unfolding.

## Tests

```sh
npm test                 # drawing model, seams, and the rules against the stand-in
npm run test:backend     # the same rules and direct attacks against `local run`
npm run test:live -- --backend http://localhost:3001 --key hpk_v1.local   # who can read what, on a running site
npm run test:browser     # the whole path in a browser, against the stand-in
npm run test:browser -- --url http://localhost:5173   # the same against `local run`
```

The browser test uses a Chromium installed by Playwright, or the one in the `CHROMIUM` variable.

## Known limits

- One quilt has 4 to 16 squares.
- A quilt holds 40 people. When it is full, the next person takes the place of whoever has waited longest without a square. Until the unfolding, that person can open the invitation again. After it, nobody can join, so they need the recipient's link to see the quilt. Nobody who holds a square is moved, and neither is the organizer.
- "Erase my drawings and quilts" removes everything a person made. The sign-in record itself has to be removed by whoever runs the app (docs/DEPLOY_STEPS.md, part E).
- `npm audit` reports a problem in the phone sign-in of a library that the Amplify client brings along. This app does not use phone sign-in.

## License

[MIT](LICENSE)
