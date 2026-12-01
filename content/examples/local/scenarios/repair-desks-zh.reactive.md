<!-- reactive-md: local-draft-4 + macros -->
# 维修工位

<toggle bind="busy" label="繁忙周末">
<computed name="bikeLimit" value="{{ busy ? 6 : 3 }}">

<use macro="desk" title="前台工位" limit="{{ bikeLimit }}" bind-bikes="frontBikes" bind-lamps="frontLamps">
<use macro="desk" title="后台工位" limit="{{ bikeLimit }}" bind-bikes="backBikes" bind-lamps="backLamps">

前台已登记 **{{ frontBikes + frontLamps }}** 件维修。后台已登记 **{{ backBikes + backLamps }}** 件。

两个工位复用同一套登记界面。调用把自行车上限作为表达式传入，两个输出分别映射到文档参数，嵌套计数器各自保留数值。

<macro name="desk" params="title, limit" outputs="bikes, lamps">
## {{ title }}

<panel title="{{ title }}登记">
<use macro="repair-counter" label="自行车" limit="{{ limit }}" bind-count="bikes">
<use macro="repair-counter" label="台灯" limit="{{ limit }}" bind-count="lamps">
本工位已登记 **{{ bikes + lamps }}** 件。
</panel>
</macro>

<macro name="repair-counter" params="label, limit" outputs="count">
<number bind="count" label="{{ label }}" initial="0" min="0" max="{{ limit }}">
</macro>
