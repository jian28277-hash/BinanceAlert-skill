/**
 * 数据存储
 * 使用原生JSON文件持久化存储预警数据
 */

const fs = require('fs');
const path = require('path');

const DATA_FILE = path.join(__dirname, '../../data/alerts.json');

// 确保数据目录存在
const dataDir = path.dirname(DATA_FILE);
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

// 初始化数据文件
if (!fs.existsSync(DATA_FILE)) {
  fs.writeFileSync(DATA_FILE, JSON.stringify({
    priceAlerts: [],
    changeAlerts: [],
    listingAlerts: [],
    alphaAlerts: [],
    squareAlerts: [],
    triggeredHistory: []
  }, null, 2));
}

function readData() {
  try {
    const data = fs.readFileSync(DATA_FILE, 'utf8');
    return JSON.parse(data);
  } catch (e) {
    return {
      priceAlerts: [],
      changeAlerts: [],
      listingAlerts: [],
      alphaAlerts: [],
      squareAlerts: [],
      triggeredHistory: []
    };
  }
}

function writeData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

class AlertStorage {
  /**
   * 保存价格预警
   */
  static savePriceAlert(alert) {
    const data = readData();
    data.priceAlerts.push(alert);
    writeData(data);
  }

  /**
   * 获取所有价格预警
   */
  static getPriceAlerts() {
    return readData().priceAlerts;
  }

  /**
   * 更新价格预警
   */
  static updatePriceAlert(alertId, updates) {
    const data = readData();
    const index = data.priceAlerts.findIndex(a => a.id === alertId);
    if (index !== -1) {
      data.priceAlerts[index] = { ...data.priceAlerts[index], ...updates };
      writeData(data);
    }
  }

  /**
   * 删除价格预警
   */
  static deletePriceAlert(alertId) {
    const data = readData();
    data.priceAlerts = data.priceAlerts.filter(a => a.id !== alertId);
    writeData(data);
  }

  // ========== 新币上线预警 ==========
  static saveListingAlert(alert) {
    const data = readData();
    data.listingAlerts.push(alert);
    writeData(data);
  }

  static getListingAlerts() {
    return readData().listingAlerts;
  }

  static deleteListingAlert(alertId) {
    const data = readData();
    data.listingAlerts = data.listingAlerts.filter(a => a.id !== alertId);
    writeData(data);
  }

  // ========== Alpha空投预警 ==========
  static saveAlphaAlert(alert) {
    const data = readData();
    data.alphaAlerts.push(alert);
    writeData(data);
  }

  static getAlphaAlerts() {
    return readData().alphaAlerts;
  }

  static deleteAlphaAlert(alertId) {
    const data = readData();
    data.alphaAlerts = data.alphaAlerts.filter(a => a.id !== alertId);
    writeData(data);
  }

  // ========== 币安广场预警 ==========
  static saveSquareAlert(alert) {
    const data = readData();
    data.squareAlerts.push(alert);
    writeData(data);
  }

  static getSquareAlerts() {
    return readData().squareAlerts;
  }

  static deleteSquareAlert(alertId) {
    const data = readData();
    data.squareAlerts = data.squareAlerts.filter(a => a.id !== alertId);
    writeData(data);
  }

  /**
   * 获取所有活跃预警
   */
  static getAllActiveAlerts() {
    const data = readData();
    return {
      priceAlerts: data.priceAlerts.filter(a => a.status === 'active'),
      changeAlerts: data.changeAlerts.filter(a => a.status === 'active'),
      listingAlerts: data.listingAlerts.filter(a => a.status === 'active'),
      alphaAlerts: data.alphaAlerts.filter(a => a.status === 'active'),
      squareAlerts: data.squareAlerts.filter(a => a.status === 'active')
    };
  }
}

module.exports = AlertStorage;
