/**
 * Alpha空投监控器
 * 监控币安Alpha代币的积分、空投活动
 */

const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const AlertStorage = require('../storage');

class AlphaAirdropMonitor {
  constructor() {
    this.airdropAlerts = new Map();
    this.alphaTokens = [];
    this.lastUpdate = null;
    
    // 从持久化存储加载预警
    this.loadFromStorage();
  }
  
  /**
   * 从存储加载预警
   */
  loadFromStorage() {
    const storedAlerts = AlertStorage.getAlphaAlerts();
    for (const alert of storedAlerts) {
      this.airdropAlerts.set(alert.id, alert);
    }
    console.log(`✅ 从存储加载了 ${storedAlerts.length} 个Alpha空投预警`);
  }

  /**
   * 获取币安Alpha代币列表
   */
  async getAlphaTokens() {
    try {
      const response = await axios.post(
        'https://web3.binance.com/bapi/defi/v1/public/wallet-direct/buw/wallet/market/token/pulse/unified/rank/list',
        {
          rankType: 20,  // Alpha tokens
          period: 50,    // 24h
          sortBy: 80,    // KYC holders
          orderAsc: false,
          page: 1,
          size: 100
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'Accept-Encoding': 'identity'
          },
          timeout: 10000
        }
      );

      if (response.data.code !== '000000') {
        throw new Error(response.data.message);
      }

      return response.data.data?.tokens || [];
    } catch (error) {
      console.error('获取Alpha代币失败:', error.message);
      return [];
    }
  }

  /**
   * 分析Alpha代币空投机会
   */
  analyzeAirdropOpportunities(tokens) {
    const opportunities = [];
    
    for (const token of tokens) {
      const analysis = {
        symbol: token.symbol,
        contractAddress: token.contractAddress,
        chainId: token.chainId,
        price: parseFloat(token.price),
        marketCap: parseFloat(token.marketCap),
        kycHolders: parseInt(token.kycHolders) || 0,
        holders: parseInt(token.holders) || 0,
        alphaPoints: this.extractAlphaPoints(token),
        volume24h: parseFloat(token.volume24h) || 0,
        change24h: parseFloat(token.percentChange24h) || 0,
        riskLevel: token.auditInfo?.riskLevel || 0,
        tags: token.tokenTag || {},
        score: 0,  // 空投潜力评分
        reasons: []
      };

      // 计算空投潜力评分
      let score = 0;

      // 1. KYC持有者比例高 = 更可能空投
      const kycRatio = analysis.kycHolders / (analysis.holders || 1);
      if (kycRatio > 0.3) {
        score += 20;
        analysis.reasons.push('KYC持有者比例高');
      }

      // 2. 交易量活跃
      if (analysis.volume24h > 1000000) {
        score += 15;
        analysis.reasons.push('24h交易量超100万');
      }

      // 3. 价格稳定或上涨
      if (analysis.change24h > -5 && analysis.change24h < 50) {
        score += 10;
        analysis.reasons.push('价格走势健康');
      }

      // 4. 市值适中（不太大也不太小）
      if (analysis.marketCap > 1000000 && analysis.marketCap < 100000000) {
        score += 15;
        analysis.reasons.push('市值适中，有空投空间');
      }

      // 5. 低风险
      if (analysis.riskLevel === 1) {
        score += 10;
        analysis.reasons.push('合约风险低');
      }

      // 6. 有Alpha积分标签
      if (analysis.alphaPoints > 0) {
        score += 30;
        analysis.reasons.push('有Alpha积分奖励');
      }

      analysis.score = score;
      
      if (score >= 50) {
        opportunities.push(analysis);
      }
    }

    // 按评分排序
    return opportunities.sort((a, b) => b.score - a.score);
  }

  /**
   * 提取Alpha积分信息
   */
  extractAlphaPoints(token) {
    const tags = token.tokenTag || {};
    for (const category of Object.values(tags)) {
      for (const tag of category) {
        if (tag.tagName?.includes('Alpha Points') || tag.languageKey?.includes('alpha-points')) {
          // 提取倍数，如 "4x Alpha Points"
          const match = tag.tagName.match(/(\d+)x/);
          return match ? parseInt(match[1]) : 1;
        }
      }
    }
    return 0;
  }

  /**
   * 创建空投预警
   */
  createAirdropAlert(userId, options = {}) {
    const alert = {
      id: uuidv4(),
      userId,
      type: 'alpha_airdrop',
      status: 'active',
      createdAt: Date.now(),
      minScore: options.minScore || 60,  // 最低评分阈值
      minKycHolders: options.minKycHolders || 1000,
      requireAlphaPoints: options.requireAlphaPoints !== false,
      chains: options.chains || ['56', '8453', 'CT_501'],  // BSC, Base, Solana
      note: options.note || ''
    };
    
    this.airdropAlerts.set(alert.id, alert);
    AlertStorage.saveAlphaAlert(alert); // 持久化存储
    return alert;
  }

  /**
   * 获取用户的空投预警
   */
  getUserAirdropAlerts(userId) {
    const alerts = [];
    for (const alert of this.airdropAlerts.values()) {
      if (alert.userId === userId) {
        alerts.push(alert);
      }
    }
    return alerts;
  }

  /**
   * 删除空投预警
   */
  deleteAirdropAlert(alertId) {
    const result = this.airdropAlerts.delete(alertId);
    if (result) {
      AlertStorage.deleteAlphaAlert(alertId); // 从存储删除
    }
    return result;
  }

  /**
   * 检查空投机会并触发预警
   */
  async checkAirdropOpportunities() {
    const tokens = await this.getAlphaTokens();
    this.alphaTokens = tokens;
    this.lastUpdate = Date.now();
    
    const opportunities = this.analyzeAirdropOpportunities(tokens);
    const triggered = [];
    
    // 检查每个预警
    for (const alert of this.airdropAlerts.values()) {
      if (alert.status !== 'active') continue;
      
      const matches = opportunities.filter(opp => {
        if (opp.score < alert.minScore) return false;
        if (opp.kycHolders < alert.minKycHolders) return false;
        if (alert.requireAlphaPoints && opp.alphaPoints === 0) return false;
        if (!alert.chains.includes(opp.chainId)) return false;
        return true;
      });
      
      if (matches.length > 0) {
        triggered.push({
          alert,
          opportunities: matches
        });
      }
    }
    
    return { opportunities, triggered };
  }

  /**
   * 格式化空投通知
   */
  formatAirdropNotification(opportunities) {
    let text = `🎯 *Alpha空投机会预警*\\n\\n`;
    
    text += `发现 *${opportunities.length}* 个高潜力空投代币\\n\\n`;
    
    opportunities.slice(0, 5).forEach((opp, i) => {
      text += `${i + 1}. *$${opp.symbol}* ⭐${opp.score}分\\n`;
      text += `   💰 价格: $${opp.price.toFixed(6)}\\n`;
      text += `   👥 KYC持有者: ${opp.kycHolders.toLocaleString()}\\n`;
      text += `   📊 市值: $${(opp.marketCap / 1000000).toFixed(2)}M\\n`;
      if (opp.alphaPoints > 0) {
        text += `   🎁 Alpha积分: ${opp.alphaPoints}x\\n`;
      }
      text += `   ✅ 亮点: ${opp.reasons.slice(0, 2).join(', ')}\\n\\n`;
    });
    
    text += `⏰ ${new Date().toLocaleString()}\\n`;
    text += `⚠️ 本分析仅供参考，不构成投资建议。`;
    
    return text;
  }

  /**
   * 获取统计
   */
  getStats() {
    return {
      totalTokens: this.alphaTokens.length,
      totalAlerts: this.airdropAlerts.size,
      lastUpdate: this.lastUpdate,
      chains: [...new Set(this.alphaTokens.map(t => t.chainId))]
    };
  }
}

module.exports = AlphaAirdropMonitor;
