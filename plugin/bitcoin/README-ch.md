# `<bitcoin>`：Binance BTC/USDT 实时行情组件

**中文** · [English](README.md)

一个 ReactiveMD 目录模式组件：通过宿主授权的 WebSocket 通道订阅 Binance BTC/USDT 现货行情，在文档中显示最新价、24 小时涨跌、最高、最低、成交额和连接状态。

组件本身只认识通道名。WebSocket 地址、交易对、重连策略和消息校验都留在宿主代码中，文档里不出现端点或凭据。

本目录是 Demo 的副本。[`src/content/examples.ts`](../../src/content/examples.ts) 中的“比特币问卷”示例把本卡片和联网问卷放在同一页；[`src/network/bitcoin-network.ts`](../../src/network/bitcoin-network.ts) 在开发和正式构建中通过 `binance` 通道授予 Binance 公开现货行情镜像。

## 文件

| 路径 | 作用 |
| --- | --- |
| `index.ts` | Demo `plugin/<名称>/` 目录模式的根级发现入口 |
| `component.css` | Demo 发现使用的根级样式入口 |
| `src/node-entry.ts` | 包入口，默认导出组件包并导出清单与行情类型 |
| `src/manifests.ts` | `defineLocalComponent` 清单：标签名、属性、能力、编辑器元数据 |
| `src/components.tsx` | React 实现、静态实现、订阅生命周期 |
| `src/quote.ts` | 通道发布的行情结构与类型守卫 |
| `src/component.css` | 组件样式，选择器限定在 `.local-document` 内 |
| `host/binance.ts` | 宿主 WebSocket 适配器：连接、解析、校验、重连 |

## 在宿主中使用

### 目录模式

Vite 的 `reactiveMd()` 会发现本目录：根级 `index.ts` 与 `component.css` 是入口，实际实现位于 `src/`；发现器会收集组件样式，并把 `authoring` 信息加入编辑器插入目录。文档中写：

```md
<bitcoin label="BTC/USDT">
```

宿主授予 `binance` 通道，Demo 里的写法：

```ts
import type { NetworkConfig } from 'reactive-md/runtime';
import { binanceTickerChannel } from './plugin/bitcoin/host/binance';

const network: NetworkConfig = {
  channels: {
    binance: { subscribe: binanceTickerChannel() },
  },
};
```

### 手动注册

不使用 Vite 发现时，显式装配清单与实现：

```tsx
import { createLocalConfig } from 'reactive-md/sdk';
import { createReactConfig, LocalReactiveDocument } from 'reactive-md/react';
import { defaultPreset } from 'reactive-md/presets/default';
import './src/component.css';
import { bitcoin } from './src/manifests';
import bitcoinPackage from './src/components';
import { binanceTickerChannel } from './host/binance';

const config = createLocalConfig({
  presets: [defaultPreset],
  components: [bitcoin],
});

const reactConfig = createReactConfig(config, {
  components: bitcoinPackage.components,
});

const network = {
  channels: {
    binance: { subscribe: binanceTickerChannel() },
  },
};

<LocalReactiveDocument
  source={source}
  reactConfig={reactConfig}
  network={network}
/>
```

通道由宿主授予。宿主不传 `network` 时，组件显示“实时通道未启用”，不会自行打开连接；导出的页面和静态文件就是这种情况。手动注册时把 `host/binance.ts` 一并复制，或按 `reactive-md/runtime` 的 `SubscribeAdapter` 接口实现自己的通道。

`binanceTickerChannel()` 接受可选参数：

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `symbol` | `btcusdt` | Binance 现货交易对，大小写均可 |
| `endpoint` | `wss://data-stream.binance.vision/ws` | Binance 官方公开行情镜像；也可换成 `wss://stream.binance.com:9443/ws` 或本地测试服务 |

### 通道契约

通道名默认 `binance`，只支持订阅。宿主把 Binance 的 `24hrTicker` 消息转换成下面的结构，运行时会先按 `isBitcoinQuote` 校验再分发：

| 字段 | 来源 | 含义 |
| --- | --- | --- |
| `symbol` | `s` | 交易对，例如 `BTCUSDT` |
| `price` | `c` | 最新成交价 |
| `changePercent` | `P` | 24 小时涨跌幅；缺失时用 `(c - o) / o` 计算 |
| `high` | `h` | 24 小时最高价 |
| `low` | `l` | 24 小时最低价 |
| `quoteVolume` | `q` | 24 小时计价货币成交额 |
| `eventTime` | `E` | 事件时间，毫秒时间戳 |

流地址为 `${endpoint}/${symbol}@ticker`。当前实现每个文档、每个通道共用一个 WebSocket：第一个可见实例订阅时连接，最后一个实例退订、隐藏、禁用或切到静态模式时释放。断线从 1 秒开始指数退避，上限 30 秒；单次连接超过 15 秒未打开按失败处理。

## Demo 中的行为

- 本副本把 `capabilities.offline` 设为 `true`。Demo 的离线 bundle 会打包所有发现的组件，缺少 `offline` 的组件会让构建失败；导出的页面没有宿主网络授权，只显示静态或未启用状态的卡片，不显示价格。
- 实时数据需要交互模式。静态预览显示占位卡片；`renderStatic` 不依赖浏览器 API。
- 默认使用 Binance 官方公开行情镜像 `data-stream.binance.vision`，只提供市场数据。主站 `stream.binance.com` 在部分网络不可达，可用 `endpoint` 切换。连接失败时卡片保留上一笔报价并降低透明度，状态显示“重连中…”，恢复后自动更新。
- 只使用 Binance 公开市场数据，不需要 API Key。
- 数值格式化跟随文档 `locale`：中文使用 `zh-CN`，英文使用 `en-US`。
- 样式使用 `--surface`、`--ink`、`--line`、`--success`、`--danger`、`--warning` 等语义 token，并暴露 `data-rmd-component="bitcoin"`、`data-rmd-part`、`data-status`、`data-trend`、`data-has-quote` 供主题装饰。
