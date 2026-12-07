<!-- reactive-md: local-draft-4 -->
<css>
h1 {
  border-block-end: 3px solid #0f766e;
  padding-block-end: 0.35em;
}
</css>

# 作者扩展

三种可选能力扩展文档本身：作者 CSS、作者 JavaScript 和扩展 HTML。每项能力只在宿主开启时生效。

## 作者 CSS

文首的 `<css>` 给标题加了一条底线。滑块上的 `css` 属性限制控件宽度，并加上一条彩色边框。

<slider bind="copies" label="印数" initial="2" min="1" max="12"
        css="max-width: 24rem; border-inline-start: 4px solid #0f766e; padding-inline-start: 1rem">

印刷 **{{ copies }}** 份，每份 12 元，合计 **{{ copies * 12 }} 元**。

在 **开发者工具 → HTML** 中关闭 **CSS**，再拖动滑块。总价仍会更新。

## 作者 JavaScript

先试试集章计数器，再到 **开发者工具 → HTML** 开启 **JavaScript**。脚本会把数量设为 3，并让增加按钮每次加两枚章。减少按钮仍每次减一枚。

<counter bind="stamps" label="印章数" initial="1" min="0" max="20" action-id="stamp-card">

已集 **{{ stamps }}** 枚章。

<javascript>
await rmd.set("stamps", 3);

rmd.handleAction("stamp-card", "increment", async () => {
  const stamps = await rmd.get("stamps");
  await rmd.set("stamps", Math.min(stamps + 2, 20));
});
</javascript>

## 扩展 HTML

在 **开发者工具 → HTML** 中开启 **扩展 HTML**，即可看到定义列表，以及用 `<iframe srcdoc>` 嵌入的自包含取件公告。

<dl>
  <dt>取件时间</dt>
  <dd>周六 10:00–12:00</dd>
  <dt>所需凭证</dt>
  <dd>取件确认号</dd>
</dl>

<iframe title="取件处公告" srcdoc="<p>取件处：204 室。</p>"></iframe>

<toggle bind="reminder" label="取件提醒">

提醒：**{{ reminder ? '已开启' : '已关闭' }}**。开启或关闭扩展 HTML 时，都可以操作这个开关。
