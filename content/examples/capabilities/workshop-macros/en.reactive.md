<!-- reactive-md: local-draft-4 + macros -->
# Workshop rooms

<toggle bind="evening" label="Evening sessions">
<computed name="sessions" value="{{ evening ? ['Book repair', 'Lamp repair'] : ['Bike repair', 'Tool repair'] }}">

<use macro="room-picker" title="West room" choices="{{ sessions }}" bind-session="west">
<use macro="room-picker" title="East room" choices="{{ sessions }}">

West room selected **{{ west }}**.

Change the east room’s selection and seat count. Export interactive HTML using the current preview, then open the downloaded file to resume both rooms. Reset the east room to return its private controls to their author defaults.

<macro name="room-picker" params="title, choices" outputs="session">
## {{ title }}

<panel title="{{ title }}">
<select bind="session" label="Session" options="{{ choices }}">
</select>
<number bind="seats" label="Reserved seats" initial="1" min="1" max="12">
Reserved **{{ seats }}** seats.
</panel>
</macro>
