# Compare a quote

<number bind="price" label="Price" initial="200">

<discount-selector bind="rate" label="Rate" state-key="quote" initial="15">

<computed name="total" value="{{ price * (1 - rate / 100) }}">

## Total: {{ total }}

Choose **20%** to bring 170 down to 160. Use **Compare · 15%** to return to the previous quote. Change the price to compare the same discounts on another amount.
