# Yamb Café tests

Automated checks that run the real game in headless browsers ("phones").

    cd tests
    npm install            # once; also needs Playwright (npm i playwright && npx playwright install chromium)
    node online.js         # games on several phones: about 25 cases, 7 minutes
    node online.js pause   # only the cases whose name contains "pause"
    SEED=7 node online.js soak   # the random soak test with another seed
    node ai-bench.js       # average score of each computer player on classic rules (about 8 minutes)
    node ai-bench.js --check   # release check: review agrees with the Professor, characters keep their order
    node ai-bench.js --who profesor --rules quick,family,full --games 300

`online.js` starts its own web server and a small stand-in for Supabase Realtime (`relay-server.js`: channels, broadcast
and presence, the way supabase-js speaks them), so nothing touches the live game. Every case ends by checking that
all phones show exactly the same game. The stand-in also counts messages, since Supabase counts them against the plan.

`ai-bench.js` lets each computer player play whole games alone. The dice are seeded and every turn has its own dice,
so two versions of `ai.js` meet the same luck and can be compared game by game (`--ai path/to/other/ai.js`).

`bots.js` plays against the computer: Undo until your next roll (the computer gets the same throws again), the line that
says what it wrote, your own sheet kept on screen, fast computer players and the bonus threshold.

`sql.js` runs `server/schema.sql` (the script pasted into Supabase) on a local Postgres and checks it: the Daily replay
in the database gives the same score as the game's own rules engine, the tables are closed, the functions behave.

`cloud.js` is the same from the outside: real game pages and the real Supabase library, signing in, records on two
devices of one account, no connection, the high scores, deleting an account. Supabase and Google are played by a
stand-in (`cloud-server.js`) that runs the same script, so nothing touches the live project.

`friends.js` does the same for the friends' tables (Stol prijatelja): setting a table, an invite link opened signed
out, sitting down after sign-in, the Daily on the table, the Šef sale plaque and the thank-you pin, a gift link, and
getting up, feedback, Plus shown before the sale, a tester whose Plus starts later, a duel whose result comes back to
the challenger, and switching notifications on and off (the browser's push part is a stand-in). With `SHOTS=<folder>`
it also saves a picture of each page.

`corr.js` plays correspondence Jamb (v15, dopisni jamb) on two signed-in phones through the same stand-in: starting a game
with a friend, a turn kept when the game is closed mid-turn, the home menu saying whose turn it is, a move made without
a connection that goes later, a whole game to the bill, records and stamps, and leaving a game.

`push.mjs` checks the notifications Edge Function: the locked message opens on the receiving side (Node's own crypto,
and the reference library http_ece when it is installed), the VAPID signature, the words, and what is reported back.

`table.js` checks the table (v12): a ready-made set of rules in one tap, the waiting room card the host can change and
guests see, the timer line keeping its length, looking at another player's sheet until your own turn, portraits at
the seats.

`stories.js` plays the stories (v15.23): The Offer opens after Ema's homework, all its chapters, the new opponents and
stamps at the end, the words in six languages and each story's own tune.

    node sql.js            # about 10 seconds
    node stories.js        # under a minute
    node table.js          # about 20 seconds
    node cloud.js          # about 2 minutes
    node friends.js        # about 2 minutes
    node corr.js           # about a minute
    node --experimental-strip-types --no-warnings push.mjs   # a second
