# Requests

The requests that shaped Contact Hub, oldest first, each with what changed.
The feature files hold the current specification; see the
[index](README.md).

## 2026-10-21

1. **Start Contact Hub, a new sample in this repository, following
   Mortgage Hub's standards and patterns: an app where someone can ask
   anything and it's routed to the right department or person, with
   validations. For now a static index page and a hello-world page, with
   a dev container and a devbox configuration, so the scaffolding can be
   launched and tested in a codespace and on a local machine.** Added
   `ContactHub/`: the Flutter app (`contacthub_app`, web, Android, iOS and
   Linux) with a [welcome page](welcome.md) and a Hello page
   that shows the API's greeting; a Dart API (`contacthub_api`) with
   `/api/hello` and `/api/health`; devbox, process-compose and the health
   monitor, the Makefile, Docker Compose, and the dev container in
   `.devcontainer/ContactHub/`, all as Mortgage Hub has them (see
   [Development environment](dev-environment.md)). Ports 8890 and 8891,
   so it runs alongside Mortgage Hub. The [theme](theme.md) is the aityx
   palette. No aityx key yet: nothing calls aityx.
2. **Use the same aityx key as Mortgage Hub, copied from our GitHub.**
   GitHub never returns a secret's value, so the key can't be copied, and
   it doesn't need to be: Codespaces secrets belong to a user and are
   granted per repository, and Contact Hub is in the same repository. The
   dev container now declares the same `AITYX_API_KEY` secret, so a key
   already granted to this repository for Mortgage Hub reaches it.
   `post-create.sh` and the start-up log say whether it arrived; the API
   reads `AITYX_API_KEY` and `AITYX_URL` (from the environment, else
   `.env`; see `.env.example`), Docker Compose passes them to the API
   only, and `/api/health` and the health monitor's 🤖 aityx say whether
   the key is set. Nothing calls aityx yet. See
   [Development environment](dev-environment.md).
3. **Generate a cool icon.** An orange speech bubble with a route cut
   into it that branches three ways, the chosen branch lit white, in the
   aityx palette; generated for web, Android and iOS from SVG masters with
   `flutter_launcher_icons`, as Mortgage Hub's. See
   [App icon](app-icon.md).
4. **When the health check starts, print the address to access the app,
   then wait about 5 seconds before checking.** The health monitor now
   prints `http://localhost:8890/app/` and, in a codespace, the forwarded
   URL, then waits `HEALTH_CHECK_DELAY` (5 s) before its first check. See
   [Development environment](dev-environment.md).

## 2026-10-21 (later)

5. **Add a text box where the user types their request, with a recording
   icon beside it to dictate it; run efficient voice recognition in the
   browser, client-side if possible, and process the request later.**
   The welcome page now has the [request box](request.md): **Your
   request**, a microphone button beside it, a status line and **Send**,
   which for now only confirms the request was received. Speech is
   recognized on the device only: the Web Speech API with
   `processLocally = true` where the browser has it (Chrome, Edge),
   installing the language pack on first use, with words appearing live;
   else Moonshine tiny, run by transformers.js 4.3.1 in a Web Worker on
   WebGPU or WASM, transcribing when you stop. The server-based Web Speech
   mode is never used. **Say hello** became a link under the box. No voice
   input in the Android, iOS and Linux apps yet.
6. **Remove the Hello feature, which was only there to get started.**
   Removed the Hello page and its greeter from the app, with the **Say
   hello** link and the `http` package only it used, and `GET /api/hello`
   from the API. The API stays, with `/` and `/api/health` and the aityx
   key, for routing; its spec moved from `hello.md` to `api.md` (removed in 19).
7. **Add routing: with aityx and Jev, classify the text and route it to
   the appropriate person (orders to Customer Service, product questions
   to Marketing, job applications to HR, and so on), with all the usual
   departments of a large online store. Show the request to aityx and its
   response, as Mortgage Hub does but better: larger, with navigation
   buttons that go exactly to the part of the JSON for each item.**
   **Send** now opens the [routing](routing.md): the API's new
   `POST /api/route` makes one System One call, where Jev answers four
   questions about the message (the topic, as a choice among 13
   departments' topics, and urgency, sensitive data and abuse) and
   `models/routing.json` picks the department, the priority, the hours to
   answer and whether a person reviews it first. Each department has a
   (made-up) person. The screen shows the result, each item with links to
   exactly its JSON (down to the table row that fired), and the aityx
   call in a new viewer: request and response, 14 px Roboto Mono with line
   numbers and colors, three quarters of the window high, full screen on
   demand, and a **Jump to** bar; every jump lands the value's first line
   at the top and marks and explains the value. The key was copied into
   `ContactHub/.env` from Mortgage Hub's (git-ignored), to test against
   the live API.
8. **Add a drop-down of sample complaints to send instead of saying or
   typing them, one for each department.** **Try a sample**, beside
   **Send**, lists one request for each of the 13 departments and two
   for the checks (a card number, an abusive message); picking one fills
   the field. All 15 were routed where expected through the live API. See
   [Request box](request.md#samples).
9. **Fix what the code review found, and never say "Jev" in the app,
   always "aityx".** The app's text, and the routing model's own
   descriptions shown in its JSON, now say aityx; only aityx's own
   identifiers keep the name (`"model": "jev-latest"`, the
   `jev:/answers/...` binding, and `"source": "jev"` in aityx's receipt).
   Fixed: the field is read-only while dictating, and a dictation stopped
   for a sample can no longer overwrite it; a speech model that fails to
   load ends the dictation with an error instead of a spinner that never
   stops; Android release builds get the internet permission; full screen
   opens where the view was scrolled and keeps room for the code on short
   windows; the API's 100 s deadline covers aityx's whole answer and aborts
   the call, and nginx waits 120 s.
10. **Add dates, numbers and figures to the sample requests and to the
    rules, with the usual commerce rules (for example, no automatic refund
    more than a month after the purchase); be creative.** aityx's
    questions can't read numbers, so the API now has an order book of
    made-up orders, dated back from today, and sends the order a message
    names, and today, with each call. A new question asks what the
    customer wants done with their order, and the model applies the
    [store's policy](order-policy.md): refund within 30 days, store
    credit within 60, final sale, damage within 7 days, a 1-year warranty
    on electronics, a 15% restocking fee on electronics after 14 days, a
    person above $500, price drops within 14 days, cancellation before
    shipping, late packages after 10 days, double charges; with the
    amount and the date it's paid by. The routing screen shows **The
    store's policy** with the order's facts and links to the rules that
    fired. **Try a sample** leads with one sample per outcome, and the
    others carry dates and figures. Two topics were sharpened so a broken
    item bought here is a warranty claim, Customer Service's.
11. **Fix what the code review found on the order policy.** The amount
    rule that fired gets its own **Jump to** entry, with its explanation.
    `scripts/model-test.sh` now runs the rules themselves on aityx, with
    fixed facts at each limit of the policy, so a changed window or fee
    fails a test (see [Order policy](order-policy.md#verified)).
12. **Make the aityx call a single pane showing the request and the
    response with labels, as Mortgage Hub does, highlighting the key
    parts; show just the routing decision of the response for now.** The
    Request/Response toggle became one pane: the request, then the
    response's routing decision only (the department answer and the rule
    that fired), each under its header. Every key part is tinted and
    labeled; a jump marks one strongly and explains it. Links to response
    parts no longer shown are left out; **Copy full response** still
    copies all of it. The sample menu is wider, so its second lines fit.
    A marked part stays selected when the page rebuilds (the review found
    it lost its color on a resize). See [Routing](routing.md#the-aityx-call).

## 2026-10-22

13. **Change the app to use a simple, local LLM, such as Ollama with
    qwen3:1.7b, to parse the contact request, and use aityx only for the
    System One decision; make the response easy to understand in the
    app, highlighting the key parts and presenting the JSON in a way
    that is easy to read.** Then, the next day: **remove the LLM part,
    just aityx.** The local model was built and measured (qwen3:1.7b
    read 22 of the 27 samples as labeled in about 0.7 s, qwen3:4b 25 in
    1.7 s) and then taken out: routing is one aityx call again, Jev
    answering the questions and the rules deciding, as before. What
    stays is the readable response: the pane shows a digest of aityx's
    answer (what Jev read, the answers that decide, each without its
    probability map, the receipts of the tables that fired and the
    provenance), with more key parts labeled (what was read, the
    thresholds, the facts, the provenance); long strings, the questions'
    instructions and criteria and the rules' reasons, wrap onto
    unnumbered rows as prose instead of running off the pane; the pane
    is as high as its rows. **aityx's reading of the message** now also
    says what the customer wants done with their order, and the API
    answers `request_kind` at the top level of the routing. A new tool,
    `dart run tool/route_samples.dart`, routes every sample through a
    running API and compares the department with the sample's label.
    See [Routing](routing.md#the-aityx-call).

## 2026-10-23

14. **Use custom favicons for each sample, in the same style and colors
    as aityx but related to each demo.** The tab now shows
    `web/favicon.svg`, the speech bubble with the route cut into it as a
    flat orange glyph with no background, the chosen node a larger
    cutout, as aityx.ai's own favicon is drawn; the PNG tile stays as the
    fallback and the app icons keep it. See
    [App icon](app-icon.md#favicon).

## 2026-10-27

15. **Make the demos efficient enough for a 4-core codespace: serve a
    release build instead of running the Flutter dev server, and compile
    the API**, as Mortgage Hub does. `devbox services up` now serves the
    app's release build with a small native web server
    (`contacthub_api/bin/web_server.dart`: `/app/` from `build/web`,
    `/api/` and `/` proxied to the API, as nginx does under Docker
    Compose) and runs the API compiled with `dart compile exe`, which
    finds `models/routing.json` beside its binary as in the Docker image;
    both come from `scripts/build.sh`, which builds only what changed and
    runs one Flutter web build at a time across the repository. Resident
    memory drops from about 1.2 GB to about 35 MB, and a start after no
    change takes seconds. Hot reload stays with `WEB_MODE=debug` or
    `devbox run web`. See [Development environment](dev-environment.md).

## 2026-10-28

16. **Have the demos prebuilt in the dev container image, ready to boot, and
   push it where anyone can launch it.** Every dev container now runs the
   published image `docker.io/aletyxcode/samples-and-demos-devcontainer`
   (public on Docker Hub, since the organization's GHCR packages can't be
   public), built from `image/Containerfile` with Flutter, process-compose
   and every demo's release web build. A codespace restores the build,
   compiles the API in seconds and starts the services on the image's own
   tools (`DEMOS_TOOLCHAIN=image`, no devbox): every demo answers less than
   four minutes after the request, down from more than ten. See
   [Development environment](dev-environment.md) and `image/README.md`.

## 2026-10-29

17. **Separate the dev containers, images and Codespaces configurations by
    demo group.** Contact Hub now opens in the aityx group's dev
    container, **aityx demos** (`.devcontainer/aityx/`), on the group's
    image `docker.io/aletyxcode/samples-and-demos-aityx` (`bash
    image/build-image.sh aityx`), which starts it with the other aityx
    demos and the index page. Its own dev container,
    `.devcontainer/ContactHub/`, was removed. The start-up log is
    `startup.log` at the repository root. The README's codespace link
    points at the group's container. See [Development
    environment](dev-environment.md).

## 2026-10-30

18. **Add a discreet health indicator at the top right of every demo,
    saying whether the aityx key is set and aityx is reachable and
    answering, with a tooltip.** The API answers `GET /api/aityx` with
    whether it has its key and whether aityx accepts it (an empty request
    to `/v1/systemone`, kept a minute, redirects named as a possible
    login), and the app shows an 8 px dot at the top right of every
    screen: grey while checking, green when ready, red otherwise, with
    why in its tooltip. See [aityx status light](aityx-status.md) and
    `api.md` (removed in 19).

19. **Make the aityx demos run entirely in the browser: no per-demo API,
    the app calls aityx itself, and every demo and the index share one
    origin, so a key set once on the index page is reused by all.** The
    API, `contacthub_api`, is gone; its routing logic (`messageFrom`,
    `routingRequest`, `toRouting`, the departments, the order book) moved
    to [lib/aityx/](../contacthub_app/lib/aityx), the model to the asset
    `assets/models/routing.json`, and its tests to the app's `test/`
    (the real aityx answers in `test/fixtures/aityx/`; the model scenarios
    still tagged `aityx`, which `scripts/model-test.sh` now runs with
    `flutter test`). `AityxRequestRouter` replaces `ApiRequestRouter`: one
    `/v1/systemone` call through the shared package
    [aityx_web](../../packages/aityx_web/README.md), on your key from the
    index page, else the index server's dev key, keeping the screen's
    results, the aityx call and the API's wording where people see it
    (no key: "aityx is not set up: set your key on the index page.", with
    **Set your key**; "aityx rejected the key"; "aityx did not answer";
    "aityx answered HTTP n: detail"). The status light is aityx_web's,
    which checks the same key from the browser. The index server serves
    the release build at `/contacthub/`, built by `scripts/build.sh` with
    `--base-href /contacthub/ --no-web-resources-cdn`. Removed:
    `scripts/api.sh`, `scripts/flutter-web.sh`, `scripts/health-check.sh`,
    `process-compose.yaml`, `compose.yaml`, `docker/`, `.dockerignore` and
    devbox's `web` and `api` scripts. See [Routing](routing.md#calling-aityx),
    [aityx status light](aityx-status.md) and
    [Development environment](dev-environment.md).

20. **Don't say where the key comes from; check that it works against the
    URL and say that.** The status light's tooltip now reads `aityx: ready — the key works with
    <url>` for any key, the user's or the index server's dev key, and a
    dev key aityx refuses reads `aityx answered HTTP n`; neither names
    `.env` or the environment any more. The index page's key section does
    the same.

## 2026-11-03

21. **Separate the demos in games and apps on the index page, then serve
    the index page under /demos and each demo under its own path, such as
    /demos/riverrace, so the demos can be embedded, hidden, in the aityx
    website.** The index page moved from `/` to `/demos/`, where it lists
    Contact Hub under **Apps** (with Mortgage Hub; the games are the other
    group), and the app moved from `/contacthub/` to `/demos/contacthub/`:
    `scripts/build.sh` and `scripts/make.sh` now build with `--base-href
    /demos/contacthub/`, and `AGENTS.md` checks that base in the build.
    The key page the status light and **Set your key** open is
    `/demos/#aityx-key`, and the dev proxy the app uses without a key of
    yours is `/demos/aityx/config` and `/demos/aityx/v1/systemone` (all
    through the shared package, aityx_web). The routing test's dev mode
    runs on the origin `http://localhost:8800/demos/contacthub/` and
    expects the POST at `/demos/aityx/v1/systemone`. The same prefix on a
    static host, such as the aityx website at `https://aityx.ai/demos/`,
    serves the same build. See [Routing](routing.md#calling-aityx),
    [aityx status light](aityx-status.md) and
    [Development environment](dev-environment.md).

## 2026-11-12

22. **Make sure each demo has a link back to "aityx demos"
    (https://aityx.ai/demos), visible but discreet; add it where it is
    missing.** Contact Hub had none. The welcome page gained it under the
    request box, above the version: a left arrow and *aityx demos*, small
    and muted, primary and underlined under the pointer. A tap opens the
    index page, `/demos/` on the page's origin (https://aityx.ai/demos/ on
    the aityx website, the local index in development), in the same tab;
    embedded (`?embed=1`) it isn't shown. It is `AityxDemosLink`, new in the
    shared `aityx_web` package. See [Welcome page](welcome.md).
23. **Remove the "Keep it" option from the index page: always keep the
    key.** The index page's key form lost **Remember on this device** /
    **Only this session**: a key is always saved in `localStorage`, on the
    device, until **Forget key**. The limitation about a session-only key
    not reaching a new tab went with it. See [aityx status
    light](aityx-status.md).
24. **In each demo, make sure the key can be set on the index page and
    read in the demo; but when it isn't set there, let the user set it in
    the demo: where the demo already asks for it, or just above the aityx
    call, or on the opening page. With a key set, show nothing at all;
    without one, a small, discreet form with the key and optionally the
    URL, and at the bottom a link to the aityx console to make one.** The
    shared package gained `AityxKeyPrompt`, a form that shows only while
    there is no key (neither the user's nor the index server's dev key)
    and takes no room otherwise: the key, the URL (optional), **Save**,
    and **Get a key in the aityx console**. **Save** checks the key with
    aityx as the index page does and saves only one aityx accepts, in the
    same `localStorage` entries, so the index page and every other demo
    use it too. The welcome page shows it above the request box. On the
    routing screen, a request that found no key shows it above **Try
    again**, in place of the **Set your key** button that opened the index
    page; saving a key routes the request again. A key set on the index
    page is read as before. See [The key form](aityx-key.md).

23. **In this and all demos, let the key be changed without going back to
    the index, inside the demo itself, with the same mechanism, so the key
    works for all demos.** A tap on the status light now opens the key
    panel over the app instead of the index page's key section: the key in
    use, a field for a new one, **Check and save**, **Forget key** and
    **Close** ([The key form](aityx-key.md#changing-the-key)). It saves
    where the index page does, so every demo uses the key. The messages
    that sent people to the index page now point to the light.

## 2026-12-18

25. **In the aityx console, the microphone failed with "Failed to construct
    'Worker': Script at 'https://console.aityx.ai/demos/contacthub/voice/moonshine-worker.js'
    cannot be accessed from origin 'null'"; fix it.** The console serves
    each demo with `Content-Security-Policy: sandbox allow-scripts`, so the
    page has no origin of its own. There the browser refuses the
    microphone itself (`getUserMedia` fails with "SecurityError: Invalid
    security origin", whatever the frame allows; checked in Chrome with
    the same header), so no engine can dictate: starting the worker from a
    blob only moved the failure to the microphone. `voice.js` now says
    `unsupported` on such a page, and the mic is hidden, as in the native
    apps. See [Request box](request.md).
