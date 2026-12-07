<!-- reactive-md: local-draft-4 + macros -->
# Workshop macros

Macros reuse one block of controls across several places. The rooms call a picker independently; the desks nest a counter inside a desk macro.

<toggle bind="evening" label="Evening sessions">
<computed name="sessions" value="{{ evening ? ['Book repair', 'Lamp repair'] : ['Bike repair', 'Tool repair'] }}">

<use macro="room-picker" title="West room" choices="{{ sessions }}" bind-session="west">
<use macro="room-picker" title="East room" choices="{{ sessions }}">

West room selected **{{ west }}**.

Change the east room’s selection and seat count. Export interactive HTML using the current preview, then open the downloaded file to resume both rooms. Reset the east room to return its private controls to their author defaults.

## Nested desks

A macro can call another macro. Each desk passes a bike limit into two counters and maps both outputs to document parameters.

<toggle bind="busy" label="Busy weekend">
<computed name="bikeLimit" value="{{ busy ? 6 : 3 }}">

<use macro="desk" title="Front desk" limit="{{ bikeLimit }}" bind-bikes="frontBikes" bind-lamps="frontLamps">
<use macro="desk" title="Back desk" limit="{{ bikeLimit }}" bind-bikes="backBikes" bind-lamps="backLamps">

Front desk booked **{{ frontBikes + frontLamps }}** repairs. Back desk booked **{{ backBikes + backLamps }}** repairs.

<macro name="room-picker" params="title, choices" outputs="session">
## {{ title }}

<panel title="{{ title }}">
<select bind="session" label="Session" options="{{ choices }}">
</select>
<number bind="seats" label="Reserved seats" initial="1" min="1" max="12">
Reserved **{{ seats }}** seats.
</panel>
</macro>

<macro name="desk" params="title, limit" outputs="bikes, lamps">
## {{ title }}

<panel title="{{ title }} intake">
<use macro="repair-counter" label="Bikes" limit="{{ limit }}" bind-count="bikes">
<use macro="repair-counter" label="Lamps" limit="{{ limit }}" bind-count="lamps">
This desk booked **{{ bikes + lamps }}** items.
</panel>
</macro>

<macro name="repair-counter" params="label, limit" outputs="count">
<number bind="count" label="{{ label }}" initial="0" min="0" max="{{ limit }}">
</macro>
