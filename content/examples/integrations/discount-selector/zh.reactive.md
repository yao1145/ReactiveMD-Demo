# 对比两次报价

<number bind="price" label="原价" initial="200">

<discount-selector bind="rate" label="折扣" state-key="quote" initial="15">

<computed name="total" value="{{ price * (1 - rate / 100) }}">

## 折后价：{{ total }}

选择 **20%**，折后价从 170 降至 160。再选 **对比 · 15%**，回到上一次报价。修改原价，可以对比同样的折扣用在不同金额上的效果。
