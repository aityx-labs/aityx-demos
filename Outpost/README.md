# Outpost

Keep a growing city's lights on. You run the power of a city that starts
as 2 × 2 blocks and gains a row and a column every five nights. Each day
the game asks "What is the city building today?" (a solar panel, a battery
or a wind turbine); before night you order the list of what goes dark first
when power runs short; and when you press **Confirm and start the night**,
[aityx](https://aityx.ai) runs the night, hour by hour, as a decision model. Keep the hospital on and approval at 70% or more
and the city makes it to morning. Each row of blocks is its own line in
the list, so a bigger city means more to choose. And every night is a little
wilder: from night 3 there are party hours (one row, one hour, each of its
blocks uses one more), one more every two nights, and from night 5 the
wind swings around its usual pattern, more every four nights. Both are the
same in every game and shown in the forecast. After night 10 the weather of
nights 6–10 comes round again, wilder and on a bigger city. There is no
last night: the game is how many your city survives (the best play
with the rows kept in order in the list, row 1 first to go dark, lasts 16;
ordering the rows among themselves too, a city can last 19).

The rules (the **City rules** tab has them all): each hour power goes down
one line, the hospital first, then your list from the last to go dark to the
first, and nothing takes power that the ones before it will need until
morning, beyond what the wind brings. The factory, when it runs, adds
battery storage for the next nights. Approval is the share of the night the
blocks had power (every block, each of the six hours), less 3 for each hour
of dark streetlights. The city starts with 5 panels and a battery of 90,
enough for the first night and not the third: it has to keep building to
keep up. The city has room for 15 panels and 7 turbines, and the Play tab
shows tonight's weather and tomorrow's. No single kind of build wins: with
the rows kept in order in the list and the best such list every night, only
panels last 2 nights, only batteries 3 and only turbines 5; a turbine, a
panel and a battery in turn last 11 (the best rhythm of five builds lasts
15), while building to the forecast lasts 16.

Now and then something silly happens in town at night: a giant lizard, a
llama, a trillion dollars, a shooting star that tells the player they are
lucky today, a sword held up out of the pond, the water tower leaving as a
spaceship, a home that blinks its windows and yawns, a party behind the
hospital windows, a family of ducks on the main road. The game never warns
of them: they just happen, in a **Meanwhile, in town** card on the map, each
on a night that has what it plays with (a clear sky, the water tower, the
hospital), and each once before any comes again. Each is only drawn, never
sent to aityx, and changes no number. The chance grows 10 points a night and
starts again from zero after one shows. There is no star rating: a night is
passed or lost, and the score is the nights the city keeps its lights on.

Each night is one call to aityx's `/v1/systemone`. The page sends the model
(the loads, the penalties, your rules, the six hours of the night) and the
city's state, and draws only what aityx answers: the battery, the blocks lit in each row,
the hospital, the factory and approval at each hour, and a receipt
with the rule behind each line (the **Why** tab). The page computes nothing.
The **Code** tab shows the call itself, request and response: the tags over
each box open its main parts, and a click on an hour of the Why tab's
**Hour by hour** table opens that hour in the response.

Without a key, the **Play** tab replays four games recorded on aityx (real
requests and responses), so a visitor sees the game before setting a key.

## Technology

| Part | Technology |
|---|---|
| App ([outpost_app/web/](outpost_app/web)) | A static page: HTML, CSS and plain JavaScript, no framework and no packages. The city is an SVG drawn from aityx's answers |
| Rules | Written by the page for each night ([outpost.js](outpost_app/web/outpost.js), `decision()`): loads, penalties, the order you chose, and each hour as decisions with a why |
| Recorded games | [recordings.js](outpost_app/web/recordings.js): four games, every night's request and response as aityx returned them |
| Serving | The repository's index server ([Index/](../Index)) serves the build at `/demos/outpost/`, beside the index page and the other aityx demos, on one origin |

## The key

As in every aityx demo ([packages/aityx_web](../packages/aityx_web/README.md)),
the key is set once, here or on the index page (**Your aityx key**,
`/demos/#aityx-key`), and the page reads it from the origin's storage:
`sessionStorage`, else `localStorage`, `aityx.key` with `aityx.url`. It calls
`<url>/v1/systemone` itself. With no key there, it asks the index server's
`/demos/aityx/config` and, when the server holds a dev key, calls through its
proxy at `/demos/aityx/v1/systemone`, which adds the key.

With no key at all (none saved, no dev key), the strip under the top bar
holds a small form: the key, optionally the aityx URL (an https URL on
aityx.ai; `https://api.aityx.ai` when empty), **Save**, and under it **Get a
key in the aityx console**. **Save** checks the key with one empty call to
aityx, which runs no model, and saves only a key aityx accepts, in
`localStorage`, where the index page and every other aityx demo read it; the
game then goes live. With a working key the strip isn't there at all: the
pill and the light at the top right say the game is live. A click on the
light brings the strip back to change the key, without leaving for the index
page: the same form, with **Forget key** (which removes the user's key from
the browser, for every demo) and **Cancel**. A key aityx rejects, or an aityx
that doesn't answer, brings the strip back with why, **Check again** and a
button that opens the key form: **Set your aityx key**, or **Change key** when
the game is still live (aityx didn't answer a re-check of a key that was
working). The page never shows or logs a key.

The status light at the top right is the same as the Flutter demos': grey
while it checks, green when aityx accepts the key, red otherwise. The check
POSTs `{}` (a working key gets 400 `invalid_request` and no model runs), on
start, when the index page saves or forgets the key in another tab, and when
the window regains focus, at most once every 30 s (that one is quiet: a page
that is live, or has no key, keeps its light while it checks). A tap opens
the key form, in the strip; embedded (`?embed=1`), it posts `"aityx:key"` to the
page around it.

In the header, beside the name, **aityx demos** behind a left arrow is the
way back to the index page (`/demos/`: https://aityx.ai/demos/ on the aityx
website), small and muted; embedded (`?embed=1`), it isn't shown.

Only this origin's files run on the page (no CDN: the fonts are served from
[outpost_app/web/](outpost_app/web)), and its content security policy lets it
connect only to this origin and `https://*.aityx.ai`.

To record the games again, open `/demos/outpost/#record` with a key set: the
**Re-record all games** button (**Record N new games** when a game is new
or its rules changed) plays the plans on aityx and downloads
`outpost-nights-recordings.json`, to paste into `recordings.js`.

## Run it

From the root of the repository, `./start-aityx.sh Outpost` (or
`./start-aityx.sh` for the whole group) builds it and starts the index, on
http://localhost:8800/demos/outpost/. The build
([scripts/build.sh](scripts/build.sh)) copies `outpost_app/web/` into
`outpost_app/build/web/`, only when it changed, and writes the version into
the page, which shows it at the end of the **City rules** tab.

The version is `X.Y.Z`: X and Y from [version.X.txt](version.X.txt) and
[version.Y.txt](version.Y.txt), Z the build time (see
[scripts/version.sh](scripts/version.sh)).
