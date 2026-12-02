# 登记表单

一张表单交给接待台：谁来、带什么、什么时候到、工位要占用多久。每个答案都是一个控件，校验提示读取的也是同一组值。

<panel title="访客登记">
<input bind="visitor" label="访客姓名" initial="Iris" placeholder="物品由谁送来？">
<textarea bind="problem" label="需要修什么？" initial="台灯预热后会闪烁。" rows="2">
<date bind="visitDay" label="到访日期" initial="2026-11-14">
<input bind="email" label="邮箱" type="email" placeholder="用于发送后续说明">
<toggle bind="dropOff" label="物品寄存一小时">
<checkbox bind="partBrought" label="已自带配件" color="#167875">
</panel>

<panel title="物品与场次">
<number bind="items" label="物品数量" initial="1" min="1" max="5">
<slider bind="benchMinutes" label="所需工位时间（分钟）" initial="30" min="15" max="90" step="15">
<select bind="category" label="类别" initial="lamp">
<option value="lamp">台灯</option>
<option value="kettle">电水壶</option>
<option value="toy">玩具</option>
</select>
<choices bind="skill" label="志愿者技能">
<option value="electrical">电气</option>
<option value="mechanical">机械</option>
</choices>
<radio-group bind="priority" label="优先级" initial="normal">
<option value="normal">普通</option>
<option value="urgent">加急</option>
</radio-group>
<multi-select bind="parts" label="需要检查的部件" max-selected="3">
<option value="plug">插头</option>
<option value="cable">线缆</option>
<option value="switch">开关</option>
</multi-select>
<range-slider label="期望时段" bind-start="fromHour" bind-end="toHour" initial-start="10" initial-end="12" min="9" max="17" step="1">
<coordinate label="寄存点（米）" bind-x="dropX" bind-y="dropY" initial-x="2" initial-y="3" x-min="0" x-max="10" y-min="0" y-max="10" step="0.5">
</panel>

**{{ visitor }}** 将在 **{{ visitDay }}** 带来 **{{ items }}** 件物品：{{ problem }}。

期望时段：**{{ fromHour }}:00–{{ toHour }}:00**，每件约 **{{ benchMinutes }}** 分钟，寄存点位于 ({{ dropX }}, {{ dropY }})。

<validation when="{{ partBrought || !dropOff }}" message="寄存一小时的物品需要配件。请勾选“已自带配件”，或关闭寄存。" fields="partBrought dropOff">
