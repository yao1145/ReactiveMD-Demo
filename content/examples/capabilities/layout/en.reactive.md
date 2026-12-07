# Runbook layout

Long documents need structure: tabbed pages for each reader, cards for parallel details, a short step sequence for the opening, and links that move people to the right section. The day view adds a timetable and route diagram to the same runbook.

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

## The day on one page

The timetable shows when each block runs; the route diagram shows where visitors go. Selecting a stop updates the note below.

<timeline title="Saturday timetable">
| Task | Start | Duration | Notes |
| --- | ---: | ---: | --- |
| Set up and brief | 0 | 60 | Benches tested, volunteers briefed |
| Doors open | 60 | 15 | Welcome desk runs the queue |
| Morning repairs | 75 | 120 | Three benches in parallel |
| Close and debrief | 330 | 30 | Record outcomes and missing parts |
</timeline>

<diagram bind="stop" initial="checkin" label="Visitor route">
<node id="checkin" label="Welcome">
The desk checks the booking and gives each visitor a number.
</node>
<node id="triage" label="Triage">
A volunteer asks what is broken and whether the item can stay.
</node>
<node id="repair" label="Repair">
The bench decides whether the item leaves fixed or needs a part.
</node>
<edge from="checkin" to="triage" label="Queue">
<edge from="triage" to="repair" label="Assign">
</diagram>

Selected stop: **{{ stop }}**.

<if when="{{ stop == 'triage' }}">
<alert title="Ask three questions">What is broken, what have you tried, and can you leave it for an hour?</alert>
</if>

<jump to="layout-top" appearance="link">Back to the top</jump>
