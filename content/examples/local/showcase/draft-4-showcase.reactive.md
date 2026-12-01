# 周末骑行日

一条路线、一份报名表、一张补给清单。下面的内容全部来自同一份文档：改日期会算出最晚报名日，改人数会重算分组和费用，表格与图表共享同一个选中路线。

<const name="routes" value="{{ ['滨河绿道', '丘陵环线', '城市打卡', '林间土路'] }}">
<const name="meetupOptions" value="{{ ['南门广场', '地铁B口', '起点咖啡'] }}">
<const name="stopOptions" value="{{ ['起点咖啡', '河堤补水', '山顶果摊', '终点面馆'] }}">
<computed name="fee" value="{{ feeText == '' ? 0 : number(feeText) }}">
<computed name="signupText" value="{{ rideDate == '' ? '待定' : formatDate(dateAdd(rideDate, 0 - signupLead), 'zh-CN') }}">
<computed name="routeKm" value="{{ routeRow == '丘陵环线' ? 48 : routeRow == '城市打卡' ? 26 : routeRow == '林间土路' ? 41 : 35.5 }}">
<computed name="routeClimb" value="{{ routeRow == '丘陵环线' ? 650 : routeRow == '城市打卡' ? 210 : routeRow == '林间土路' ? 380 : 120 }}">
<computed name="snackCount" value="{{ snackText == '' ? 0 : len(split(snackText, ',')) }}">

## 出发信息

<panel title="骑行计划">
<input bind="organizer" label="组织者" initial="小岚">
<date bind="rideDate" label="骑行日期" initial="2026-12-12">
<number bind="signupLead" label="提前报名天数" initial="3" min="0" max="14">
<slider bind="riders" label="预计人数" initial="8" min="2" max="30">
<input bind="feeText" label="每人费用（元）" initial="45">
<toggle bind="rainPlan" label="准备雨天备案" initial="true">
<select bind="meetup" label="集合点" options="{{ meetupOptions }}"></select>
<multi-select bind="stops" label="补给点" options="{{ stopOptions }}"></multi-select>
<input bind="snackText" label="零食清单（逗号分隔）" initial="香蕉, 能量胶, 盐丸">
</panel>

<if when="{{ rideDate != '' }}">
**{{ organizer }}** 带队，**{{ formatDate(rideDate, 'zh-CN') }}** 在 **{{ meetup }}** 出发，最晚在 **{{ signupText }}** 报名。全程约 **{{ string(round(routeKm, 1)) + ' 公里' }}**，累计爬升 **{{ routeClimb }}** 米。
</if>
<else>
先选好骑行日期；选好后，这里会算出最晚报名日和可读的出发日期。
</else>

按 **{{ riders }}** 人分成 4 组，编号 {{ join(range(1, 5), '、') }}，每组约 **{{ round(riders / 4, 1) }}** 人。每人 **{{ round(fee, 0) }}** 元，车队合计 **{{ fee * riders }}** 元。

<badge tone="{{ snackCount >= 3 ? 'success' : 'warning' }}">{{ snackCount }} 种补给</badge>

<if when="{{ rainPlan }}">
<alert title="雨天备案">遇到降雨，集合点改到起点咖啡，路线缩短为城市打卡，出发时间顺延一小时。</alert>
</if>
<else>
<alert tone="success" title="按户外计划出发">没有准备雨天方案；出发前两小时再确认一次天气。</alert>
</else>

## 路线数据

表格和图表都由 `routes` 数组生成，共享同一个选中路线。表格支持搜索、排序和分页，费用列按人民币显示并带合计。

<data-table label="路线明细" rows="{{ routes }}" key="{{ item }}" bind="routeRow" initial="滨河绿道" searchable sortable page-size="2" max-rows="4" align="center" row-align="{{ item == '林间土路' ? 'left' : 'center' }}">
<column label="路线" value="{{ item }}" align="left" summary="count">
<column label="距离（公里）" value="{{ item == '滨河绿道' ? 35.5 : item == '丘陵环线' ? 48 : item == '城市打卡' ? 26 : 41 }}" format="number" digits="1" summary="average">
<column label="爬升（米）" value="{{ item == '滨河绿道' ? 120 : item == '丘陵环线' ? 650 : item == '城市打卡' ? 210 : 380 }}" format="number" digits="0" summary="sum">
<column label="人均费用（元）" value="{{ fee }}" format="currency" currency="CNY" digits="0" align="right" summary="sum">
</data-table>

<chart kind="bar" title="各路线爬升" x-label="路线" y-label="米" rows="{{ routes }}" key="路线" bind="routeRow">
<column label="路线" value="{{ item }}">
<column label="爬升（米）" value="{{ item == '滨河绿道' ? 120 : item == '丘陵环线' ? 650 : item == '城市打卡' ? 210 : 380 }}" format="number" digits="0">
</chart>

当前选中路线：**{{ routeRow }}**。表格默认居中，路线列固定左对齐，费用列右对齐，“林间土路”整行左对齐；表尾显示平均距离、爬升合计和费用合计。搜索、排序和翻页只影响表格本身，选中项在图表里保持一致。
