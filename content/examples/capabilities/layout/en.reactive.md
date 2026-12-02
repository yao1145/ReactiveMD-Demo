# Runbook layout

Long documents need structure: tabbed pages for each reader, cards for parallel details, a short step sequence for the opening, and links that move people to the right section.

<anchor id="layout-top">

<jump to="layout-steps" appearance="button" color="#2563eb">Skip to the opening steps</jump>

<tabs label="Who is reading?">
<tab label="Visitor">
Bring the item and <tooltip text="A short note about what you have already tried saves time at triage.">a note about what you tried</tooltip>.
</tab>
<tab label="Volunteer">
<steps label="Opening sequence" bind="openingStep" initial="unlock">
<step label="Unlock and set up" value="unlock">
Set out the tool kit and test every bench.
</step>
<step label="Brief the team" value="brief">
Walk through the route and the triage questions.
</step>
</steps>
</tab>
<tab label="Organizer">
<grid columns="2">
<card title="Budget">
<slider bind="budget" label="Spending limit (USD)" initial="900" min="100" max="2000" step="50">
</card>
<card title="Headcount">
<number bind="expected" label="Expected visitors" initial="24" min="0" max="80">
</card>
</grid>
</tab>
</tabs>

<anchor id="layout-steps">

## Opening steps

Current step: **{{ openingStep == 'unlock' ? 'unlock and set up' : 'brief the team' }}**. Limit: **{{ budget }} USD**; expected **{{ expected }}** visitors.

<panel title="Bench controls">
<slider bind="bench" label="Bench minutes" initial="45" min="15" max="90" step="15">
</panel>

<jump to="layout-top" appearance="link">Back to the top</jump>
