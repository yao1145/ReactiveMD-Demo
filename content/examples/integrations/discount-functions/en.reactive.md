# A price that follows the discount

<number bind="price" label="Price" initial="200">

<slider bind="rate" label="Discount (%)" min="0" max="100" step="1" initial="15">

<computed name="total" value="{{ discount(price, rate) }}">

🧾 **Total: {{ total }}**

The same function works inline: {{ discount(price, rate) }}.

Change the discount from 15% to 20%. A price of 200 drops from 170 to 160.

In the source editor, put the caret on the second argument of `discount(price, rate)`. Remove `, rate` and use the suggested repair. Undo restores the incomplete call.

The Playground host provides this function for this example in strict mode. The fenced example below stays literal.

```md
{{ discount(price, rate) }}
```
