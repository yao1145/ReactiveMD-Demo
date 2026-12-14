# 跟着折扣变化的价格

<number bind="price" label="原价" initial="200">

<slider bind="rate" label="优惠比例（%）" min="0" max="100" step="1" initial="15">

<computed name="total" value="{{ discount(price, rate) }}">

🧾 **应付：{{ total }}**

同一个函数也能直接用在正文里：{{ discount(price, rate) }}。

把优惠比例从 15% 调到 20%。原价 200 元，应付金额就从 170 元降到 160 元。

打开源码，将光标移到 `discount(price, rate)` 的第二个参数上。删去 `, rate`，试试快速修复，再按一次撤销，就能回到缺少参数的状态。

这个函数由示例宿主在严格模式下提供。下方代码块保留原文。

```md
{{ discount(price, rate) }}
```
