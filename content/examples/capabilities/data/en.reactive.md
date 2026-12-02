# Station data

One read-only table describes the benches, and the prose, generated table, chart and curve all read it. Named datasets keep shared data in a hidden declaration instead of repeating table cells.

<dataset name="stations" key="id">
| id | Station | Lead | Places |
| --- | --- | --- | ---: |
| bikes | Bicycles | Sam | 2 |
| electronics | Small electronics | Iris | 3 |
| textiles | Clothing and textiles | Noor | 1 |
</dataset>

<number bind="bookings" label="Bookings" initial="7" min="0" max="40">

**{{ lookup(stations, 'bikes', 'Lead') }}** runs the bike bench. The full bikes row is {{ join(row(stations, 'bikes'), ' · ') }}.

Leads in source order: {{ join(column(stations, 'Lead'), ', ') }}.

<data-table label="Bench plan" rows="{{ column(stations, 'Lead') }}" key="{{ item }}" searchable sortable page-size="2">
<column label="Lead" value="{{ item }}">
<column label="Expected bookings" value="{{ bookings }}">
<column label="Share" value="{{ 1 / 3 }}" format="percent" digits="0" summary="average">
</data-table>

<grid columns="2">
<card title="Bar chart">
<chart kind="bar" title="Bench places" y-label="Places">
| Station | Places |
| --- | ---: |
| Bikes | 2 |
| Electronics | {{ 3 }} |
| Textiles | 1 |
</chart>
</card>
<card title="Enhanced table">
<table label="Station directory" searchable sortable page-size="2">
| Station | Lead |
| --- | --- |
| Bicycles | {{ lookup(stations, 'bikes', 'Lead') }} |
| Electronics | {{ lookup(stations, 'electronics', 'Lead') }} |
| Textiles | {{ lookup(stations, 'textiles', 'Lead') }} |
</table>
</card>
</grid>

The turnout curve uses the same booking count:

<plot min="0" max="40" label="Expected queue against bookings" x-label="Bookings" y-label="Visitors">
$$ y = \mathrm{bookings} \cdot 0.8 $$
</plot>
