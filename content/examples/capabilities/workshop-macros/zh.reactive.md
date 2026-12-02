<!-- reactive-md: local-draft-4 + macros -->
# 工作坊教室

<toggle bind="evening" label="晚间场次">
<computed name="sessions" value="{{ evening ? ['书籍修复', '台灯维修'] : ['自行车维修', '工具维修'] }}">

<use macro="room-picker" title="西教室" choices="{{ sessions }}" bind-session="west">
<use macro="room-picker" title="东教室" choices="{{ sessions }}">

西教室选择了 **{{ west }}**。

修改东教室的场次和预留人数。选择当前预览并导出交互 HTML，打开下载文件即可继续操作两个教室。重置东教室可将它的私有控件恢复为作者设置的初值。

<macro name="room-picker" params="title, choices" outputs="session">
## {{ title }}

<panel title="{{ title }}">
<select bind="session" label="场次" options="{{ choices }}">
</select>
<number bind="seats" label="预留人数" initial="1" min="1" max="12">
已预留 **{{ seats }}** 个座位。
</panel>
</macro>
