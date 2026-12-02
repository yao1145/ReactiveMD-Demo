# 一页看懂当天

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
