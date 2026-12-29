# syncmedia

## (Sphinx extension for audio transcripts)

This extension defines two user-facing elements:

* `syncmedia` directive, which declares audio source (URL) for subsequent `sync` points. It takes a few options:

   - `show`: whether the source itself should be shown in the document; this is a large loudspeaker in HTML, and QR code in LaTeX (with URL on the side). Off by default.
   - `offset`: time (in seconds or hh:mm:ss) which will be added to `sync` marks when starting playback. Zero by default.
   - `provider`: `playerjs` embeds the URL in an iframe controlled via [player.js](https://github.com/embedly/player.js). Selected automatically for Bunny Stream (`https://iframe.mediadelivery.net/embed/…`), so only needed for other hosts. Other URLs are played by Vidstack (YouTube, Vimeo, video files) or WaveSurfer (audio files). WaveSurfer needs to read the file from JavaScript; if the other site does not allow that (CORS), a plain `<audio>` element is used instead, without waveform.

   - `duration`: free-form informative string; accepted, but not used at the moment.

* `sync` role, taking a timestamp as parameter (e.g. `1:03:43` or `3:45`). The parameters must be non-decreasing. The sync role renders in the output as follows:

   - in HTML, it is a smaller hyperlink; when clicked, audio player will start at the position; there is some JavaScript which will (attempt to) highlight the currently played position, between adjacent `sync` marks.

     - The timestamps can be hidden by cklicking the chronometer icon in the page heading (when using the sphinxbook theme); this is useful to copy the text for further processing.

   - in LaTeX, clickable margin-note will be added to the output, so that it can be clicked when the PDF is viewed electronically.

## Notes

* The audio player in HTML will position itself in the header of the page. This will very likely work only with the `sphinxbook` theme.
* When sync points are hidden, the highlight of the current section will not work.
* There is no guarantee about anything whatsoever.
