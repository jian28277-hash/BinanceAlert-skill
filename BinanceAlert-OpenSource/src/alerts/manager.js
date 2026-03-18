/**
 * 预警管理器
 * 管理用户的价格预警
 */

const { v4: uuidv4 } = require('uuid');
const AlertStorage = require('../storage');

class AlertManager {
  constructor() {
    // 从持久化存储加载预警
    this.alerts = new Map();
    this.triggeredAlerts = new Map();
    this.loadFromStorage();
  }

  /**
   * 从存储加载预警
   */
  loadFromStorage() {
    const storedAlerts = AlertStorage.getPriceAlerts();
    for (const alert of storedAlerts) {
      this.alerts.set(alert.id, alert);
      if (alert.status === 'triggered') {
        this.triggeredAlerts.set(alert.id, alert);
      }
    }
    console.log(`✅ 从存储加载了 ${storedAlerts.length} 个价格预警`);
  }

  /**
   * 创建价格预警
   */
  createPriceAlert(userId, symbol, targetPrice, condition, options = {}) {
    const alert = {
      id: uuidv4(),
      userId,
      type: 'price',
      symbol: symbol.toUpperCase(),
      targetPrice: parseFloat(targetPrice),
      condition, // 'above' 或 'below'
      currentPrice: null,
      status: 'active',
      createdAt: Date.now(),
      triggeredAt: null,
      notifyOnce: options.notifyOnce !== false, // 默认只通知一次
      note: options.note || ''
    };

    this.alerts.set(alert.id, alert);
    AlertStorage.savePriceAlert(alert); // 持久化存储
    return alert;
  }

  /**
   * 创建涨跌幅预警
   */
  createChangeAlert(userId, symbol, changePercent, condition, options = {}) {
    const alert = {
      id: uuidv4(),
      userId,
      type: 'change',
      symbol: symbol.toUpperCase(),
      changePercent: parseFloat(changePercent),
      condition, // 'up' 或 'down'
      status: 'active',
      createdAt: Date.now(),
      triggeredAt: null,
      notifyOnce: options.notifyOnce !== false,
      note: options.note || ''
    };

    this.alerts.set(alert.id, alert);
    return alert;
  }

  /**
   * 获取用户的所有预警
   */
  getUserAlerts(userId) {
    const userAlerts = [];
    for (const alert of this.alerts.values()) {
      if (alert.userId === userId) {
        userAlerts.push(alert);
      }
    }
    return userAlerts.sort((a, b) => b.createdAt - a.createdAt);
  }

  /**
   * 获取单个预警
   */
  getAlert(alertId) {
    return this.alerts.get(alertId);
  }

  /**
   * 删除预警
   */
  deleteAlert(alertId) {
    const result = this.alerts.delete(alertId);
    if (result) {
      AlertStorage.deletePriceAlert(alertId); // 从存储删除
    }
    return result;
  }

  /**
   * 暂停/恢复预警
   */
  toggleAlert(alertId) {
    const alert = this.alerts.get(alertId);
    if (!alert) return null;
    
    alert.status = alert.status === 'active' ? 'paused' : 'active';
    AlertStorage.updatePriceAlert(alertId, { status: alert.status }); // 更新存储
    return alert;
  }

  /**
   * 检查价格预警
   */
  checkPriceAlerts(symbol, currentPrice) {
    const triggered = [];
    
    for (const alert of this.alerts.values()) {
      if (alert.type !== 'price' || alert.status !== 'active') continue;
      if (alert.symbol !== symbol) continue;
      
      let shouldTrigger = false;
      
      if (alert.condition === 'above' && currentPrice >= alert.targetPrice) {
        shouldTrigger = true;
      } else if (alert.condition === 'below' && currentPrice <= alert.targetPrice) {
        shouldTrigger = true;
      }
      
      if (shouldTrigger) {
        alert.currentPrice = currentPrice;
        alert.triggeredAt = Date.now();
        triggered.push({ ...alert });
        
        // 如果只通知一次，则标记为已触发
        if (alert.notifyOnce) {
          alert.status = 'triggered';
          this.triggeredAlerts.set(alert.id, alert);
          AlertStorage.updatePriceAlert(alert.id, { 
            status: 'triggered', 
            triggeredAt: alert.triggeredAt,
            currentPrice: currentPrice 
          }); // 更新存储
          
          // 保存触发历史
          AlertStorage.saveTriggeredHistory({
            alertId: alert.id,
            userId: alert.userId,
            type: 'price',
            symbol: alert.symbol,
            triggeredAt: Date.now(),
            price: currentPrice
          });
        }
      }
    }
    
    return triggered;
  }

  /**
   * 检查涨跌幅预警
   */
  checkChangeAlerts(symbol, changePercent) {
    const triggered = [];
    
    for (const alert of this.alerts.values()) {
      if (alert.type !== 'change' || alert.status !== 'active') continue;
      if (alert.symbol !== symbol) continue;
      
      let shouldTrigger = false;
      
      if (alert.condition === 'up' && changePercent >= alert.changePercent) {
        shouldTrigger = true;
      } else if (alert.condition === 'down' && changePercent <= -alert.changePercent) {
        shouldTrigger = true;
      }
      
      if (shouldTrigger) {
        alert.currentChange = changePercent;
        alert.triggeredAt = Date.now();
        triggered.push({ ...alert });
        
        if (alert.notifyOnce) {
          alert.status = 'triggered';
          this.triggeredAlerts.set(alert.id, alert);
        }
      }
    }
    
    return triggered;
  }

  /**
   * 获取统计信息
   */
  getStats() {
    let active = 0;
    let paused = 0;
    let triggered = 0;
    const symbolCount = new Set();
    
    for (const alert of this.alerts.values()) {
      if (alert.status === 'active') active++;
      else if (alert.status === 'paused') paused++;
      else if (alert.status === 'triggered') triggered++;
      symbolCount.add(alert.symbol);
    }
    
    return {
      total: this.alerts.size,
      active,
      paused,
      triggered,
      uniqueSymbols: symbolCount.size
    };
  }

  /**
   * 清理旧数据
   */
  cleanup(maxAge = 7 * 24 * 60 * 60 * 1000) { // 默认7天
    const now = Date.now();
    let cleaned = 0;
    
    for (const [id, alert] of this.alerts) {
      if (alert.status === 'triggered' && (now - alert.triggeredAt) > maxAge) {
        this.alerts.delete(id);
        cleaned++;
      }
    }
    
    return cleaned;
  }
}

module.exports = AlertManager;
