# Binance Alert 开源版本

## 快速开始

```bash
# 1. 克隆项目
git clone <repo-url>
cd BinanceAlert

# 2. 安装依赖
npm install

# 3. 配置环境变量
cp .env.example .env
# 编辑 .env 填入你的 Telegram Bot Token

# 4. 启动服务
npm start
```

## 配置 Telegram 通知

1. 在 Telegram 搜索 @BotFather
2. 发送 `/newbot` 创建新机器人
3. 设置名称和用户名
4. 复制 HTTP API Token 到 `.env` 文件
5. 发送消息给机器人，获取你的 user ID

## 创建预警示例

```bash
# 币安广场空投监控
curl -X POST http://localhost:3000/api/square/alerts \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "your_telegram_user_id",
    "minScore": 50,
    "notifyOnNew": true,
    "note": "币安广场空投"
  }'

# Alpha 空投监控
curl -X POST http://localhost:3000/api/alpha/alerts \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "your_telegram_user_id",
    "minScore": 60,
    "minKycHolders": 1000,
    "note": "高潜力空投"
  }'

# 新币上线监控
curl -X POST http://localhost:3000/api/listings/alerts \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "your_telegram_user_id",
    "notifyBeforeMinutes": 30,
    "note": "新币上线"
  }'
```

## 使用 PM2 守护进程

```bash
npm install -g pm2
pm2 start ecosystem.config.js
pm2 save
pm2 startup
```

## 查看日志

```bash
pm2 logs BinanceAlert
```