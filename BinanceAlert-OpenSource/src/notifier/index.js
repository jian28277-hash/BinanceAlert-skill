/**
 * 通知器
 * 发送预警通知
 */

class Notifier {
  constructor() {
    this.channels = new Map();
  }

  /**
   * 注册通知渠道
   */
  registerChannel(name, handler) {
    this.channels.set(name, handler);
  }

  /**
   * 发送通知
   */
  async notify(userId, alert, channel = 'console') {
    const handler = this.channels.get(channel);
    if (!handler) {
      console.error(`未知的通知渠道: ${channel}`);
      return false;
    }

    try {
      const message = this.formatMessage(alert);
      await handler(userId, message, alert);
      return true;
    } catch (error) {
      console.error('发送通知失败:', error.message);
      return false;
    }
  }

  /**
   * 格式化预警消息
   */
  formatMessage(alert) {
    if (alert.type === 'price') {
      const emoji = alert.condition === 'above' ? '📈' : '📉';
      const conditionText = alert.condition === 'above' ? '上涨至' : '下跌至';
      
      return `${emoji} *价格预警触发*\n\n` +
        `交易对: *${alert.symbol}*\n` +
        `条件: ${conditionText} *$${alert.targetPrice}*\n` +
        `当前价格: *$${alert.currentPrice?.toFixed(6) || '未知'}*\n` +
        (alert.note ? `备注: ${alert.note}\n` : '') +
        `\n⏰ ${new Date(alert.triggeredAt).toLocaleString()}`;
    }
    
    if (alert.type === 'change') {
      const emoji = alert.condition === 'up' ? '🚀' : '💥';
      const conditionText = alert.condition === 'up' ? '上涨' : '下跌';
      
      return `${emoji} *涨跌幅预警触发*\n\n` +
        `交易对: *${alert.symbol}*\n` +
        `条件: ${conditionText}超过 *${alert.changePercent}%*\n` +
        `当前涨跌: *${alert.currentChange?.toFixed(2) || 0}%*\n` +
        (alert.note ? `备注: ${alert.note}\n` : '') +
        `\n⏰ ${new Date(alert.triggeredAt).toLocaleString()}`;
    }

    // 币安广场空投预警
    if (alert.type === 'square_airdrop') {
      const note = alert.note || `🎯 *币安广场空投提醒*\n\n有新的空投活动，请查看币安Alpha页面`;
      return note.replace(/\\n/g, '\n');
    }

    // Alpha 空投预警
    if (alert.type === 'alpha_airdrop') {
      const note = alert.note || `✨ *Alpha 空投机会*\n\n发现高潜力空投代币，请查看币安Alpha页面`;
      return note.replace(/\\n/g, '\n');
    }

    // 新币上线预警
    if (alert.type === 'new_listing') {
      const note = alert.note || `🚀 *新币上线提醒*\n\n币安即将上线新币，请关注官方公告`;
      return note.replace(/\\n/g, '\n');
    }
    
    // 如果 alert.note 存在，直接返回 note（兼容直接传入格式化好的消息）
    if (alert.note) {
      return alert.note.replace(/\\n/g, '\n');
    }
    
    return '未知预警类型';
  }

  /**
   * 批量发送通知
   */
  async notifyBatch(alerts, channel = 'console') {
    const results = [];
    for (const alert of alerts) {
      const result = await this.notify(alert.userId, alert, channel);
      results.push({ alertId: alert.id, success: result });
    }
    return results;
  }
}

/**
 * 控制台通知处理器
 */
function consoleHandler(userId, message, alert) {
  console.log('═══════════════════════════════════════');
  console.log('🔔 预警通知');
  console.log('═══════════════════════════════════════');
  console.log(message);
  console.log('═══════════════════════════════════════');
  return Promise.resolve();
}

/**
 * Telegram通知处理器
 */
function createTelegramHandler(botToken) {
  const TelegramBot = require('node-telegram-bot-api');
  const bot = new TelegramBot(botToken, { polling: false });
  
  return async function telegramHandler(userId, message, alert) {
    try {
      await bot.sendMessage(userId, message, { parse_mode: 'Markdown' });
      return true;
    } catch (error) {
      console.error('Telegram发送失败:', error.message);
      return false;
    }
  };
}

module.exports = { Notifier, consoleHandler, createTelegramHandler };
