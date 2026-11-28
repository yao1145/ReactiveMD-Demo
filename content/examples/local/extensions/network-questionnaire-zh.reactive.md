<!-- reactive-md: local-draft-3 -->
# 比特币问卷

本页把 BTC/USDT 实时行情和一份联网问卷放在一起。页面涉及宿主开放的三条通道：`binance` 推送行情卡片，`answers` 提交你的回答，`results` 推送两块实时计票板。文档只写通道名；端点、请求头、校验、重连和内存存储都由宿主代码负责。

## 实时行情

<bitcoin label="BTC/USDT">

卡片显示最新现货价、24 小时涨跌、最高、最低和成交额。进入可见区域时开始订阅，被隐藏或预览切到静态模式时释放通道，断线后自动重连；宿主没有授予 `binance` 通道时显示“实时通道未启用”，不会拿旧价格充数。

## 说说你的比特币判断

一人提交一次即可，备注可以留空。

<select bind="choice" label="未来 24 小时 BTC/USDT 会上涨吗？" initial="yes">
<option value="yes">会上涨，高于现价</option>
<option value="no">不会，持平或下跌</option>
</select>
<textarea bind="comment" label="备注" rows="3" max-length="2000" placeholder="写下你的 24 小时目标价、入场计划或判断依据">
<submit-button channel="answers" fields="choice comment" label="提交回答">

按钮把 `choice` 和 `comment` 合成一份快照，经 `answers` 通道发出。提示「提交结果未确认」时，保持字段不变，再按一次**提交回答**；重试沿用同一个幂等键，宿主只计一次。改动任一字段后再提交，算一次新的提交。

`channel` 只能写宿主已经开放的通道名，文档无法自行新增。本页的宿主把 `answers` 映射为 HTTP POST 端点，附带参与者请求头，并在保存前校验载荷。

## 实时计票

两块面板都订阅 `results`，显示同一组针对 24 小时判断的 yes/no 计数。统计流只传这两个数字；备注留在服务器内存里，不会出现在计票面板上。

<toggle bind="first" label="显示实时计票" initial="true">
<toggle bind="second" label="显示第二块计票板" initial="true">

<if when="{{ first }}">
<survey-tally label="实时计票">
</if>

<if when="{{ second }}">
<survey-tally label="第二块计票板">
</if>

两块面板共用一条 SSE 连接。关掉一块，另一块保持连接；两块都关，连接断开；再打开任意一块，连接恢复并取回当前计数。

## 宿主负责什么

Demo 同时授予三条通道：

- `binance` 是指向 Binance 公开现货行情镜像的 WebSocket 订阅。宿主适配器校验每条行情并在断线后重试，开发和正式构建都可用。
- `answers` 接收 POST，JSON 请求体形如 `{"choice": "yes", "comment": "目标 10 万，周五见。"}`。本地 Demo 服务检查参与者请求头、幂等键、请求体大小和载荷结构，然后保存回复并累加对应的计数。
- `results` 是 Server-Sent Events 流，每条消息形如 `{"yes": 0, "no": 0}`，表示最近一次有效提交后的计数。

本地服务把票数和备注保存在内存中，重启后清空。生产站点没有 `answers` 和 `results` 服务，提交按钮保持禁用，计票板显示本地 Demo 提示；`binance` 行情在生产环境照常工作。

## 载荷与校验

`fields="choice comment"` 列出快照中公开可写的绑定名，载荷是否合格由宿主代码判断。在这个 Demo 中，`choice` 只能是 `yes` 或 `no`，`comment` 是长度不超过 2000 的字符串。载荷被拒绝时计数不变，按钮显示原因；行情消息同样先经过宿主校验，再进入文档。
