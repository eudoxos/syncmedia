# Embedded (iframe) videos in syncmedia

Status: implemented for player.js (Bunny Stream). Paths are relative to the syncmedia repository root.

## Question

Can iframe videos such as
`https://iframe.mediadelivery.net/embed/793612/2027c8cb-662e-41fa-96d6-ee5d4b545dc6`
be used with syncmedia, without access to the media file? Text sync needs the
playing state and position.

## Judge each provider case by case

The page cannot look inside a cross-origin iframe. It only learns what the
embedded player sends through `postMessage`, so support depends on the provider:

- Bunny Stream (`iframe.mediadelivery.net`): player.js.
- YouTube, Vimeo: own APIs, already wrapped by Vidstack.
- Others: player.js, an own API, or nothing. Without an API the video can be
  shown, but there is no highlighting or timestamp seeking.

## Bunny Stream

Docs: https://bunny.net/docs/stream/playback-api.md
Library: `//assets.mediadelivery.net/playerjs/playerjs-latest.min.js`

| Need | player.js |
|---|---|
| Playing or paused | `play`, `pause`, `ended` events (also `getPaused(cb)`) |
| Position | `timeupdate` event (`seconds`, `duration`), `getCurrentTime(cb)` |
| Jump to a timestamp | `setCurrentTime()`, `play()` |
| Pause other players | `pause()` |

Commands work only after the `ready` event.

## Implementation outline (`static/syncmedia.js`)

A third media type, e.g. `playerjs`, next to `wavesurfer` and `vidstack`:

- `getMediaType()`: select it for `iframe.mediadelivery.net`.
- `makePlayer()`: create the iframe, wait for `ready`.
- Getters are callback-based: store position and playing state from events;
  `getCurrentTime()` reads the stored values (-1 when not playing).
- `play` event: pause the other players.
- `timestampClicked()`, `pause()`: one more `case` each.
- CSS: size the iframe; a sticky 16:9 player can cover much of a phone screen.

The `.. syncmedia::` directive and `:sync:` role should work unchanged.

## To check

- Domain restrictions on the Bunny library: the site (and `localhost` for
  testing) must be allowed; keep
  `referrerpolicy="strict-origin-when-cross-origin"` on the iframe.
- Signed, expiring URLs cannot be kept valid by a static page.
- Add `?autoplay=false` to the embed URL to avoid playback on page load.
- Multiple players with the same `src` can confuse player.js; make them unique.
- Needs testing in a real browser.
