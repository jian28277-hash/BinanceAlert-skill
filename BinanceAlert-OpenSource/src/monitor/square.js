/**
 * 币安公告监控器
 * 监控币安官方公告（新币上线、空投等）
 */

const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const AlertStorage = require('../storage');

class BinanceSquareMonitor {
  constructor() {
    this.announcements = [];
    this.alertRules = new Map();
    this.lastCheck = null;
    
    // 从持久化存储加载预警
    this.loadFromStorage();
    
    // 币安公告分类
    this.catalogIds = {
      newListing: 48,      // 新币上线
      latestNews: 49,      // 最新公告
      apiUpdates: 51,      // API更新
      maintenance: 52,     // 系统维护
      airdrops: 161,       // 空投
    };
    
    // 关键词配置
    this.keywords = {
      alphaListing: ['Alpha', 'HODLer Airdrops', '空投', 'airdrop'],
      newListing: ['Will List', '上线', 'listing'],
      futures: ['Futures', '合约', 'perpetual'],
      earn: ['Earn', '理财', 'Simple Earn']
    };
  }
  
  /**
   * 从存储加载预警
   */
  loadFromStorage() {
    const storedAlerts = AlertStorage.getSquareAlerts();
    for (const alert of storedAlerts) {
      this.alertRules.set(alert.id, alert);
    }
    console.log(`✅ 从存储加载了 ${storedAlerts.length} 个币安广场预警`);
  }

  /**
   * 获取币安公告
   */
  async getAnnouncements(catalogId = 48, pageSize = 20) {
    try {
      console.log(`📡 正在获取币安公告 (分类: ${catalogId})...`);
      
      const response = await axios.get(
        'https://www.binance.com/bapi/composite/v1/public/cms/article/catalog/list/query',
        {
          params: {
            catalogId: catalogId,
            pageNo: 1,
            pageSize: pageSize
          },
          headers: {
            'Accept': 'application/json',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
          },
          timeout: 10000
        }
      );
      
      if (response.data?.code === '000000' && response.data?.data?.articles) {
        const articles = response.data.data.articles;
        console.log(`✅ 获取到 ${articles.length} 条公告`);
        return articles.map(article => ({
          id: `article_${article.id}`,
          title: article.title,
          code: article.code,
          content: article.title, // 标题包含关键信息
          publishedAt: article.publishDate ? new Date(article.publishDate).getTime() : Date.now(),
          catalogId: catalogId,
          sourceAccount: 'Binance Official'
        }));
      }
      
      console.log('⚠️ API返回异常，使用模拟数据');
      return this.getMockData();
      
    } catch (error) {
      console.error(`获取公告失败:`, error.message);
      return this.getMockData();
    }
  }

  /**
   * 获取币安广场内容（兼容旧接口）
   */
  async getSquareContent() {
    // 同时获取新币上线和空投公告
    const newListings = await this.getAnnouncements(this.catalogIds.newListing, 10);
    const airdrops = await this.getAnnouncements(this.catalogIds.airdrops, 5);
    
    // 合并并去重
    const allContents = [...newListings, ...airdrops];
    const seen = new Set();
    return allContents.filter(item => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }

  /**
   * 模拟数据（用于测试）
   */
  getMockData() {
    return [
      {
        id: 'article_mock_001',
        title: 'Introducing Midnight (NIGHT) on Binance HODLer Airdrops!',
        code: 'mock',
        content: 'Introducing Midnight (NIGHT) on Binance HODLer Airdrops! Earn NIGHT With Retroactive BNB Simple Earn Subscriptions',
        publishedAt: Date.now() - 3600000,
        catalogId: 161,
        sourceAccount: 'Binance Official'
      }
    ];
  }

  /**
   * 解析Alpha空投公告
   */
  parseAlphaAnnouncement(content) {
    const info = {
      tokenSymbol: null,
      tokenName: null,
      listingTime: null,
      scoreThreshold: null,
      scoreDecrease: null,
      decreaseInterval: null,
      airdropAmount: null,
      consumePoints: null,
      claimDeadline: null,
      isFirstCome: false,
      isHODLerAirdrop: false
    };

    // 检测 HODLer Airdrops
    if (content.includes('HODLer Airdrops')) {
      info.isHODLerAirdrop = true;
    }

    // 提取代币信息 - HODLer Airdrops 格式
    const hodlerMatch = content.match(/Introducing\s+(\w+)\s*\(([A-Z0-9]+)\)/i) ||
                        content.match(/(\w+)\s*\(([A-Z0-9]+)\)\s+on.*HODLer/i);
    
    // 提取代币信息 - Alpha 格式
    const alphaMatch = content.match(/上线\s+(\w+)\s*\(([A-Z0-9]+)\)/i) ||
                       content.match(/首个上线\s+(\w+)\s*\(([A-Z0-9]+)\)/i);
    
    const tokenMatch = hodlerMatch || alphaMatch;
    if (tokenMatch) {
      info.tokenName = tokenMatch[1];
      info.tokenSymbol = tokenMatch[2];
    }

    // 提取时间
    const timeMatch = content.match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日\s*(\d{1,2}):(\d{2})\s*\(UTC\+8\)/);
    if (timeMatch) {
      const [_, year, month, day, hour, minute] = timeMatch;
      info.listingTime = new Date(`${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}T${hour.padStart(2, '0')}:${minute}:00+08:00`).getTime();
    }

    // 提取积分门槛
    const scoreMatch = content.match(/至少\s+(\d+)\s*个.*积分/i) ||
                       content.match(/门槛.*?(\d+)\s*分/i) ||
                       content.match(/(\d+)\s*个币安 Alpha 积分/);
    if (scoreMatch) {
      info.scoreThreshold = parseInt(scoreMatch[1]);
    }

    // 提取分数递减规则
    const decreaseMatch = content.match(/每\s*(\d+)\s*分钟.*降低\s*(\d+)\s*分/i) ||
                          content.match(/每五分钟自动降低\s*(\d+)\s*分/);
    if (decreaseMatch) {
      info.decreaseInterval = parseInt(decreaseMatch[1]) || 5;
      info.scoreDecrease = parseInt(decreaseMatch[2]);
    }

    // 提取空投数量
    const amountMatch = content.match(/申领\s*([\d,]+)\s*个.*代币/i) ||
                        content.match(/空投.*?([\d,]+)\s*个/);
    if (amountMatch) {
      info.airdropAmount = parseInt(amountMatch[1].replace(/,/g, ''));
    }

    // 提取消耗积分
    const consumeMatch = content.match(/消耗\s*(\d+)\s*个.*积分/i);
    if (consumeMatch) {
      info.consumePoints = parseInt(consumeMatch[1]);
    }

    // 提取截止时间
    const deadlineMatch = content.match(/(\d+)\s*小时内.*确认/i) ||
                          content.match(/(\d+)\s*小时内.*申领/);
    if (deadlineMatch) {
      info.claimDeadline = parseInt(deadlineMatch[1]);
    }

    // 是否先到先得
    info.isFirstCome = content.includes('先到先得') || content.includes('FCFS');

    return info;
  }

  /**
   * 计算当前积分门槛
   */
  calculateCurrentThreshold(initialScore, decreaseAmount, decreaseInterval, startTime) {
    if (!initialScore || !decreaseAmount || !decreaseInterval || !startTime) {
      return initialScore;
    }

    const now = Date.now();
    const elapsedMinutes = Math.floor((now - startTime) / (60 * 1000));
    const decreaseCount = Math.floor(elapsedMinutes / decreaseInterval);
    const currentThreshold = initialScore - (decreaseCount * decreaseAmount);

    return Math.max(0, currentThreshold);
  }

  /**
   * 创建空投监控预警
   */
  createAirdropAlert(userId, options = {}) {
    const alert = {
      id: uuidv4(),
      userId,
      type: 'square_alpha_airdrop',
      status: 'active',
      createdAt: Date.now(),
      minScore: options.minScore || 0,
      targetTokens: options.targetTokens || [],
      notifyOnNew: options.notifyOnNew !== false,
      notifyOnThreshold: options.notifyOnThreshold !== false,
      note: options.note || ''
    };

    this.alertRules.set(alert.id, alert);
    AlertStorage.saveSquareAlert(alert); // 持久化存储
    return alert;
  }

  /**
   * 删除预警
   */
  deleteAlert(alertId) {
    const result = this.alertRules.delete(alertId);
    if (result) {
      AlertStorage.deleteSquareAlert(alertId); // 从存储删除
    }
    return result;
  }

  /**
   * 检查公告
   */
  async checkAnnouncements() {
    const contents = await this.getSquareContent();
    const newAnnouncements = [];
    const triggeredAlerts = [];

    for (const content of contents) {
      // 检查是否是已记录的公告
      const exists = this.announcements.find(a => a.id === content.id);
      if (exists) continue;

      // 解析公告
      const parsed = this.parseAlphaAnnouncement(content.content || content.title);
      
      // 只要有代币符号或者是HODLer空投就记录
      if (parsed.tokenSymbol || parsed.isHODLerAirdrop) {
        const announcement = {
          id: content.id,
          ...parsed,
          title: content.title,
          rawContent: content.content || content.title,
          publishedAt: content.publishedAt || Date.now(),
          detectedAt: Date.now()
        };

        this.announcements.push(announcement);
        newAnnouncements.push(announcement);

        // 检查是否触发预警
        for (const alert of this.alertRules.values()) {
          if (alert.status !== 'active') continue;

          let shouldTrigger = false;

          // 新公告提醒
          if (alert.notifyOnNew) {
            if (alert.targetTokens.length === 0 || 
                (parsed.tokenSymbol && alert.targetTokens.includes(parsed.tokenSymbol))) {
              shouldTrigger = true;
            }
          }

          // 门槛降到目标分数
          if (alert.notifyOnThreshold && alert.minScore > 0 && parsed.scoreThreshold) {
            const currentThreshold = this.calculateCurrentThreshold(
              parsed.scoreThreshold,
              parsed.scoreDecrease || 5,
              parsed.decreaseInterval || 5,
              announcement.publishedAt
            );

            if (currentThreshold <= alert.minScore) {
              shouldTrigger = true;
              announcement.currentThreshold = currentThreshold;
            }
          }

          if (shouldTrigger) {
            triggeredAlerts.push({
              alert,
              announcement
            });
          }
        }
      }
    }

    this.lastCheck = Date.now();
    return { newAnnouncements, triggeredAlerts };
  }

  /**
   * 格式化通知消息
   */
  formatNotification(announcement) {
    let text = `🎯 *币安公告*\n`;
    
    if (announcement.isHODLerAirdrop) {
      text = `🎁 *币安 HODLer 空投*\n`;
    }
    
    text += `\n📢 ${announcement.title}\n`;
    
    if (announcement.tokenSymbol) {
      text += `\n💎 代币: *$${announcement.tokenSymbol}*\n`;
    }
    
    if (announcement.listingTime) {
      text += `⏰ 交易开始: ${new Date(announcement.listingTime).toLocaleString()}\n`;
    }
    
    if (announcement.scoreThreshold) {
      let thresholdText = `🎫 初始积分门槛: ${announcement.scoreThreshold} 分\n`;
      
      if (announcement.scoreDecrease) {
        const current = this.calculateCurrentThreshold(
          announcement.scoreThreshold,
          announcement.scoreDecrease,
          announcement.decreaseInterval || 5,
          announcement.publishedAt
        );
        thresholdText += `📉 当前门槛: ${current} 分 (每${announcement.decreaseInterval || 5}分钟降${announcement.scoreDecrease}分)\n`;
      }
      
      text += thresholdText;
    }
    
    if (announcement.airdropAmount) {
      text += `🎁 空投数量: ${announcement.airdropAmount.toLocaleString()} 个代币\n`;
    }
    
    if (announcement.consumePoints) {
      text += `💰 消耗积分: ${announcement.consumePoints} 分\n`;
    }
    
    if (announcement.claimDeadline) {
      text += `⏳ 申领期限: ${announcement.claimDeadline} 小时内\n`;
    }
    
    if (announcement.isFirstCome) {
      text += `⚡ 先到先得\n`;
    }
    
    text += `\n📅 公告时间: ${new Date(announcement.publishedAt).toLocaleString()}\n`;
    text += `🔔 检测到: ${new Date(announcement.detectedAt).toLocaleString()}\n\n`;
    text += `⚠️ 请及时前往币安查看详情！`;

    return text;
  }

  /**
   * 获取用户的预警
   */
  getUserAlerts(userId) {
    const alerts = [];
    for (const alert of this.alertRules.values()) {
      if (alert.userId === userId) {
        alerts.push(alert);
      }
    }
    return alerts;
  }

  /**
   * 删除预警
   */
  deleteAlert(alertId) {
    const result = this.alertRules.delete(alertId);
    if (result) {
      AlertStorage.deleteSquareAlert(alertId);
    }
    return result;
  }

  /**
   * 获取统计
   */
  getStats() {
    return {
      totalAnnouncements: this.announcements.length,
      totalAlerts: this.alertRules.size,
      lastCheck: this.lastCheck,
      recentAnnouncements: this.announcements.slice(-5).map(a => ({
        symbol: a.tokenSymbol,
        title: a.title,
        scoreThreshold: a.scoreThreshold,
        publishedAt: a.publishedAt
      }))
    };
  }
}

module.exports = BinanceSquareMonitor;
