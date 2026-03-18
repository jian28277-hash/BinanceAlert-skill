/**
 * 主服务
 * Binance Alert - 币安价格预警系统
 */

require('dotenv').config();
const express = require('express');
const BinanceAPI = require('./api/binance');
const AlertManager = require('./alerts/manager');
const NewListingMonitor = require('./monitor/listing');
const AlphaAirdropMonitor = require('./monitor/alpha');
const BinanceSquareMonitor = require('./monitor/square');
const { Notifier, consoleHandler } = require('./notifier');

const app = express();
app.use(express.json());

// 初始化
const api = new BinanceAPI();
const alertManager = new AlertManager();
const listingMonitor = new NewListingMonitor();
const alphaMonitor = new AlphaAirdropMonitor();
const squareMonitor = new BinanceSquareMonitor();
const notifier = new Notifier();

// 注册通知渠道
notifier.registerChannel('console', consoleHandler);

// 如果配置了Telegram Bot Token，注册Telegram通知
if (process.env.TELEGRAM_BOT_TOKEN) {
  const { createTelegramHandler } = require('./notifier');
  notifier.registerChannel('telegram', createTelegramHandler(process.env.TELEGRAM_BOT_TOKEN));
  console.log('✅ Telegram通知已启用');
} else {
  console.log('⚠️  TELEGRAM_BOT_TOKEN未设置，Telegram通知未启用');
}

// 用户ID映射（简化版，实际应用应使用数据库）
const userSessions = new Map();

/**
 * 发送通知到所有可用渠道
 */
async function sendNotification(userId, alert) {
  // 总是发送到控制台
  await notifier.notify(userId, alert, 'console');
  
  // 如果配置了Telegram，也发送到Telegram
  if (process.env.TELEGRAM_BOT_TOKEN) {
    try {
      await notifier.notify(userId, alert, 'telegram');
    } catch (error) {
      console.error('Telegram通知失败:', error.message);
    }
  }
}

/**
 * 价格监控循环
 */
async function monitorLoop() {
  try {
    const marketData = await api.get24hChange();
    
    if (Object.keys(marketData).length === 0) {
      console.log('⚠️ 未能获取市场数据');
      return;
    }
    
    console.log(`🔄 价格监控中... ${new Date().toLocaleTimeString()} | ${Object.keys(marketData).length} 个交易对`);
    
    const triggeredAlerts = [];
    
    for (const [symbol, data] of Object.entries(marketData)) {
      const priceAlerts = alertManager.checkPriceAlerts(symbol, data.price);
      triggeredAlerts.push(...priceAlerts);
      
      const changeAlerts = alertManager.checkChangeAlerts(symbol, data.change);
      triggeredAlerts.push(...changeAlerts);
    }
    
    if (triggeredAlerts.length > 0) {
      console.log(`🔔 触发 ${triggeredAlerts.length} 个价格预警`);
      for (const alert of triggeredAlerts) {
        await sendNotification(alert.userId, alert);
      }
    }
    
  } catch (error) {
    console.error('价格监控错误:', error.message);
  }
}

/**
 * Alpha空投监控循环
 */
async function alphaMonitorLoop() {
  try {
    console.log(`🎯 Alpha空投监控中... ${new Date().toLocaleTimeString()}`);
    
    const { opportunities, triggered } = await alphaMonitor.checkAirdropOpportunities();
    
    if (opportunities.length > 0) {
      console.log(`✨ 发现 ${opportunities.length} 个高潜力空投代币`);
      
      // 显示TOP 3
      opportunities.slice(0, 3).forEach((opp, i) => {
        console.log(`  ${i+1}. $${opp.symbol} - ${opp.score}分 - KYC:${opp.kycHolders}`);
      });
    }
    
    if (triggered.length > 0) {
      console.log(`🔔 触发 ${triggered.length} 个空投预警`);
      
      for (const { alert, opportunities } of triggered) {
        const message = alphaMonitor.formatAirdropNotification(opportunities);
        console.log('═══════════════════════════════════════');
        console.log(message.replace(/\\n/g, '\n'));
        console.log('═══════════════════════════════════════');
        
        await notifier.notify(alert.userId, {
          type: 'alpha_airdrop',
          note: message
        }, 'console');
        
        // 同时发送到Telegram
        if (process.env.TELEGRAM_BOT_TOKEN) {
          try {
            await notifier.notify(alert.userId, {
              type: 'alpha_airdrop',
              note: message
            }, 'telegram');
          } catch (e) {
            console.error('Telegram通知失败:', e.message);
          }
        }
      }
    }
    
  } catch (error) {
    console.error('Alpha监控错误:', error.message);
  }
}

/**
 * 新币监控循环
 */
async function listingMonitorLoop() {
  try {
    console.log(`📡 新币监控中... ${new Date().toLocaleTimeString()}`);
    
    const newListings = await listingMonitor.checkNewListings();
    
    if (newListings.length > 0) {
      console.log(`🚀 发现 ${newListings.length} 个新币上线！`);
      
      for (const listing of newListings) {
        const message = listingMonitor.formatNewListingNotification(listing);
        console.log('═══════════════════════════════════════');
        console.log(message.replace(/\\n/g, '\n'));
        console.log('═══════════════════════════════════════');
        
        // 通知所有订阅用户
        for (const alert of listingMonitor.listingAlerts.values()) {
          if (alert.status === 'active') {
            await sendNotification(alert.userId, {
              type: 'new_listing',
              symbol: listing.symbol,
              note: message
            });
          }
        }
      }
    }
    
  } catch (error) {
    console.error('新币监控错误:', error.message);
  }
}

/**
 * 币安广场监控循环
 */
async function squareMonitorLoop() {
  try {
    console.log(`📢 币安广场监控中... ${new Date().toLocaleTimeString()}`);

    const { newAnnouncements, triggeredAlerts } = await squareMonitor.checkAnnouncements();

    if (newAnnouncements.length > 0) {
      console.log(`🚀 发现 ${newAnnouncements.length} 条币安广场新公告！`);

      for (const announcement of newAnnouncements) {
        const message = squareMonitor.formatNotification(announcement);
        console.log('═══════════════════════════════════════');
        console.log(message.replace(/\\n/g, '\n'));
        console.log('═══════════════════════════════════════');

        // 通知触发的用户
        for (const { alert } of triggeredAlerts.filter(t => t.announcement.id === announcement.id)) {
          await sendNotification(alert.userId, {
            type: 'square_airdrop',
            symbol: announcement.tokenSymbol,
            note: message
          });
        }
      }
    }

  } catch (error) {
    console.error('币安广场监控错误:', error.message);
  }
}

// API路由

// 健康检查
app.get('/health', (req, res) => {
  const stats = alertManager.getStats();
  res.json({
    status: 'ok',
    service: 'BinanceAlert',
    version: '1.0.0',
    stats,
    timestamp: Date.now()
  });
});

// 创建价格预警
app.post('/api/alerts/price', (req, res) => {
  const { userId, symbol, targetPrice, condition, note } = req.body;
  
  if (!userId || !symbol || !targetPrice || !condition) {
    return res.status(400).json({
      error: '缺少必要参数: userId, symbol, targetPrice, condition'
    });
  }
  
  if (!['above', 'below'].includes(condition)) {
    return res.status(400).json({
      error: 'condition 必须是 "above" 或 "below"'
    });
  }
  
  const alert = alertManager.createPriceAlert(userId, symbol, targetPrice, condition, { note });
  
  res.json({
    success: true,
    data: alert
  });
});

// 创建涨跌幅预警
app.post('/api/alerts/change', (req, res) => {
  const { userId, symbol, changePercent, condition, note } = req.body;
  
  if (!userId || !symbol || !changePercent || !condition) {
    return res.status(400).json({
      error: '缺少必要参数: userId, symbol, changePercent, condition'
    });
  }
  
  if (!['up', 'down'].includes(condition)) {
    return res.status(400).json({
      error: 'condition 必须是 "up" 或 "down"'
    });
  }
  
  const alert = alertManager.createChangeAlert(userId, symbol, changePercent, condition, { note });
  
  res.json({
    success: true,
    data: alert
  });
});

// 获取用户的预警列表
app.get('/api/alerts/:userId', (req, res) => {
  const { userId } = req.params;
  const { status } = req.query;
  
  let alerts = alertManager.getUserAlerts(userId);
  
  if (status) {
    alerts = alerts.filter(a => a.status === status);
  }
  
  res.json({
    success: true,
    data: alerts,
    meta: { total: alerts.length }
  });
});

// 删除预警
app.delete('/api/alerts/:alertId', (req, res) => {
  const { alertId } = req.params;
  const success = alertManager.deleteAlert(alertId);
  
  if (!success) {
    return res.status(404).json({ error: '预警不存在' });
  }
  
  res.json({
    success: true,
    message: '预警已删除'
  });
});

// 暂停/恢复预警
app.patch('/api/alerts/:alertId/toggle', (req, res) => {
  const { alertId } = req.params;
  const alert = alertManager.toggleAlert(alertId);
  
  if (!alert) {
    return res.status(404).json({ error: '预警不存在' });
  }
  
  res.json({
    success: true,
    data: alert
  });
});

// 获取统计信息
app.get('/api/stats', (req, res) => {
  res.json({
    success: true,
    data: {
      priceAlerts: alertManager.getStats(),
      newListings: listingMonitor.getStats(),
      alphaAirdrops: alphaMonitor.getStats(),
      squareAnnouncements: squareMonitor.getStats()
    }
  });
});

// ========== 币安广场监控 API ==========

// 创建币安广场空投预警
app.post('/api/square/alerts', (req, res) => {
  const { userId, minScore, notifyOnNew, notifyOnThreshold, note } = req.body;

  if (!userId) {
    return res.status(400).json({ error: '缺少 userId 参数' });
  }

  const alert = squareMonitor.createAirdropAlert(userId, {
    minScore,
    notifyOnNew,
    notifyOnThreshold,
    note
  });

  res.json({
    success: true,
    data: alert
  });
});

// 获取用户的币安广场预警
app.get('/api/square/alerts/:userId', (req, res) => {
  const { userId } = req.params;
  const alerts = squareMonitor.getUserAlerts(userId);

  res.json({
    success: true,
    data: alerts
  });
});

// 删除币安广场预警
app.delete('/api/square/alerts/:alertId', (req, res) => {
  const { alertId } = req.params;
  const success = squareMonitor.deleteAlert(alertId);

  if (!success) {
    return res.status(404).json({ error: '预警不存在' });
  }

  res.json({
    success: true,
    message: '预警已删除'
  });
});

// 获取币安广场公告
app.get('/api/square/announcements', (req, res) => {
  const { hours } = req.query;
  const announcements = squareMonitor.getListingHistory(parseInt(hours) || 24);

  res.json({
    success: true,
    data: announcements,
    meta: { total: announcements.length }
  });
});

// 手动检查币安广场（用于测试）
app.post('/api/square/check', async (req, res) => {
  try {
    const { newAnnouncements, triggeredAlerts } = await squareMonitor.checkAnnouncements();

    res.json({
      success: true,
      data: {
        newAnnouncements,
        triggered: triggeredAlerts.length
      },
      meta: {
        newCount: newAnnouncements.length,
        triggeredCount: triggeredAlerts.length
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ========== Alpha空投监控 API ==========

// 创建Alpha空投预警
app.post('/api/alpha/alerts', (req, res) => {
  const { userId, minScore, minKycHolders, requireAlphaPoints, chains, note } = req.body;
  
  if (!userId) {
    return res.status(400).json({ error: '缺少 userId 参数' });
  }
  
  const alert = alphaMonitor.createAirdropAlert(userId, {
    minScore,
    minKycHolders,
    requireAlphaPoints,
    chains,
    note
  });
  
  res.json({
    success: true,
    data: alert
  });
});

// 获取用户的Alpha空投预警
app.get('/api/alpha/alerts/:userId', (req, res) => {
  const { userId } = req.params;
  const alerts = alphaMonitor.getUserAirdropAlerts(userId);
  
  res.json({
    success: true,
    data: alerts
  });
});

// 删除Alpha空投预警
app.delete('/api/alpha/alerts/:alertId', (req, res) => {
  const { alertId } = req.params;
  const success = alphaMonitor.deleteAirdropAlert(alertId);
  
  if (!success) {
    return res.status(404).json({ error: '预警不存在' });
  }
  
  res.json({
    success: true,
    message: '预警已删除'
  });
});

// 获取Alpha空投机会
app.get('/api/alpha/opportunities', async (req, res) => {
  try {
    const { minScore } = req.query;
    const tokens = await alphaMonitor.getAlphaTokens();
    let opportunities = alphaMonitor.analyzeAirdropOpportunities(tokens);
    
    if (minScore) {
      opportunities = opportunities.filter(o => o.score >= parseInt(minScore));
    }
    
    res.json({
      success: true,
      data: opportunities,
      meta: { total: opportunities.length, lastUpdate: alphaMonitor.lastUpdate }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 手动检查Alpha空投（用于测试）
app.post('/api/alpha/check', async (req, res) => {
  try {
    const { opportunities, triggered } = await alphaMonitor.checkAirdropOpportunities();
    
    res.json({
      success: true,
      data: {
        opportunities,
        triggered: triggered.length
      },
      meta: { 
        opportunityCount: opportunities.length,
        triggeredCount: triggered.length
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// ========== 新币监控 API ==========

// 创建新币上线提醒
app.post('/api/listings/alerts', (req, res) => {
  const { userId, notifyBeforeMinutes, quoteAsset, note } = req.body;
  
  if (!userId) {
    return res.status(400).json({ error: '缺少 userId 参数' });
  }
  
  const alert = listingMonitor.createListingAlert(userId, {
    notifyBeforeMinutes,
    quoteAsset,
    note
  });
  
  res.json({
    success: true,
    data: alert
  });
});

// 获取用户的新币提醒
app.get('/api/listings/alerts/:userId', (req, res) => {
  const { userId } = req.params;
  const alerts = listingMonitor.getUserListingAlerts(userId);
  
  res.json({
    success: true,
    data: alerts
  });
});

// 删除新币提醒
app.delete('/api/listings/alerts/:alertId', (req, res) => {
  const { alertId } = req.params;
  const success = listingMonitor.deleteListingAlert(alertId);
  
  if (!success) {
    return res.status(404).json({ error: '提醒不存在' });
  }
  
  res.json({
    success: true,
    message: '提醒已删除'
  });
});

// 获取新币历史
app.get('/api/listings/history', (req, res) => {
  const { hours } = req.query;
  const history = listingMonitor.getListingHistory(parseInt(hours) || 24);
  
  res.json({
    success: true,
    data: history,
    meta: { total: history.length }
  });
});

// 手动检查新币（用于测试）
app.post('/api/listings/check', async (req, res) => {
  try {
    const newListings = await listingMonitor.checkNewListings();
    
    res.json({
      success: true,
      data: newListings,
      meta: { count: newListings.length }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 搜索交易对
app.get('/api/search', async (req, res) => {
  const { keyword } = req.query;
  
  if (!keyword) {
    return res.status(400).json({ error: '缺少 keyword 参数' });
  }
  
  try {
    const exchangeInfo = await api.getExchangeInfo();
    if (!exchangeInfo) {
      return res.status(500).json({ error: '获取交易信息失败' });
    }
    
    const symbols = api.searchSymbols(exchangeInfo.symbols, keyword);
    
    res.json({
      success: true,
      data: symbols.slice(0, 20).map(s => ({
        symbol: s.symbol,
        baseAsset: s.baseAsset,
        quoteAsset: s.quoteAsset,
        status: s.status
      })),
      meta: { total: symbols.length }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 获取当前价格
app.get('/api/price/:symbol', async (req, res) => {
  const { symbol } = req.params;
  
  try {
    const price = await api.getPrice(symbol);
    
    if (price === null) {
      return res.status(404).json({ error: '交易对不存在' });
    }
    
    res.json({
      success: true,
      data: {
        symbol: symbol.toUpperCase(),
        price,
        timestamp: Date.now()
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 启动服务器
const PORT = process.env.PORT || 3000;
app.listen(PORT, async () => {
  console.log(`🚀 BinanceAlert running on port ${PORT}`);
  console.log('📊 Available endpoints:');
  console.log('   GET  /health');
  console.log('   POST /api/alerts/price');
  console.log('   POST /api/alerts/change');
  console.log('   GET  /api/alerts/:userId');
  console.log('   DELETE /api/alerts/:alertId');
  console.log('   PATCH /api/alerts/:alertId/toggle');
  console.log('   GET  /api/stats');
  console.log('   GET  /api/search?keyword=BTC');
  console.log('   GET  /api/price/:symbol');
  console.log('');
  console.log('   POST /api/listings/alerts        - 创建新币提醒');
  console.log('   GET  /api/listings/alerts/:userId - 获取新币提醒');
  console.log('   DELETE /api/listings/alerts/:alertId - 删除新币提醒');
  console.log('   GET  /api/listings/history       - 新币历史');
  console.log('   POST /api/listings/check         - 手动检查新币');
  console.log('');
  console.log('   POST /api/alpha/alerts           - 创建Alpha空投预警');
  console.log('   GET  /api/alpha/alerts/:userId   - 获取Alpha空投预警');
  console.log('   DELETE /api/alpha/alerts/:alertId - 删除Alpha空投预警');
  console.log('   GET  /api/alpha/opportunities    - 获取Alpha空投机会');
  console.log('   POST /api/alpha/check            - 手动检查Alpha空投');
  console.log('');
  console.log('   POST /api/square/alerts          - 创建币安广场空投预警');
  console.log('   GET  /api/square/alerts/:userId  - 获取币安广场预警');
  console.log('   DELETE /api/square/alerts/:alertId - 删除币安广场预警');
  console.log('   GET  /api/square/announcements   - 获取币安广场公告');
  console.log('   POST /api/square/check           - 手动检查币安广场');
  
  // 初始化新币监控
  console.log('\\n📡 初始化新币监控...');
  await listingMonitor.initialize();
  
  // 启动监控循环
  console.log('\\n⏰ 启动监控服务...');
  monitorLoop();
  setInterval(monitorLoop, 30000);
  
  listingMonitorLoop();
  setInterval(listingMonitorLoop, 60000);
  
  // 启动Alpha空投监控（每5分钟）
  alphaMonitorLoop();
  setInterval(alphaMonitorLoop, 300000);

  // 启动币安广场监控（每2分钟）
  squareMonitorLoop();
  setInterval(squareMonitorLoop, 120000);
});

module.exports = app;
