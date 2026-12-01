# Reactive MD 新用户指南

在 Markdown 中加入控件，正文、计算结果和图表就会随读者的操作更新。打开[在线 Playground](https://yaozi.raricy.com/)，把示例粘贴到编辑器，在预览中直接试用。

本文对应当前工作区，语法修订为 `local-draft-4`。多数章节先给一份可运行的示例，再解释其中的写法；联网提交需要宿主开放通道，示例放在 Playground 扩展组中的“比特币问卷”文档里，同一页还带 BTC/USDT 实时行情卡片。文末汇总全部组块。

## 1. 第一份交互文档

```markdown
# 费用估算

<panel title="调整方案">
<slider bind="people" label="人数" initial="2" min="1" max="20">
<toggle bind="annual" label="按年付费">
</panel>

人数：**{{ people }}**。

每月费用：**{{ people * (annual ? 80 : 100) }} 元**。
```

把整段粘贴到 Playground。拖动滑块或开启按年付费，正文中的数值会立即更新。面板的“恢复默认”会把控件恢复到初始值。

这份文档只有两条连接规则：

- `bind="people"` 给控件命名，`initial="2"` 设置初值。
- `{{ people }}` 读取这个名称，`people * 100` 这样的表达式用它计算。

`annual ? 80 : 100` 是条件表达式：开关打开时取 80，否则取 100。`<toggle>` 省略 `initial` 时默认关闭。

试着改三处：

1. 把 `initial="2"` 改成 `initial="6"`，预览的初值随之改变。
2. 把 `max="20"` 改成 `max="50"`，滑块可以拖到更远。
3. 把 `label="人数"` 改成 `label="参与人数"`，只改显示文字，绑定名称不变。

## 2. 标签与参数

组件用类似 HTML 的标签写在 Markdown 中。标签名和属性名使用小写，属性值加引号，属性顺序不影响结果。

```markdown
<panel title="报名">
<slider bind="people" label="人数" initial="2" min="1" max="20">
<number bind="people" label="精确人数" min="1" max="20" step="1">
</panel>

当前人数：{{ people }}。
```

上面的滑块和数字框共享同一个参数 `people`。拖动滑块时数字框同步变化，修改数字框时滑块也会移动。

标签有两种形态：

| 形态 | 例子 | 规则 |
| --- | --- | --- |
| 无正文组件 | `<slider bind="people" label="人数">` | 不写结束标签 |
| 有正文容器 | `<panel title="报名">...</panel>` | 必须写结束标签，可以嵌套 |

输入控件都需要 `label`。需要读取控件的值时加 `bind`；控件不需要被正文或其他组件读取时，可以省略 `bind`，例如 `<timer label="专注计时" duration="60">` 仍然可以独立使用。

参数名由英文字母、数字和下划线组成，以字母或下划线开头，区分大小写。`x`、`y`、`pi`、`e` 和较早的内置函数名是保留名称。draft-4 新增的七个辅助函数（`number`、`string`、`range`、`join`、`split`、`dateAdd`、`formatDate`）也可以用作参数名；写成 `name(` 时调用函数，单独写名称时读取参数。中文显示文字放在 `label` 中。

多个控件共享参数时，类型必须相同。数字控件的 `min`、`max` 和 `step` 要一致，同一个参数只写一次显式 `initial`。

## 3. 常量、变量与数组

文档中的数据有三种来源：

- **变量**：由控件的 `bind` 产生，读者可以修改。
- **常量**：用 `<const>` 声明固定值，读者不能修改。
- **计算值**：用 `<computed>` 声明，由变量、常量和公式计算得到。

变量的类型由控件决定：文本控件产生字符串，数字控件产生数字，开关产生布尔值，多选产生数组。

```markdown
<const name="unitPrice" value="{{ 80 }}">
<computed name="total" value="{{ people * unitPrice }}">

<slider bind="people" label="人数" initial="3" min="1" max="20">

人数：**{{ people }}**，合计：**{{ total }}** 元。
```

`const` 和 `computed` 都是不可见声明，各占文档顶层的一行，不需要结束标签。两者都必须写 `name` 和完整的 `value="{{ 表达式 }}"`。

- `const` 适合固定单价、活动日期、阈值等不随读者变化的值。它只能读取其他常量和 `pi` 等内置常量。
- `computed` 适合保存中间结果。它可以读取控件、常量和其他计算值，正文、图表和条件都能复用。
- 声明可以先引用后声明，名称不能与控件或其他声明重复。

数组用来保存一组值。多选控件和清单控件会产生字符串数组，也可以用数组字面量声明数字数组。

```markdown
<const name="fees" value="{{ [100, 20, 5] }}">
<multi-select bind="topics" label="主题">
<option value="math">数学</option>
<option value="physics">物理</option>
<option value="chemistry">化学</option>
</multi-select>

第一项费用：{{ fees[0] }}
费用合计：{{ sum(fees) }}
已选主题：{{ len(topics) }} 项
```

数组的索引从 0 开始，`fees[0]` 是第一项。负索引和超出范围的整数返回 `null`。`len` 返回数组长度或字符串长度，`sum`、`average`、`minOf`、`maxOf` 用于数字数组，`contains` 检查数组是否包含某个值。

数组不能直接写进 `{{ }}` 显示，需要用 `len`、索引或聚合函数转换。数组中只能放同一种类型的值：全部是数字，或全部是字符串。

## 4. 计算表达式

`{{ }}` 中可以写表达式。这门表达式语言只做本地计算，不执行 JavaScript；文档本身也不发起网络请求。宿主可以为可选的提交按钮和订阅开放命名通道，见第 10 节。

```markdown
<slider bind="people" label="人数" initial="2" min="1" max="20">
<toggle bind="annual" label="按年付费">

每人每月：**{{ annual ? 80 : 100 }} 元**
每月合计：**{{ people * (annual ? 80 : 100) }} 元**
全年合计：**{{ people * (annual ? 80 : 100) * 12 }} 元**
```

常用的表达式写法：

| 类别 | 写法 | 例子 |
| --- | --- | --- |
| 数字和字符串 | 数字、单引号或双引号字符串 | `2`、`0.5`、`'基础版'` |
| 算术 | `+ - * / %` | `people * 100` |
| 比较 | `== != < <= > >=` | `people >= 5` |
| 逻辑 | `! && \|\|` | `people > 0 && people < 10` |
| 空值合并 | `a ?? b` | `picked ?? '还没有选择'` |
| 条件 | `条件 ? 成立时的值 : 否则的值` | `annual ? 80 : 100` |
| 函数 | 数学、字符串、日期和格式化函数 | `round(2.6)`、`len(topics)` |

几条规则：

- 乘法必须写 `*`，`2x` 不会被当成乘法。
- 条件必须是布尔值。不要写 `0 < people < 10`，要写 `people > 0 && people < 10`。
- `+` 只能同时加两个数字或连接两个字符串，不会自动转换类型。
- 比较不会把字符串和数字互相转换。

常用函数可以直接在正文中使用：

```markdown
四舍五入：{{ round(2.6) }}
较小值：{{ min(3, 8) }}
格式化金额：{{ formatCurrency(1234.5, 'CNY', 2, 'zh-CN') }}
解析文本：{{ number('12.5') * 2 }}
转回文本：{{ string(3) }}
保留两位：{{ round(1.2345, 2) }}
月份列表：{{ join(range(1, 4), '、') }}
第二段：{{ split('甲,乙,丙', ',')[1] }}
三天后：{{ dateAdd('2026-01-30', 3) }}
可读日期：{{ formatDate('2026-02-02', 'zh-CN') }}
```

`formatCurrency` 的参数依次是数值、货币代码、小数位和地区。`formatNumber`、`formatPercent`、`formatScientific` 的写法类似。`number(text)` 解析十进制或科学计数法文本，`string(value)` 把单个值转回文本。`join` 合并字符串或数字数组，`split` 生成数组，`range(start, end)` 生成不含终点的数字数组，`round(value, digits)` 按数值四舍五入，`dateAdd` 按天数或其他时间单位相加，`formatDate` 按支持的地区输出可读日期。`ifBlank(text, fallback)` 去除首尾空白后为空时返回 `fallback`，否则返回去除空白后的文本；`??` 只在左侧为 null 时取右侧，`0`、`false` 和空字符串照常保留。

除零、类型错误或结果不是有限数字时，对应位置显示“无法计算”，其他内容继续更新。在 Markdown 表格中写逻辑或 `||` 时，要转义为 `\|\|`。

## 5. 输入控件

按读者要输入的数据类型选择控件：

| 需要 | 控件 | 参数值 |
| --- | --- | --- |
| 短文本或多行文本 | `input`、`textarea` | 字符串 |
| 精确数字、滑动调节或加减 | `number`、`slider`、`counter` | 数字 |
| 开关或勾选 | `toggle`、`checkbox` | 布尔值 |
| 日期 | `date` | `YYYY-MM-DD` 字符串，或空字符串 |
| 单选 | `select`、`choices`、`radio-group` | 已选选项的字符串值 |
| 多选 | `multi-select` | 已选值组成的数组 |

```markdown
<input bind="name" label="姓名" placeholder="怎么称呼你？">
<textarea bind="notes" label="备注" initial="带上相机" rows="3">
<date bind="day" label="活动日期" initial="2026-10-26">
<number bind="quantity" label="数量" initial="3" min="1" max="20">
<toggle bind="gift" label="需要礼盒">
<choices bind="plan" label="方案">
<option value="basic">基础版</option>
<option value="pro">专业版</option>
</choices>

你好，{{ name == '' ? '访客' : name }}。
你选择的是 {{ plan == 'basic' ? '基础版' : '专业版' }} 方案，共 {{ quantity }} 件，日期 {{ day }}。
```

省略 `initial` 时，各组件的默认值不同：

- `input`、`textarea` 为空字符串，`date` 为空字符串表示尚未选择。
- `number`、`counter` 使用范围内最接近 0 的合法值；`slider` 默认取 `min`。
- `toggle`、`checkbox` 为 `false`。
- `select`、`choices`、`radio-group` 默认选中第一项。

`number` 和 `slider` 用 `min`、`max`、`step` 限制范围和步长。`counter` 自带减、加和恢复初值按钮。`textarea` 的文字写在 `initial` 中，没有标签正文。

`option` 的 `value` 是公开给表达式的值，标签文字只负责显示。可以用 `initial` 指定默认选项的 `value`。

选择类控件也可以用 `options="{{ 表达式 }}"` 从字符串数组读取选项，替代 `<option>` 子项。每个字符串同时作为值和显示文字，两种写法不能混用；第 6 节有一个例子。

`multi-select` 的 `label` 必填，`max-selected` 限制最多选择几项。`checklist` 用 `[ ]` 和 `[x]` 标记初始状态，公开值是已勾选条目的数组。

需要区间时用 `range-slider`，需要二维坐标时用 `coordinate`。它们分别用 `bind-start`/`bind-end` 和 `bind-x`/`bind-y` 公开两个数字。

## 6. 图表与函数

### 图表

图表读取 Markdown 表格。第一列写标签，数值单元格写纯数字或完整的 `{{ 表达式 }}`。

```markdown
<slider bind="people" label="人数" initial="2" min="1" max="20">

<chart kind="bar" title="每月费用" y-label="元">
| 方案 | 费用 |
| --- | ---: |
| 基础版 | {{ people * 20 }} |
| 专业版 | {{ people * 35 }} |
</chart>
```

`kind` 默认为 `bar`，还支持 `line`、`area`、`scatter`、`donut` 和 `pie`。单位放在 `y-label` 或表头中，单元格只写数字。

图表会自动更新。需要搜索、排序和分页时，把同样的 Markdown 表格放进 `<table label="目录">...</table>`。

### 生成行、格式与动态选项

生成数据来自数组，而不是 Markdown 表格单元格。`data-table` 生成表格；`chart` 加上 `rows` 后也按同样方式生成。两者都为每一行提供 `item`（当前值）和 `index`（从 0 开始的位置）。

```markdown
<const name="months" value="{{ ['一月', '二月', '三月'] }}">

<select bind="month" label="重点月份" options="{{ months }}"></select>

<data-table label="费用计划" rows="{{ months }}" key="{{ item }}" bind="picked" searchable sortable page-size="2">
<column label="月份" value="{{ item }}">
<column label="费用" value="{{ index * 100 + 100 }}" format="currency" currency="CNY" digits="0" align="right">
<column label="占比" value="{{ (index + 1) / 3 }}" format="percent" summary="average">
</data-table>

<chart kind="bar" title="每月费用" rows="{{ months }}">
<column label="月份" value="{{ item }}">
<column label="费用" value="{{ index * 100 + 100 }}" format="currency" currency="CNY" digits="0">
</chart>
```

`data-table` 用 `searchable` 开启搜索、`sortable` 开启排序、`page-size` 开启分页。静态 `empty` 替换数据为空时的默认占位文字；搜索没有匹配行时仍显示“没有匹配结果”。`key` 指定稳定的行值，选中一行会把该值写入 `picked`。带 `rows` 的 `chart` 读取 `<column>` 子项，不再读 Markdown 表格。列的 `format` 只改变显示文字，排序、图表数值和计算仍使用原始数字。`align` 为整张表或某一列设置固定对齐（`left`、`center`、`right`），表格默认 `center`；`row-align` 用完整 `{{ }}` 插值按正文行选择对齐，作用域内有 `item` 和 `index`。优先级为列 `align` 高于 `row-align`，`row-align` 高于表格 `align`；选择列单元格始终居中。给列加 `summary="sum"`、`summary="average"` 或 `summary="count"` 会按列格式显示汇总，没有数值单元格时平均值不显示。`options` 从字符串数组生成选择项：每个字符串同时作为值和显示文字，不能与 `<option>` 子项混用；单选控件在列表可用后自动选中第一项。

这一版会格式化生成表格的列和图表读数；静态 Markdown 表格单元格和图表坐标轴仍按原文显示。

### 函数曲线

函数曲线使用 LaTeX。每个 `$$...$$` 公式块定义一条曲线，共四种写法：显式 `y = f(x)`、参数方程、极坐标与隐式方程。

```markdown
<slider bind="a" label="振幅" initial="1" min="0" max="3" step="0.5">

<plot min="-6" max="6" label="正弦曲线">
$$ y = a \sin x $$
</plot>
```

公式中的参数直接使用数学名称，不写 `{{ }}`。单个字母对应同名 `bind`，例如 `a` 对应 `bind="a"`。多字母参数写成 `\mathrm{amplitude}`，对应 `bind="amplitude"`。`x` 和 `y` 是绘图变量，不能绑定到控件。

参数方程写在 `cases` 块中，`x` 与 `y` 都是 `t` 的函数；`min`、`max` 给出 `t` 的范围，两轴按采样点自动适配：

```markdown
<plot min="0" max="12.566" label="摆线">
$$ \begin{cases} x = t - \sin t \\ y = 1 - \cos t \end{cases} $$
</plot>
```

极坐标写 `r = f(\theta)`，`min`、`max` 是弧度角范围；`θ` 与 `\theta` 等价，是曲线内的局部角变量：

```markdown
<plot min="0" max="{{ 2 * pi }}" points="1000" label="心形线">
$$ r = 1 + \cos\theta $$
</plot>
```

其余关于 `x` 和 `y` 的方程按隐式处理，在 `min` 到 `max` 的方形区域内追踪等值线，两轴按追踪结果适配：

```markdown
<slider bind="a" label="尺寸" initial="1" min="0.5" max="2" step="0.5">

<plot min="-3" max="3" label="双纽线">
$$ (x^2 + y^2)^2 = 2a^2(x^2 - y^2) $$
</plot>
```

`points` 设置采样点数，取 2–2000 的静态整数，默认 200；旧属性 `samples` 继续有效，两者同时设置时以 `points` 为准。隐式方程把 `points` 用作每轴网格点数（32–100）。`min` 和 `max` 可以写完整插值。

## 7. 模块化布局

内容变多时，用容器分区。容器只负责组织内容，绑定和表达式规则不变。

### tabs 与 tab

```markdown
<tabs label="查看说明">
<tab label="怎么用">
拖动滑块，结果会立即更新。
</tab>
<tab label="计费规则">
按年付费时每人每月 80 元，否则 100 元。
</tab>
</tabs>
```

`tabs` 把内容分成多个页面，默认显示第一项。`tabs` 的 `label` 可选；需要读取当前页面时加 `bind`。`tab` 的 `label` 必填，`value` 可省略；省略时按顺序生成 `tab-1`、`tab-2`。切换页面会保留各页内部的状态。

### grid 与 card

```markdown
<slider bind="people" label="人数" initial="4" min="1" max="12">

<grid columns="2">
<card title="每月费用">
**{{ people * 100 }} 元**
</card>
<card title="全年费用">
**{{ people * 100 * 12 }} 元**
</card>
</grid>
```

`grid` 把卡片排成网格，`columns` 是最大列数，取 1 到 4，容器变窄时会自动减少列数。`grid` 的直接子项必须是 `card`。

`card` 是一块内容卡片，`title` 可选，正文继续使用 Markdown。

### gallery 与 gallery-item

```markdown
<number bind="people" label="人数" initial="4" min="1" max="12">

<gallery label="方案对比" item-width="280">
<gallery-item label="基础版">
适合个人，**{{ people * 80 }} 元/月**。
</gallery-item>
<gallery-item label="专业版">
包含团队协作，**{{ people * 120 }} 元/月**。
</gallery-item>
<gallery-item label="定制方案">
<card title="按需组合">
选择需要的模块，价格单独核算。
</card>
</gallery-item>
</gallery>
```

`gallery` 把内容排成横向画廊，`label` 必填并作为画廊标题。`item-width` 控制每一项的宽度，取 180 到 480，默认 280；容器变窄时保持项目宽度，改为横向滚动。

`gallery-item` 是画廊中的一项，`label` 可选，显示为该项的小标题。正文继续使用 Markdown，可以放图片、卡片和其他组件；内部的绑定和表达式照常更新。`gallery` 的直接子项只能是 `gallery-item`。

画廊顶部显示当前可见范围和左右按钮，底部有滚动条。拖动滚动条、在画廊上滚动鼠标滚轮，或聚焦画廊后按方向键、`Home`、`End` 都可以浏览。静态导出会把全部项目排成网格，不显示浏览按钮。

### panel

```markdown
<panel title="费用参数">
<slider bind="people" label="人数" initial="2" min="1" max="20">
<toggle bind="annual" label="按年付费">
</panel>

每月费用：**{{ people * (annual ? 80 : 100) }} 元**。
```

`panel` 把相关控件放在一起，并提供“恢复默认”按钮。重置只作用于面板内部；嵌套面板时，内层重置只影响内层，外层重置包含整个子树。设置 `reset="false"` 可以隐藏重置按钮。

### div 与 align

```markdown
<div align="center">

**周末摄影工作坊**

<badge tone="success">报名中</badge>

</div>
```

`<div align="center">` 把内部内容居中。`align` 还接受 `left`、`right` 和 `justify`，大小写不敏感，并忽略首尾空白。`div` 内部的 Markdown、插值和控件继续生效，嵌套元素可以设置自己的对齐。

`p` 和 `h1` 至 `h6` 也支持同样的静态 `align` 属性：

```markdown
<p align="right">右对齐的 **Markdown** 段落。</p>
```

这些对齐在默认模式下直接可用，不需要开启 CSS 或扩展 HTML。对齐使用 `align` 属性；`style` 和事件属性不会执行。

## 8. 高级功能

### if 与 else

```markdown
<number bind="people" label="人数" initial="3" min="1" max="30">

<if when="{{ people >= 5 }}">
人数达到 5 人，可以申请团体价格。
</if>
<else>
少于 5 人按标准价格计算。
</else>
```

`if` 的 `when` 必须是完整的布尔插值，写成 `when="{{ people >= 5 }}"`。条件为真时显示内部内容，为假时隐藏。

`else` 是 else 分支，必须紧跟在同一个容器中的 `<if>` 之后；注释和空行可以隔开，其他内容不行。一个 `<if>` 最多配一个 `<else>`，需要更多分支时在分支内部再嵌套 `<if>`。

### accordion 与 disclosure

```markdown
<accordion label="常见问题">
<disclosure label="可以退款吗？" open>
活动开始前 7 天可免费取消。
</disclosure>
<disclosure label="需要带什么？">
带上笔记本电脑和充电器。
</disclosure>
</accordion>
```

`accordion` 是一组可以展开的条目，适合常见问题和补充说明。它包含一个或多个 `disclosure`，`label` 可选。

`disclosure` 的 `label` 必填。默认收起，加上 `open` 后初始展开。多个条目可以同时打开，条目内部可以继续写 Markdown 和组件。

### anchor 与 jump

```markdown
<jump to="details" appearance="button">查看细节</jump>

<anchor id="details">

## 细节

这里是跳转目标。
```

`jump` 创建行内跳转，`to` 写目标名称，不带前导 `#`。`appearance` 可取 `link` 或 `button`，默认 `link`。

`anchor` 标记一个显式跳转目标，`id` 必填，在文档内唯一。`jump` 也可以指向标题自动生成的锚点，例如 `## 细节` 对应 `to="细节"`；标题重复时会自动加后缀，显式 `anchor` 的名称更容易控制。目标不存在或 ID 重复会产生编译错误。

### 用宏复用一组控件

打开「工作坊教室」示例。文首的 `<!-- reactive-md: local-draft-4 + macros -->` 启用宏。两个 `<use>` 调用同一组控件，各有自己的座位数和场次。西教室通过 `bind-session="west"` 把场次公开给正文。

修改东教室后，导出交互 HTML 并选择「当前预览」。下载的文件可以离线继续操作，重置东教室会恢复它的私有初值。

「维修工位」示例展示嵌套用法：`desk` 宏两次调用 `repair-counter`，把两个输出映射到文档参数，正文可以汇总每个工位。自行车上限由开关以表达式传入，两个工位各自保留计数。重置一个工位不影响另一个。

## 9. 其它功能

### color

```markdown
<slider bind="people" label="人数" initial="4" min="1" max="10" color="#2563eb">

<section color="#45536f">
当前 **{{ people }}** 人，<text color="#a2273a">**请确认场地容量**</text>。
</section>
```

`color` 可以给 `slider`、`toggle`、`checkbox`、`select`、`choices`、`radio-group`、`checklist` 等交互控件设置强调色，`jump`、`badge` 和 `progress` 也接受 `color`。`section` 设置整段文字颜色，`text` 设置行内文字颜色，内层颜色会覆盖外层。

颜色写静态颜色名或 `#RGB`、`#RRGGBB`。它不接受表达式、CSS 函数或变量。

`<text>` 至少填写 `color`、`size`、`font` 中的一项。省略的样式由上下文继承。`size` 接受主题字号 `sm`、`md`、`lg`、`xl` 或以像素为单位的正数，`size="20"` 表示 20px。`font` 接受 `sans`、`serif`、`mono`。

```markdown
<text size="20">报名截止</text> · 工单 <text font="mono">REF-24</text>
```

### badge

```markdown
<slider bind="people" label="人数" initial="4" min="1" max="10">

当前 <badge>{{ people }} 人</badge>，<badge tone="{{ people >= 8 ? 'warning' : 'success' }}">{{ people >= 8 ? '需要更大场地' : '场地合适' }}</badge>。
```

`badge` 是行内标签，适合状态和简短标记。`tone` 可取 `neutral`、`success` 或 `warning`，默认 `neutral`。`tone` 可以是静态值，也可以根据条件动态设置。

### tooltip

```markdown
<slider bind="people" label="人数" initial="4" min="1" max="10">

人数达到 <tooltip text="8 人以上会提示场地容量。">8 人</tooltip> 时，请确认场地。
```

`tooltip` 是行内说明，`text` 必填。读者用指针悬停或键盘聚焦时可以看到说明，适合补充一个短语或名称。

### alert

```markdown
<alert tone="success" title="团体优惠">
人数达到 5 人，可以申请团体价格。
</alert>
```

`alert` 是一块提示，`tone` 可取 `info`、`success`、`warning` 或 `error`，默认 `info`。`title` 可选，正文继续使用 Markdown。

## 10. 联网提交

文档本身不发起网络请求。宿主可以为一份文档开放若干命名通道，并决定每个通道允许的方向：提交、订阅，或两者都允许。文档里只写通道名；端点、请求头、令牌和校验都留在宿主代码里。

联网提交需要额外安装可选的 `reactive-md/plugins/network` 包，它提供一个标签 `submit-button`：

- `channel` 必填且为静态值，指定宿主已开放的提交通道。
- `fields` 必填且为静态值，用空格分隔公开可写绑定名；每次点击把它们的当前值作为同一份快照提交。重复名称、计算值、只读外部值和未知名称都会让整次提交失败。
- `label` 设置按钮文字，默认是“提交”。
- `disabled` 是可选动态布尔值；为真时禁用按钮。

一行完整的写法是 `<submit-button channel="answers" fields="choice comment" label="提交">`。按钮会显示四种结果：提交中、已提交、被拒绝（附带原因）、未确认。未确认表示请求可能已经到达服务端；保持字段不变再点一次会沿用同一个键，因此按幂等键去重的服务端只会记一次。修改任一字段后再次提交，视为新的提交。必填字段为空，或某个控件保留着无效草稿时，提交会停止并指出对应字段。

订阅是另一个方向。官方插件只提供提交按钮；宿主或自定义组件可以订阅命名通道，接收宿主校验过的消息。订阅消息还可以由宿主映射到已声明的 `<external>` 值，正文插值、计算和条件块随后读取新值，读者自己的输入保持不变。Playground 扩展组中的“比特币问卷”文档展示了完整配置：一张 BTC/USDT 实时行情卡片、一个提交按钮、两块实时计票板，以及它们背后的宿主通道设置。

本指南预览中的提交按钮处于禁用状态。用 `npm run dev` 启动本地 Demo，再打开扩展组中的“比特币问卷”，即可提交回复并查看实时计票。生产站点保留实时行情，提交与实时计票需要本地开发服务。

## 常见错误

| 现象 | 原因与修改 |
| --- | --- |
| 引用了未声明参数 | 检查表达式与 `bind`、`const`、`computed` 名称的拼写和大小写。 |
| 同名参数写了两次 `initial` | 同一共享参数只保留一个显式初值。 |
| 数字初值无效 | 确认初值在 `min` / `max` 内，并符合 `step`。 |
| `if` 条件不生效 | 写成 `when="{{ people >= 5 }}"` 这样的完整布尔插值。 |
| 图表数值列报错 | 单元格写纯数字或完整插值，单位移到 `y-label` 或表头。 |
| 数组显示为空白或报错 | 不要直接写 `{{ topics }}`，改用 `len`、索引或 `sum` 等聚合函数。 |
| 容器内容跑到外面 | 检查结束标签和嵌套顺序，容器必须显式闭合。 |
| 标签或插值显示为原文 | 检查是否写在代码中或被转义；未知标签会产生降级警告。 |
| 表格中的逻辑或破坏了分列 | 在 Markdown 表格单元格内将竖线转义为 `\|\|`。 |
| 绘图拒绝公式 | 检查 LaTeX 是否在可计算范围内，多字母参数写成 `\mathrm{name}`。 |
| 计算结果显示“无法计算” | 检查除零、类型不匹配或非有限结果；其他内容仍会正常更新。 |
| 声明没有生效 | 把 `const`、`computed` 放到文档顶层，并确认名称没有与控件重复。 |
| 提交按钮一直不可用 | 当前页面没有开放提交通道，或 `fields` 列表不合法；请在宿主配置了通道的页面试用。 |
| 提交被拒绝 | 宿主的校验器拒绝了这次载荷；检查提示中的字段和当前草稿。 |
| 提交结果显示未确认 | 请求可能已经到达服务端；保持字段不变重试，会沿用同一个幂等键。 |
| 订阅一直没有内容 | 宿主未开放订阅通道，或连接仍在建立。 |

先修复第一条诊断，再看后续问题。编译错误会阻止预览；未知标签的警告会保留相关源码；运行时计算出错只影响对应内容。

展示标签与表达式原文时，使用行内代码或代码围栏。正文中需要字面插值时写 `\{{ people }}`。

## 组块全集

下面按用途列出 `local-draft-4` 基础预设的全部 52 个标签。无正文组件不写结束标签，容器必须显式闭合，行内组件可以放进句子，子项只能出现在指定父容器内，声明不渲染为界面。

多数交互控件都支持 `label`、可选 `bind`、可选 `initial` 和动态 `disabled`。表中只列出常用的关键属性。

### 输入与选择

| 标签 | 主要属性 | 用途 |
| --- | --- | --- |
| `input` | `label`、`bind`、`initial`、`type=text/email`、`placeholder`、`required`、`min-length`、`max-length` | 单行文本；值为字符串 |
| `textarea` | `label`、`bind`、`initial`、`placeholder`、`rows=4`、`required`、`min-length`、`max-length` | 多行文本；正文写在 `initial` |
| `number` | `label`、`bind`、`initial`、`min`、`max`、`step=1` | 数字输入；默认取范围内最接近 0 的合法值 |
| `slider` | `label`、`bind`、`initial`、`min=0`、`max=100`、`step=1`、`color` | 滑动数字；默认取 `min` |
| `range-slider` | `label`、`bind-start`、`bind-end`、`initial-start`、`initial-end`、`min`、`max`、`step`、`color` | 两个数字组成区间 |
| `coordinate` | `label`、`bind-x`、`bind-y`、`initial-x`、`initial-y`、`x-min`、`x-max`、`y-min`、`y-max`、`step`、`color` | 二维坐标 |
| `toggle` | `label`、`bind`、`initial`、`color` | 开关；布尔值，默认 `false` |
| `checkbox` | `label`、`bind`、`initial`、`color` | 勾选框；布尔值，默认 `false` |
| `date` | `label`、`bind`、`initial`、`min`、`max`、`required`（三者均可动态） | 日期；值为 `YYYY-MM-DD` 或空字符串 |
| `counter` | `label`、`bind`、`initial`、`min=0`、`max`、`step=1` | 数字加减；自带减、加、恢复 |
| `select` | `label`、`bind`、`initial`、`options`、`color`；子项 `option` | 下拉单选；默认第一项 |
| `choices` | `label`、`bind`、`initial`、`options`、`color`；子项 `option` | 选项卡片单选 |
| `radio-group` | `label`、`bind`、`initial`、`options`、`color`；子项 `option` | 单选按钮组 |
| `multi-select` | `label`、`bind`、`initial`、`options`、`max-selected`、`color`；子项 `option` | 多选；值为字符串数组 |
| `option` | `value` 必填；正文为显示文字 | 用于 `select`、`choices`、`radio-group`、`multi-select` 和 `quiz` |

### 自带操作与进度

| 标签 | 主要属性 | 用途 |
| --- | --- | --- |
| `checklist` | `label`、`bind`、`color`；正文为 Markdown 任务列表 | 勾选清单；值为已勾选条目 ID 数组 |
| `timer` | `label`、`bind`、`duration=60` | 倒计时；自带开始、暂停、重置；值为剩余秒数 |
| `progress` | `label`、`value` 必填、`max=100`、`color` | 进度条；`value` 可使用表达式 |

### 内容组织

| 标签 | 主要属性 | 用途 |
| --- | --- | --- |
| `panel` | `title`、`reset=true` | 控件分组；重置内部状态 |
| `card` | `title` | 内容卡片；正文继续使用 Markdown |
| `grid` | `columns=2`（1–4） | 卡片网格；直接子项必须是 `card` |
| `gallery` | `label` 必填、`item-width=280`（180–480） | 横向画廊；直接子项必须是 `gallery-item` |
| `gallery-item` | `label` 可选 | 画廊项目；正文支持 Markdown、图片与组件 |
| `tabs` | `label`、`bind`、`initial`；子项 `tab` | 标签页；默认第一项 |
| `tab` | `label` 必填、`value` 可选 | 标签页子项；省略 `value` 时按顺序生成 |
| `accordion` | `label`；子项 `disclosure` | 折叠条目组 |
| `disclosure` | `label` 必填、`open=false` | 可展开条目；多个可同时打开 |
| `if` | `when` 必填，完整布尔插值 | 条件显示；条件为假时隐藏 |
| `else` | 无 | 另一分支；紧跟同一容器中的 `if` |

### 跳转与文字样式

| 标签 | 主要属性 | 用途 |
| --- | --- | --- |
| `jump` | `to` 必填、`appearance=link/button`、`color` | 跳转到标题锚点或显式 `anchor` |
| `anchor` | `id` 必填且文档内唯一 | 显式跳转目标 |
| `text` | `color`、`size`、`font` 至少填一项 | 行内颜色、字号和字体 |
| `section` | `color` 必填 | 整段文字颜色；内部继续解析 Markdown |

### 练习与分步

| 标签 | 主要属性 | 用途 |
| --- | --- | --- |
| `quiz` | `type=choice/number`、`label`、`answer`、`explanation`、`tolerance`；choice 子项 `option` | 练习题；不公开 `bind` |
| `steps` | `label`、`bind`、`initial`；子项 `step` | 分步阅读；默认第一步 |
| `step` | `label` 必填、`value` 可选 | 步骤子项；省略 `value` 时按顺序生成 |

### 提示

| 标签 | 主要属性 | 用途 |
| --- | --- | --- |
| `alert` | `title`、`tone=info/success/warning/error` | 提示块 |
| `badge` | `tone=neutral/success/warning`、`color` | 状态标签；`tone` 可静态或动态 |
| `tooltip` | `text` 必填 | 行内说明；悬停或键盘聚焦时显示 |

### 声明与本地数据

| 标签 | 主要属性 | 用途 |
| --- | --- | --- |
| `external` | `name`、`type=string/number/boolean/string-array/number-array` 必填 | 顶层只读宿主数据；可被表达式和计算读取，阅读器不能写入 |
| `computed` | `name`、`value` 必填 | 顶层计算值；可读控件、常量和其他计算值；不渲染 |
| `const` | `name`、`value` 必填 | 顶层常量；只能读常量和内置常量；不渲染 |
| `validation` | `when`、`message`、`fields` 必填 | 跨字段校验；失败时显示提示 |
| `data-table` | `label`、`rows`、`key`、`searchable=false`、`sortable=false`、`page-size`、`max-rows=100`、`align=center`、`row-align`、`empty`、`bind`、`initial`；子项 `column` | 从本地数组生成表格行；行内可用 `item`、`index`；`row-align` 设置正文行对齐；`empty` 替换数据为空时的默认占位文字 |
| `column` | `label`、`value` 必填；`format=plain`、`digits`、`currency`、`locale`、`summary`、`align` | 生成表格或图表的列；单元格只输出文本；`summary=sum/average/count` 与 `align` 作用于生成表格 |

### 可视化

| 标签 | 主要属性 | 用途 |
| --- | --- | --- |
| `table` | `label`、`searchable=true`、`sortable=true`、`page-size=10`、`key`、`bind`、`initial` | 增强表格；正文为 Markdown 表格 |
| `chart` | `kind=bar`、`title`、`rows`、`max-rows=100`、`x`、`y`、`x-label`、`y-label`、`key`、`bind`、`initial` | 图表；正文为 Markdown 表格，设置 `rows` 后改为 `column` 子项 |
| `plot` | `min=-10`、`max=10`、`points=200`、`label`、`x-label`、`y-label` | 函数曲线；`$$...$$` 公式块支持显式、参数、极坐标与隐式四种写法 |
| `timeline` | `title`、`unit="分钟"` | 时间轴；正文表格使用 `事项`、`开始`、`时长`，可选 `说明` |
| `diagram` | `label`、`bind`、`initial`、`direction=right/down`；子项 `node`、`edge` | 交互图解 |
| `node` | `id` 必填且唯一、`label` 必填、`tone` 可动态 | 图解节点 |
| `edge` | `from`、`to` 必填、`label` | 图解连线 |

以上 52 个标签覆盖基础预设。`option`、`tab`、`gallery-item`、`disclosure`、`node`、`edge`、`step`、`column` 是结构子项，只能放在对应父容器内，不能单独使用。

`table` 和 `chart` 的 `bind`、`initial` 需要同时提供 `key`，用于公开选中行的稳定标识。`data-table` 必须提供 `key`，其 `bind` 公开选中行的键。带 `rows` 的 `chart` 用 `column` 子项代替 Markdown 表格。`plot` 的每个 `$$...$$` 块定义一条曲线，每个 `plot` 最多 16 条曲线。

另有 `<theme name="default">`，写在正文之前，用于选择整份文档的主题。它是文档级元数据，不计入 52 个标签。

默认模式还支持 P0 HTML 的 `div`、`span`、`p`、`h1` 至 `h6` 等元素。其中 `div`、`p` 和 `h1` 至 `h6` 接受静态 `align`（`left`、`center`、`right`、`justify`）。这些是 HTML 元素，不计入上面的 52 个标签。

### 可选的网络组件

联网提交额外安装 `reactive-md/plugins/network` 后，可使用一个官方可选标签。它可与任意基础预设一起使用，不计入上面的 52 个标签。

| 标签 | 主要属性 | 用途 |
| --- | --- | --- |
| `submit-button` | `channel` 必填且静态、`fields` 必填且静态、`label`、动态 `disabled` | 通过宿主开放的通道提交列出的公开绑定 |

通道名、端点、校验和授权都由宿主管理，见第 10 节。
