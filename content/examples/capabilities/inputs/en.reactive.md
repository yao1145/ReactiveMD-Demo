# Intake form

One form feeds the welcome desk: who is coming, what they are bringing, when they arrive and how long the bench needs. Every answer is a control, and the validation message reads the same values.

<panel title="Visitor intake">
<input bind="visitor" label="Visitor name" initial="Iris" placeholder="Who is bringing the item?">
<textarea bind="problem" label="What needs repair?" initial="The lamp flickers when it warms up." rows="2">
<date bind="visitDay" label="Visit date" initial="2026-11-14">
<input bind="email" label="Email" type="email" placeholder="For the follow-up note">
<toggle bind="dropOff" label="Leaving the item for an hour">
<checkbox bind="partBrought" label="Spare part brought" color="#167875">
</panel>

<panel title="Item and session">
<number bind="items" label="Items" initial="1" min="1" max="5">
<slider bind="benchMinutes" label="Bench minutes needed" initial="30" min="15" max="90" step="15">
<select bind="category" label="Category" initial="lamp">
<option value="lamp">Lamp</option>
<option value="kettle">Kettle</option>
<option value="toy">Toy</option>
</select>
<choices bind="skill" label="Volunteer skill">
<option value="electrical">Electrical</option>
<option value="mechanical">Mechanical</option>
</choices>
<radio-group bind="priority" label="Priority" initial="normal">
<option value="normal">Normal</option>
<option value="urgent">Urgent</option>
</radio-group>
<multi-select bind="parts" label="Parts to check" max-selected="3">
<option value="plug">Plug</option>
<option value="cable">Cable</option>
<option value="switch">Switch</option>
</multi-select>
<range-slider label="Preferred window" bind-start="fromHour" bind-end="toHour" initial-start="10" initial-end="12" min="9" max="17" step="1">
<coordinate label="Drop-off point (metres)" bind-x="dropX" bind-y="dropY" initial-x="2" initial-y="3" x-min="0" x-max="10" y-min="0" y-max="10" step="0.5">
</panel>

**{{ visitor }}** arrives on **{{ visitDay }}** with **{{ items }}** item{{ items == 1 ? '' : 's' }}: {{ problem }}.

Window: **{{ fromHour }}:00–{{ toHour }}:00**, about **{{ benchMinutes }}** minutes per item, at ({{ dropX }}, {{ dropY }}).

<validation when="{{ partBrought || !dropOff }}" message="Items staying for an hour need a spare part. Tick “Spare part brought” or switch off the drop-off." fields="partBrought dropOff">
