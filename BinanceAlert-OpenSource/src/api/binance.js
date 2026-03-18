/**
 * 币安API封装
 */

const axios = require('axios');

class BinanceAPI {
  constructor() {
    this.client = axios.create({
      baseURL: 'https://api.binance.com',
      timeout: 10000
    });
  }

  /**
   * 获取所有交易对价格
   */
  async getAllPrices() {
    try {
      const response = await this.client.get('/api/v3/ticker/price');
      const prices = {};
      for (const item of response.data) {
        prices[item.symbol] = parseFloat(item.price);
      }
      return prices;
    } catch (error) {
      console.error('获取价格失败:', error.message);
      return {};
    }
  }

  /**
   * 获取24小时价格变动
   */
  async get24hChange() {
    try {
      const response = await this.client.get('/api/v3/ticker/24hr');
      const changes = {};
      for (const item of response.data) {
        changes[item.symbol] = {
          price: parseFloat(item.lastPrice),
          change: parseFloat(item.priceChangePercent),
          high: parseFloat(item.highPrice),
          low: parseFloat(item.lowPrice),
          volume: parseFloat(item.volume),
          quoteVolume: parseFloat(item.quoteVolume)
        };
      }
      return changes;
    } catch (error) {
      console.error('获取24h数据失败:', error.message);
      return {};
    }
  }

  /**
   * 获取指定交易对价格
   */
  async getPrice(symbol) {
    try {
      const response = await this.client.get('/api/v3/ticker/price', {
        params: { symbol: symbol.toUpperCase() }
      });
      return parseFloat(response.data.price);
    } catch (error) {
      console.error(`获取${symbol}价格失败:`, error.message);
      return null;
    }
  }

  /**
   * 获取交易对信息
   */
  async getExchangeInfo() {
    try {
      const response = await this.client.get('/api/v3/exchangeInfo');
      return response.data;
    } catch (error) {
      console.error('获取交易信息失败:', error.message);
      return null;
    }
  }

  /**
   * 搜索交易对
   */
  searchSymbols(symbols, keyword) {
    const upperKeyword = keyword.toUpperCase();
    return symbols.filter(s => 
      s.symbol.includes(upperKeyword) ||
      (s.baseAsset && s.baseAsset.includes(upperKeyword))
    );
  }
}

module.exports = BinanceAPI;
