# Status guidance

The same headcount drives a status badge, a tooltip and a three-way recommendation. The conditional chain shows exactly one branch, evaluated in source order.

<slider bind="people" label="People" initial="6" min="1" max="30" color="#2563eb">

<p align="center"><badge tone="{{ people >= 20 ? 'warning' : 'success' }}">{{ people >= 20 ? 'Large group' : 'Room fits' }}</badge></p>

<if when="{{ people < 5 }}">
<alert title="Small group">One volunteer can host the whole session.</alert>
</if>
<else when="{{ people < 15 }}">
<alert tone="success" title="Standard room">Use the main room and keep the quiet corner open.</alert>
</else>
<else>
<alert tone="warning" title="Split the group">Run two parallel benches and ask for a second lead.</alert>
</else>

At <tooltip text="Twenty people is the point where the main room runs out of seats.">20 people</tooltip> or more, split the group.

<section color="#45536f">
Keep the entrance clear. <text color="#a2273a">**A visitor should see the queue before joining it.**</text>
</section>

<text size="20" font="serif">Check in at the front desk</text> · Desk code <text font="mono">FD-01</text>

<accordion label="Handover questions">
<disclosure label="What if more people arrive?" open>
Hand out timed return slots instead of turning people away.
</disclosure>
<disclosure label="When do we cancel a bench?">
When the lead cannot come, drop that bench and redistribute visitors at triage.
</disclosure>
</accordion>
