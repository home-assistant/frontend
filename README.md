# Home Assistant Frontend

This is the repository for the official [Home Assistant](https://home-assistant.io) frontend.

[![Screenshot of the frontend](https://raw.githubusercontent.com/home-assistant/frontend/master/docs/screenshot.png)](https://demo.home-assistant.io/)

- [View demo of Home Assistant](https://demo.home-assistant.io/)
- [More information about Home Assistant](https://home-assistant.io)
- [Frontend development instructions](https://contributors.home-assistant.io/frontend/development/)

## Development

- Initial setup: `script/setup`
- Development: [Instructions](https://contributors.home-assistant.io/frontend/development/)
- Production build: `pnpm build`
- Gallery: `cd gallery && script/develop_gallery`

## Frontend development

### Companion native audio (proposed)

The media browser offers **This device (app)** alongside the existing browser target
when Companion advertises `nativeAudio: { version: 1, queue: true }` and injects
`window.companionAudio`. Other clients keep their existing player choices.
The **This device (app)** target is local to the page, not the server-side Companion
`media_player` entity. Core exposes that separate entity for remote control through
standard Home Assistant `media_player` services.

Browse and search use the same Media Source APIs as browser playback. Selecting audio
resolves it through the existing common path and hands it to Companion. The media browser
currently accepts `audio/*` results for this target; select the browser for other media.
Starting browser or server playback stops the Home Assistant page's native session first.
Merely changing the selected target does not stop background audio.

On a desktop, users can instead select the Companion phone's server-side `media_player`
entity as the output. Standard `play_media` sends the selected URL or Media Source item to
the phone; browsing content stored on the phone itself is not supported.

`src/external_app/native_audio.ts` defines the versioned bridge and client.
`src/panels/media-browser/native-media-player.ts` adapts native state and controls for
the media bar. The matching iOS implementation lives in `Sources/App/Frontend/NativeAudio`
in the Companion repository. No HTML audio APIs are replaced.

Providers retain control of the song list and ordering. A queue contains lightweight
entries with unique IDs, metadata and optional HTTP(S) playback resources, not audio
data. The logical queue can be handed off independently of the current/next native
preparation window. Each resource may include an `expires_at` timestamp in Unix seconds.

Queue mutations carry the session ID and last observed queue revision. An outdated
writer receives an error instead of overwriting newer changes. Playback state has a
separate monotonic sequence so delayed responses cannot restore a previous session.
State and queue metadata responses must not contain resource URLs.

Disposing a frontend client only removes its observers; it does not stop native
playback. Automatic background transitions still require valid, already handed-off
resources. Missing or expired resources must be reported explicitly, not silently
skipped or assumed resolvable by suspended webpage JavaScript.

HTTPS iframe applications can use the same injected API without site-specific adapters.
Their first queue handoff requests native user consent; `authorize` reconnects to an
existing same-origin queue after page reload. The native implementation determines which
media access contexts it can transfer. Public audio and authenticated progressive audio
are supported paths, not a promise that every URL playable in WebKit works natively.
Protected HLS/live streams and unsupported access contexts produce explicit errors.

### Classic environment

A complete guide can be found at the following [link](https://www.home-assistant.io/developers/frontend/). It describes a short guide for the build of project.

## License

Home Assistant is open-source and Apache 2 licensed. Feel free to browse the repository, learn and reuse parts in your own projects.

We use [BrowserStack](https://www.browserstack.com) to test Home Assistant on a large variety of devices.

[![Home Assistant - A project from the Open Home Foundation](https://www.openhomefoundation.org/badges/home-assistant.png)](https://www.openhomefoundation.org/)
