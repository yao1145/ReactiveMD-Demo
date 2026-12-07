# 现场流程

把工位本身跑起来：统计修好的物品、给一次维修计时、勾选安全检查，并让场地安排随人数变化。每张卡片各自保存状态，重置其中一张不会影响其他卡片。

<panel title="工位计数">
<counter bind="repaired" label="已修好物品" initial="2" min="0" max="20">
<progress label="当日目标" value="{{ repaired / 12 * 100 }}" color="#167875">
</panel>

<grid columns="2">
<card title="维修时段">
<timer label="工位计时" duration="30">
维修开始时启动计时，接待下一位访客前重置。
</card>
<card title="安全检查">
<checklist bind="checks" label="通电之前" color="#167875">
- [x] 拔掉电源
- [ ] 检查线缆
- [ ] 拍下故障部位
</checklist>
</card>
</grid>

已修好 **{{ repaired }}** 件物品，完成 **{{ len(checks) }}** 项安全检查。

<quiz type="choice" label="台灯没通过线缆检查，第一步做什么？" answer="ask" explanation="损坏的线缆要先更换，再做通电测试，因此物品会回到分诊台。" >
<option value="ask">向访客询问备用线缆</option>
<option value="test">仍然先通电测试</option>
</quiz>

<quiz type="number" label="工位计时从 30 分钟开始倒数，过半时还剩多少分钟？" answer="15" tolerance="0">
</quiz>

## 状态与引导

同一份人数数据驱动状态标签、悬停说明和三选一建议。条件链按源顺序求值，只显示第一个命中的分支。

<slider bind="people" label="人数" initial="6" min="1" max="30" color="#2563eb">

<p align="center"><badge tone="{{ people >= 20 ? 'warning' : 'success' }}">{{ people >= 20 ? '人数较多' : '场地合适' }}</badge></p>

<if when="{{ people < 5 }}">
<alert title="小班">一位志愿者就能带完整场。</alert>
</if>
<else when="{{ people < 15 }}">
<alert tone="success" title="标准教室">使用主教室，保留安静角落。</alert>
</else>
<else>
<alert tone="warning" title="分组进行">开两条并行工位，并再请一位负责人。</alert>
</else>

人数达到 <tooltip text="主教室坐满 20 人，再多就需要分流。">20 人</tooltip> 时，请分组进行。

<section color="#45536f">
保持入口畅通。<text color="#a2273a">**访客应当先看到队伍，再加入队伍。**</text>
</section>

<text size="20" font="serif">前台签到</text> · 工位编号 <text font="mono">FD-01</text>

<accordion label="交接问题">
<disclosure label="来的人比预期多怎么办？" open>
发放分时回访号，而不是把人拒之门外。
</disclosure>
<disclosure label="什么时候撤掉一个工位？">
负责人来不了时，从安排里去掉该工位，并在分诊台重新分配访客。
</disclosure>
</accordion>
