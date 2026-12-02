# 状态与引导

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
