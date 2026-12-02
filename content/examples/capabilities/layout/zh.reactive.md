# 手册版式

长文档需要结构：给不同读者分标签页，用卡片并排展示细节，用简短的分步串起开场流程，再用跳转把读者送到对应章节。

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

<jump to="layout-top" appearance="link">回到顶部</jump>
