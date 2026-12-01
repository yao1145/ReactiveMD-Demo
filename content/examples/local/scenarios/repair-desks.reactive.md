<!-- reactive-md: local-draft-4 + macros -->
# Repair desks

<toggle bind="busy" label="Busy weekend">
<computed name="bikeLimit" value="{{ busy ? 6 : 3 }}">

<use macro="desk" title="Front desk" limit="{{ bikeLimit }}" bind-bikes="frontBikes" bind-lamps="frontLamps">
<use macro="desk" title="Back desk" limit="{{ bikeLimit }}" bind-bikes="backBikes" bind-lamps="backLamps">

Front desk booked **{{ frontBikes + frontLamps }}** repairs. Back desk booked **{{ backBikes + backLamps }}** repairs.

Both desks reuse one intake layout. The call passes the bike limit as an expression, the two outputs map to document parameters, and each nested counter keeps its own value.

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
