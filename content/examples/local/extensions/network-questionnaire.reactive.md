<!-- reactive-md: local-draft-4 -->
# Bitcoin questionnaire

This page combines a live BTC/USDT quote with a network questionnaire. Three host-granted channels meet here: `binance` feeds the quote card, `answers` carries your reply, and `results` feeds the two live tallies. The document contains only the channel names; the host owns endpoints, request headers, validation, reconnect policy and the in-memory store.

## Live quote

<bitcoin label="BTC/USDT">

The card shows the latest spot price, the 24-hour change, high, low and turnover. It subscribes when visible, releases the channel when hidden or when the preview switches to static mode, and reconnects after drops. A host that grants no `binance` channel shows "No live channel" instead of a stale price.

## Reply with your bitcoin outlook

One response per person is enough. The comment is optional.

<select bind="choice" label="Will BTC/USDT rise over the next 24 hours?" initial="yes">
<option value="yes">Yes, higher than now</option>
<option value="no">No, flat or lower</option>
</select>
<textarea bind="comment" label="Comment" rows="3" max-length="2000" placeholder="Your 24-hour target, entry plan or reasoning">
<submit-button channel="answers" fields="choice comment" label="Send response">

The button sends `choice` and `comment` as one snapshot through `answers`. If the status says the result is unconfirmed, press **Send response** again with the fields unchanged. The retry reuses the same idempotency key, so the host counts the response once. Editing either field starts a new submission.

`channel` names a channel the host has opened. The document cannot add one. Here the host maps `answers` to an HTTP POST endpoint, supplies a participant header, and validates the payload before it stores anything.

## Live tally

Both panels subscribe to `results` and show the same yes/no counts for the 24-hour outlook. The stream carries those counts only; comments stay in the server's store and never appear in a tally.

<toggle bind="first" label="Show live tally" initial="true">
<toggle bind="second" label="Show second tally" initial="true">

<if when="{{ first }}">
<survey-tally label="Live tally">
</if>

<if when="{{ second }}">
<survey-tally label="Second tally">
</if>

Both panels share one SSE connection. Hiding one leaves the stream open for the other; hiding both closes it. Turning a panel back on reconnects and receives the current counts.

## What the host provides

The Demo grants all three channels:

- `binance` is a WebSocket subscription to Binance's public spot market mirror. The host adapter validates each quote and retries after disconnects; this channel is available in development and production.
- `answers` accepts a POST with a JSON body such as `{"choice": "yes", "comment": "Target 100k by Friday."}`. The local Demo server checks the participant header, idempotency key, request size and payload shape before it stores the reply and increments the count.
- `results` is a Server-Sent Events stream carrying `{"yes": 0, "no": 0}` after each accepted answer.

The local server keeps votes and comments in memory and clears them when it restarts. The production site has no `answers` or `results` server, so the submit button stays disabled and the tallies show the local-Demo notice. The `binance` quote keeps working in production.

## Payload and validation

`fields="choice comment"` lists the public writable bindings in the snapshot. Host code decides whether the payload is acceptable: in this Demo, `choice` must be `yes` or `no`, and `comment` must be a string of at most 2000 characters. A rejected payload leaves the counts unchanged and the button reports the reason. The document displays the outcome; the host enforces the rule.
