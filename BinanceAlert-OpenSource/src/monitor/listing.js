/**
 * 新币监控器
 * 监控币安新币上线
 */

const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const AlertStorage = require('../storage');

class NewListingMonitor {
  constructor() {
    this.knownSymbols = new Set();
    this.listingAlerts = new Map();
    this.listingHistory = [];
    this.lastCheck = null;
    
    // 从持久化存储加载预警
    this.loadFromStorage();
  }
  
  /**
   * 从存储加载预警
   */
  loadFromStorage() {
    const storedAlerts = AlertStorage.getListingAlerts();
    for (const alert of storedAlerts) {
      this.listingAlerts.set(alert.id, alert);
    }
    console.log(`✅ 从存储加载了 ${storedAlerts.length} 个新币上线预警`);
  }

  /**
   * 获取币安所有交易对
   */
  async getAllSymbols() {
    try {
      const response = await axios.get('https://api.binance.com/api/v3/exchangeInfo', {
        timeout: 10000
      });
      return response.data.symbols.filter(s => s.status === 'TRADING');
    } catch (error) {
      console.error('获取交易对失败:', error.message);
      return [];
    }
  }

  /**
   * 获取币安最新公告（模拟，实际需爬取公告页面）
   */
  async getLatestListings() {
    try {
      // 获取24小时内新上线的交易对（通过时间判断）
      const symbols = await this.getAllSymbols();
      const now = Date.now();
      const oneDayAgo = now - 24 * 60 * 60 * 1000;
      
      // 筛选可能是新上线的（这里简化处理，实际应该爬取公告）
      const newListings = symbols.filter(s => {
        // 如果之前没见过，认为是新的
        return !this.knownSymbols.has(s.symbol);
      });
      
      return newListings;
    } catch (error) {
      console.error('获取新币列表失败:', error.message);
      return [];
    }
  }

  /**
   * 初始化已知交易对
   */
  async initialize() {
    const symbols = await this.getAllSymbols();
    for (const s of symbols) {
      this.knownSymbols.add(s.symbol);
    }
    console.log(`✅ 新币监控器初始化完成，已记录 ${this.knownSymbols.size} 个交易对`);
  }

  /**
   * 检查新币
   */
  async checkNewListings() {
    const currentSymbols = await this.getAllSymbols();
    const newListings = [];
    
    for (const symbol of currentSymbols) {
      if (!this.knownSymbols.has(symbol.symbol)) {
        newListings.push(symbol);
        this.knownSymbols.add(symbol.symbol);
        
        // 记录历史
        this.listingHistory.push({
          symbol: symbol.symbol,
          baseAsset: symbol.baseAsset,
          quoteAsset: symbol.quoteAsset,
          listedAt: Date.now()
        });
      }
    }
    
    this.lastCheck = Date.now();
    return newListings;
  }

  /**
   * 创建新币提醒
   */
  createListingAlert(userId, options = {}) {
    const alert = {
      id: uuidv4(),
      userId,
      type: 'new_listing',
      status: 'active',
      createdAt: Date.now(),
      notifyBeforeMinutes: options.notifyBeforeMinutes || 30,
      autoNotify: options.autoNotify !== false,
      filters: {
        quoteAsset: options.quoteAsset || ['USDT'],  // 只监控特定交易对
        minVolume: options.minVolume || 0
      },
      note: options.note || ''
    };
    
    this.listingAlerts.set(alert.id, alert);
    AlertStorage.saveListingAlert(alert); // 持久化存储
    return alert;
  }

  /**
   * 获取用户的新币提醒
   */
  getUserListingAlerts(userId) {
    const alerts = [];
    for (const alert of this.listingAlerts.values()) {
      if (alert.userId === userId) {
        alerts.push(alert);
      }
    }
    return alerts;
  }

  /**
   * 删除提醒
   */
  deleteListingAlert(alertId) {
    const result = this.listingAlerts.delete(alertId);
    if (result) {
      AlertStorage.deleteListingAlert(alertId); // 从存储删除
    }
    return result;
  }

  /**
   * 获取新币历史
   */
  getListingHistory(hours = 24) {
    const since = Date.now() - hours * 60 * 60 * 1000;
    return this.listingHistory
      .filter(h => h.listedAt >= since)
      .sort((a, b) => b.listedAt - a.listedAt);
  }

  /**
   * 格式化新币通知
   */
  formatNewListingNotification(listing) {
    return `🚀 *新币上线提醒*\\n\\n` +
      `交易对: *${listing.symbol}*\\n` +
      `基础资产: ${listing.baseAsset}\\n` +
      `计价资产: ${listing.quoteAsset}\\n` +
      `上线时间: ${new Date().toLocaleString()}\\n\\n` +
      `💡 提示：新币上线通常伴随高波动，请注意风险`;
  }

  /**
   * 获取统计
   */
  getStats() {
    return {
      totalTracked: this.knownSymbols.size,
      totalAlerts: this.listingAlerts.size,
      newListings24h: this.getListingHistory(24).length,
      newListings7d: this.getListingHistory(24 * 7).length,
      lastCheck: this.lastCheck
    };
  }
}

module.exports = NewListingMonitor;
