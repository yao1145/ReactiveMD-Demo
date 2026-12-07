# 手册版式

长文档需要结构：给不同读者分标签页，用卡片并排展示细节，用简短的分步串起开场流程，再用跳转把读者送到对应章节。当天视图在同一份手册里加入时间表和动线图。

<anchor id="layout-top">

<jump to="layout-steps" appearance="button" color="#2563eb">跳到开场步骤</jump>

<tabs label="谁在读？">
<tab label="访客">
带上物品，以及 <tooltip text="写清已经尝试过的办法，可以节省分诊时间。">一张自助说明</tooltip>。
</tab>
<tab label="志愿者">
<steps label="开场流程" bind="openingStep" initial="unlock">
<step label="开门与布置" value="unlock">
摆出共用工具箱，测试每一张工位。
</step>
<step label="团队简报" value="brief">
走一遍动线和分诊问题。
</step>
</steps>
</tab>
<tab label="组织者">
<grid columns="2">
<card title="预算">
<slider bind="budget" label="支出上限（元）" initial="900" min="100" max="2000" step="50">
</card>
<card title="人数">
<number bind="expected" label="预计访客" initial="24" min="0" max="80">
</card>
</grid>
</tab>
</tabs>

<anchor id="layout-steps">

## 开场步骤

当前步骤：**{{ openingStep == 'unlock' ? '开门与布置' : '团队简报' }}**。支出上限 **{{ budget }} 元**，预计 **{{ expected }}** 位访客。

<panel title="工位控件">
<slider bind="bench" label="工位时长（分钟）" initial="45" min="15" max="90" step="15">
</panel>

## 一页看懂当天

时间轴显示各环节何时进行，动线图显示访客去哪里。选中一个节点，下方的提示随之更新。

<timeline title="周六时间表">
| 事项 | 开始 | 时长 | 说明 |
| --- | ---: | ---: | --- |
| 布置与简报 | 0 | 60 | 测试工位，志愿者完成简报 |
| 开门 | 60 | 15 | 接待台维持队伍 |
| 上午维修 | 75 | 120 | 三条工位并行 |
| 收尾与复盘 | 330 | 30 | 记录结果和缺失配件 |
</timeline>

<diagram bind="stop" initial="checkin" label="访客动线">
<node id="checkin" label="接待">
接待台核对预约，给每位访客一个编号。
</node>
<node id="triage" label="分诊">
志愿者询问故障情况，以及物品能否寄存。
</node>
<node id="repair" label="维修">
工位决定物品当场修好，还是需要等待配件。
</node>
<edge from="checkin" to="triage" label="排队">
<edge from="triage" to="repair" label="分配">
</diagram>

当前节点：**{{ stop }}**。

<if when="{{ stop == 'triage' }}">
<alert title="问三个问题">哪里坏了、已经试过什么、能否寄存一小时？</alert>
</if>

<jump to="layout-top" appearance="link">回到顶部</jump>
