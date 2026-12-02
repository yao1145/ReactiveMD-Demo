# Session tools

Run the bench itself: count repaired items, time a slot, tick the safety checks and watch the day's progress. Each tool keeps its own state, so resetting one card leaves the others running.

<panel title="Bench counter">
<counter bind="repaired" label="Items repaired" initial="2" min="0" max="20">
<progress label="Day target" value="{{ repaired / 12 * 100 }}" color="#167875">
</panel>

<grid columns="2">
<card title="Repair slot">
<timer label="Bench timer" duration="30">
Start the clock when a repair begins and reset it for the next visitor.
</card>
<card title="Safety check">
<checklist bind="checks" label="Before switching on" color="#167875">
- [x] Unplug the item
- [ ] Check the cable
- [ ] Photograph the fault
</checklist>
</card>
</grid>

**{{ repaired }}** items repaired; **{{ len(checks) }}** safety checks ticked.

<quiz type="choice" label="A lamp fails the cable check. What comes first?" answer="ask" explanation="A damaged cable is replaced before any power test, so the item goes back to triage.">
<option value="ask">Ask the visitor for the spare cable</option>
<option value="test">Test it anyway</option>
</quiz>

<quiz type="number" label="The bench timer starts at 30 minutes. How many minutes remain halfway through?" answer="15" tolerance="0">
</quiz>
