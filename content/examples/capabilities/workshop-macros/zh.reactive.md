<!-- reactive-md: local-draft-4 + macros -->
# 工作坊宏

宏把一组控件复用到多个位置。教室示例独立调用同一个选择器；工位示例在工位宏里继续嵌套计数器宏。

<toggle bind="evening" label="晚间场次">
<computed name="sessions" value="{{ evening ? ['书籍修复', '台灯维修'] : ['自行车维修', '工具维修'] }}">

<use macro="room-picker" title="西教室" choices="{{ sessions }}" bind-session="west">
<use macro="room-picker" title="东教室" choices="{{ sessions }}">

西教室选择了 **{{ west }}**。

修改东教室的场次和预留人数。选择当前预览并导出交互 HTML，打开下载文件即可继续操作两个教室。重置东教室可将它的私有控件恢复为作者设置的初值。

## 工位嵌套

宏可以调用另一个宏。每个工位把自行车上限传给两个计数器，并把两个输出映射到文档参数。

<toggle bind="busy" label="繁忙周末">
<computed name="bikeLimit" value="{{ busy ? 6 : 3 }}">

<use macro="desk" title="前台工位" limit="{{ bikeLimit }}" bind-bikes="frontBikes" bind-lamps="frontLamps">
<use macro="desk" title="后台工位" limit="{{ bikeLimit }}" bind-bikes="backBikes" bind-lamps="backLamps">

前台已登记 **{{ frontBikes + frontLamps }}** 件维修。后台已登记 **{{ backBikes + backLamps }}** 件。

<macro name="room-picker" params="title, choices" outputs="session">
## {{ title }}

<panel title="{{ title }}">
<select bind="session" label="场次" options="{{ choices }}">
</select>
<number bind="seats" label="预留人数" initial="1" min="1" max="12">
已预留 **{{ seats }}** 个座位。
</panel>
</macro>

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
