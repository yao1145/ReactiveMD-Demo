# 现场工具

把工位本身跑起来：统计修好的物品、给一次维修计时、勾选安全检查，并观察当天的进度。每张卡片各自保存状态，重置其中一张不会影响其他卡片。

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
