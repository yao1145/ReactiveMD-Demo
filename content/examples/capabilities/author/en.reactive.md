<!-- reactive-md: local-draft-4 -->
<css>
h1 {
  border-block-end: 3px solid #0f766e;
  padding-block-end: 0.35em;
}
</css>

# Author extensions

Three optional capabilities extend the document itself: document CSS, document JavaScript and extended HTML. Each one takes effect only while the host enables it.

## Author CSS

The opening `<css>` block styles this heading. The slider's `css` attribute sets its width and adds a colored border.

<slider bind="copies" label="Copies" initial="2" min="1" max="12"
        css="max-width: 24rem; border-inline-start: 4px solid #0f766e; padding-inline-start: 1rem">

Print order: **{{ copies }}** copies. Total at 12 USD each: **{{ copies * 12 }} USD**.

Turn off **CSS** under **Developer tools → HTML** and move the slider again. The order total still updates.

## Author JavaScript

Try the stamp counter, then turn on **JavaScript** under **Developer tools → HTML**. The script sets the count to 3 and makes the increase button add two stamps. The decrease button still removes one.

<counter bind="stamps" label="Stamps" initial="1" min="0" max="20" action-id="stamp-card">

Stamps collected: **{{ stamps }}**.

<javascript>
await rmd.set("stamps", 3);

rmd.handleAction("stamp-card", "increment", async () => {
  const stamps = await rmd.get("stamps");
  await rmd.set("stamps", Math.min(stamps + 2, 20));
});
</javascript>

## Extended HTML

Turn on **Extended HTML** under **Developer tools → HTML** to see a definition list and a self-contained notice embedded with `<iframe srcdoc>`.

<dl>
  <dt>Pickup window</dt>
  <dd>Saturday, 10:00–12:00</dd>
  <dt>What to bring</dt>
  <dd>Your confirmation number</dd>
</dl>

<iframe title="Pickup desk notice" srcdoc="<p>Pickup desk: Room 204.</p>"></iframe>

<toggle bind="reminder" label="Pickup reminder">

Reminder: **{{ reminder ? 'on' : 'off' }}**. Try the switch with Extended HTML on or off.
