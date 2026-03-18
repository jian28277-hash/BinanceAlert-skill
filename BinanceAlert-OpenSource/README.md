# Binance Alert 🚀

币安智能预警系统 - 监控价格、新币上线、Alpha空投

## ✨ 功能特性

| 功能 | 描述 | 状态 |
|-----|------|-----|
| 📈 **价格预警** | 代币达到设定价格时通知 | ✅ |
| 📊 **涨跌幅预警** | 涨跌超过阈值时提醒 | ✅ |
| 🚀 **新币上线监控** | 币安新币公告自动推送 | ✅ |
| 🎁 **Alpha空投监控** | 高潜力空投代币发现 | ✅ |
| 📢 **币安广场公告** | HODLer空投、活动通知 | ✅ |
| 💾 **持久化存储** | 重启后预警不丢失 | ✅ |
| 📱 **Telegram通知** | 实时推送到手机 | ✅ |

## 🚀 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 配置环境变量

复制 `.env.example` 为 `.env`：

```bash
cp .env.example .env
```

编辑 `.env`：

```env
TELEGRAM_BOT_TOKEN=your_telegram_bot_token
PORT=3000
DEFAULT_CHANNEL=telegram
```

获取 Telegram Bot Token：
1. 在 Telegram 搜索 @BotFather
2. 发送 `/newbot` 创建机器人
3. 复制 Token 到 `.env`

### 3. 启动服务

```bash
npm start
```

或使用 PM2 守护进程：

```bash
npm install -g pm2
pm2 start ecosystem.config.js
```

## 📡 API 接口

### 价格预警

```bash
# 创建价格预警
POST /api/alerts/price
{
  "userId": "your_telegram_user_id",
  "symbol": "BTCUSDT",
  "targetPrice": 70000,
  "condition": "above",
  "note": "BTC突破7万"
}
```

### 新币上线预警

```bash
# 创建新币监控
POST /api/listings/alerts
{
  "userId": "your_telegram_user_id",
  "notifyBeforeMinutes": 30,
  "note": "新币上线提醒"
}
```

### Alpha 空投预警

```bash
# 创建Alpha空投监控
POST /api/alpha/alerts
{
  "userId": "your_telegram_user_id",
  "minScore": 60,
  "minKycHolders": 1000,
  "note": "高潜力空投"
}
```

### 币安广场公告预警

```bash
# 创建币安广场监控
POST /api/square/alerts
{
  "userId": "your_telegram_user_id",
  "minScore": 50,
  "notifyOnNew": true,
  "note": "币安广场空投"
}
```

### 其他接口

```bash
# 获取用户预警列表
GET /api/alerts/:userId
GET /api/listings/alerts/:userId
GET /api/alpha/alerts/:userId
GET /api/square/alerts/:userId

# 删除预警
DELETE /api/alerts/:alertId
DELETE /api/listings/alerts/:alertId
DELETE /api/alpha/alerts/:alertId
DELETE /api/square/alerts/:alertId

# 获取统计
GET /api/stats

# 获取当前价格
GET /api/price/BTCUSDT

# 搜索交易对
GET /api/search?keyword=BTC
```

## 📊 监控频率

| 监控类型 | 频率 |
|---------|-----|
| 价格监控 | 30秒 |
| 新币上线 | 60秒 |
| Alpha空投 | 5分钟 |
| 币安广场 | 2分钟 |

## 📁 项目结构

```
BinanceAlert/
├── src/
│   ├── index.js           # 主服务入口
│   ├── api/
│   │   └── binance.js     # 币安API封装
│   ├── alerts/
│   │   └── manager.js     # 预警管理器
│   ├── monitor/
│   │   ├── alpha.js       # Alpha空投监控
│   │   ├── listing.js     # 新币上线监控
│   │   └── square.js      # 币安广场监控
│   ├── notifier/
│   │   └── index.js       # 通知处理器
│   └── storage/
│       └── index.js       # 持久化存储
├── data/
│   └── alerts.json        # 预警数据存储
├── .env.example           # 环境变量示例
├── package.json
└── README.md
```

## ⚠️ 免责声明

本工具仅供参考，不构成投资建议。加密货币市场波动剧烈，请谨慎投资。

## 📄 License

MIT License
