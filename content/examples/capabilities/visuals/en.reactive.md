# The day on one page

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
