# 站点数据

一张只读表描述各个工位，正文、生成表格、图表和曲线都读取它。命名数据集把共享数据放进隐藏声明，不必在表格单元格里重复。

<dataset name="stations" key="id">
| id | 工位 | 负责人 | 名额 |
| --- | --- | --- | ---: |
| bikes | 自行车 | Sam | 2 |
| electronics | 小家电 | Iris | 3 |
| textiles | 衣物织物 | Noor | 1 |
</dataset>

<number bind="bookings" label="预约人数" initial="7" min="0" max="40">

自行车工位由 **{{ lookup(stations, 'bikes', '负责人') }}** 负责。完整的一行是 {{ join(row(stations, 'bikes'), ' · ') }}。

按源顺序列出负责人：{{ join(column(stations, '负责人'), ', ') }}。

<data-table label="工位安排" rows="{{ column(stations, '负责人') }}" key="{{ item }}" searchable sortable page-size="2">
<column label="负责人" value="{{ item }}">
<column label="预计预约" value="{{ bookings }}">
<column label="占比" value="{{ 1 / 3 }}" format="percent" digits="0" summary="average">
</data-table>

<grid columns="2">
<card title="柱状图">
<chart kind="bar" title="工位名额" y-label="名额">
| 工位 | 名额 |
| --- | ---: |
| 自行车 | 2 |
| 小家电 | {{ 3 }} |
| 衣物织物 | 1 |
</chart>
</card>
<card title="增强表格">
<table label="工位目录" searchable sortable page-size="2">
| 工位 | 负责人 |
| --- | --- |
| 自行车 | {{ lookup(stations, 'bikes', '负责人') }} |
| 小家电 | {{ lookup(stations, 'electronics', '负责人') }} |
| 衣物织物 | {{ lookup(stations, 'textiles', '负责人') }} |
</table>
</card>
</grid>

到场曲线读取同一个预约人数：

<plot min="0" max="40" label="预计排队与预约人数" x-label="预约人数" y-label="访客">
$$ y = \mathrm{bookings} \cdot 0.8 $$
</plot>
