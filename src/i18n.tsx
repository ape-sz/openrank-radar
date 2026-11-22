import {createContext, useContext, useEffect, useMemo, useState} from 'react'
import type {ReactNode} from 'react'
import type {Source} from './types'

export type Locale = 'zh-CN' | 'zh-TW' | 'en'

export const LOCALE_STORAGE_KEY = 'openrank-radar:locale'

type Values = Record<string, number | string>

const dictionaries = {
  'zh-CN': {
    localeName: '简体中文', changeLanguage: '切换语言', brandHome: 'OpenRank Radar 首页', tagline: '跨社区开源线索索引',
    sourceSelection: '索引源选择', targetIndex: '目标索引', selectedCount: '已选择 {selected}/{total}', sourceFilter: '筛选来源', sourceFilterAria: '筛选搜索源', selectAll: '全选', selectVisible: '全选可见', clear: '清除', sourceSelectionStatus: '已选择 {selected} 个，共 {total} 个搜索源', loadingSources: '正在读取社区…', noMatchingSources: '没有匹配的搜索源', sourceSearch: '{name} 作为搜索源',
    searchHeading: '找到值得关注的开源线索', searchDescription: '一次检索代码托管、AI 开源与开发者社区。Stars、Likes、Upvotes、Points、Votes 均为各站原生热度指标，并按数值统一排序。', offline: '浏览器当前离线。已有结果仍可查看，恢复网络后可重试。', searchKeyword: '搜索关键词', searchPlaceholder: '例如：vector database、agent、OCR', minimumQuery: '至少输入 2 个字符', advanced: '高级设置', stop: '停止', search: '搜索', resultLimit: '每个社区返回数量', resultCount: '{count} 条结果', optionalMemoryToken: '可选，仅保存在当前页面内存中',
    searchIncomplete: '本次搜索未完成', retry: '重试', results: '搜索结果', noResults: '本次没有找到匹配结果', noResultsForQuery: '关键词“{query}”在所选社区暂无结果。请更换关键词或索引源。', initialTitle: '已索引多类开源社区', initialDescription: '覆盖主流代码托管平台、重要 AI 模型社区与开发者社区。结果保留各站原生热度指标并统一降序排列，便于快速建立研究清单。', copyMarkdown: '复制 Markdown', copied: '已复制', exportMarkdown: '导出 .md', exportCsv: '导出 CSV', exportJson: '导出 JSON', copiedAnnouncement: 'Markdown 已复制',
    searchStatus: '社区搜索状态', waiting: '{name} 等待中', searching: '{name} 搜索中', completed: '{name} 完成，返回 {count} 条结果', failed: '{name} 失败{detail}', errorDetail: '：{error}', sourceInfo: '{name}：{description}', listSeparator: '；', rateLimitReset: '限额重置：{date}。可添加令牌后重试。', failedCommunities: '{count} 个社区搜索失败', loadingSearch: '正在搜索', sourceAccessDenied: '请求被拒绝，请检查令牌或稍后重试', sourceRateLimited: '已达到请求限额', sourceRequestFailed: '请求失败', sourceTimedOut: '响应超时', sourceStopped: '搜索已停止', sourceUnavailable: '暂时无法访问', customSourceFailed: '自定义源请求失败',
    filters: '结果筛选', visibleSummary: '显示 {visible} / 本次返回 {total}{active}', activeFilters: ' · {count} 个筛选', sort: '排序：{value}', popularityDescending: '热度从高到低', recentlyUpdated: '最近更新', ranking: '排名：{value}', rawPopularity: '原始热度', sourceRelative: '各源内排名', source: '索引源：{value}', language: '语言：{value}', all: '全部', minimumPopularity: '最低热度', includeArchived: '包含归档', clearFilters: '清除筛选',
    rank: '第 {rank} 名，热度 {score} {metric}', archived: '已归档', copyResultLink: '复制结果链接', copyResultLinkAria: '复制 {name} 的链接', noDescription: '暂无内容概述', popularity: '热度 {score} {metric}', updatedAt: '更新于 {date}', topics: '主题',
    historySaved: '历史与保存', recentSearches: '最近搜索', savedSearches: '已保存', sourcesCount: '{count} 个来源', recentSearchEmpty: '成功搜索后会出现在这里', saveCurrentSearch: '保存当前搜索', saveSearchPrompt: '为当前搜索命名',
    addSource: '添加搜索源', editSource: '编辑 {name}', deleteSource: '删除 {name}', deleteSourceConfirm: '删除搜索源“{name}”？', editSearchSource: '编辑搜索源', addSearchSource: '添加搜索源', customSourceSubtitle: '连接公开 HTTPS JSON API；配置仅保存在本机。', basicInformation: '基本信息', displayName: '显示名称', tier: '分类', popularityMetric: '热度指标', requestUrlTemplate: '请求 URL 模板', resultMapping: '结果定位', itemsPath: '结果数组路径', itemNamePath: '项目名称路径', itemUrlPath: '项目链接路径', scorePath: '热度数值路径', optionalMapping: '可选映射', descriptionPath: '概述路径', languagePath: '语言路径', updatedAtPath: '更新时间路径', topicsPath: '主题数组路径', connectionSuccess: '连接成功，映射到 {count} 条示例结果', connectionFailed: '连接测试失败', testing: '正在测试…', testConnection: '测试连接', saveSource: '保存来源',
    sourceWebsite: '{name}，在新标签页打开官方网站', opensNewTab: '（在新标签页打开）', queryTooShort: '请输入至少 2 个字符。', sourceRequired: '请至少选择一个索引源。', browserOffline: '浏览器当前离线。已有结果仍可查看，请恢复网络后重试。', allSourcesFailed: '所有已选社区均搜索失败。请检查网络、令牌或稍后重试。', searchFailed: '搜索失败，请稍后重试。', cannotReadSources: '无法读取索引源。', skipToMain: '跳到主要内容', copyFailed: '复制失败，请手动复制。', pageDescription: 'OpenRank Radar：跨开源社区搜索、排序并导出开源线索研究清单。', redditOAuthStatus: 'Reddit OAuth：{status}', redditAuthToken: '已配置访问令牌', redditAuthCredentials: '已配置客户端凭据', redditAuthunconfigured: '未配置',
  },
  'zh-TW': {
    localeName: '繁體中文', changeLanguage: '切換語言', brandHome: 'OpenRank Radar 首頁', tagline: '跨社群開源線索索引',
    sourceSelection: '索引來源選擇', targetIndex: '目標索引', selectedCount: '已選擇 {selected}/{total}', sourceFilter: '篩選來源', sourceFilterAria: '篩選搜尋來源', selectAll: '全選', selectVisible: '全選可見', clear: '清除', sourceSelectionStatus: '已選擇 {selected} 個，共 {total} 個搜尋來源', loadingSources: '正在讀取社群…', noMatchingSources: '沒有相符的搜尋來源', sourceSearch: '{name} 作為搜尋來源',
    searchHeading: '找到值得關注的開源線索', searchDescription: '一次檢索程式碼託管、AI 開源與開發者社群。Stars、Likes、Upvotes、Points、Votes 均為各站原生熱度指標，並按數值統一排序。', offline: '瀏覽器目前離線。既有結果仍可檢視，恢復網路後可重試。', searchKeyword: '搜尋關鍵字', searchPlaceholder: '例如：vector database、agent、OCR', minimumQuery: '至少輸入 2 個字元', advanced: '進階設定', stop: '停止', search: '搜尋', resultLimit: '每個社群傳回數量', resultCount: '{count} 筆結果', optionalMemoryToken: '選填，僅儲存在目前頁面記憶體中',
    searchIncomplete: '本次搜尋未完成', retry: '重試', results: '搜尋結果', noResults: '本次沒有找到相符結果', noResultsForQuery: '關鍵字「{query}」在所選社群暫無結果。請更換關鍵字或索引來源。', initialTitle: '已索引多類開源社群', initialDescription: '涵蓋主流程式碼託管平台、重要 AI 模型社群與開發者社群。結果保留各站原生熱度指標並統一降冪排列，便於快速建立研究清單。', copyMarkdown: '複製 Markdown', copied: '已複製', exportMarkdown: '匯出 .md', exportCsv: '匯出 CSV', exportJson: '匯出 JSON', copiedAnnouncement: 'Markdown 已複製',
    searchStatus: '社群搜尋狀態', waiting: '{name} 等待中', searching: '{name} 搜尋中', completed: '{name} 完成，傳回 {count} 筆結果', failed: '{name} 失敗{detail}', errorDetail: '：{error}', sourceInfo: '{name}：{description}', listSeparator: '；', rateLimitReset: '限額重設：{date}。可新增權杖後重試。', failedCommunities: '{count} 個社群搜尋失敗', loadingSearch: '正在搜尋', sourceAccessDenied: '請求被拒絕，請檢查權杖或稍後重試', sourceRateLimited: '已達到請求限額', sourceRequestFailed: '請求失敗', sourceTimedOut: '回應逾時', sourceStopped: '搜尋已停止', sourceUnavailable: '暫時無法存取', customSourceFailed: '自訂來源請求失敗',
    filters: '結果篩選', visibleSummary: '顯示 {visible} / 本次傳回 {total}{active}', activeFilters: ' · {count} 個篩選', sort: '排序：{value}', popularityDescending: '熱度由高至低', recentlyUpdated: '最近更新', ranking: '排名：{value}', rawPopularity: '原始熱度', sourceRelative: '各來源內排名', source: '索引來源：{value}', language: '語言：{value}', all: '全部', minimumPopularity: '最低熱度', includeArchived: '包含封存', clearFilters: '清除篩選',
    rank: '第 {rank} 名，熱度 {score} {metric}', archived: '已封存', copyResultLink: '複製結果連結', copyResultLinkAria: '複製 {name} 的連結', noDescription: '暫無內容概述', popularity: '熱度 {score} {metric}', updatedAt: '更新於 {date}', topics: '主題',
    historySaved: '歷史與儲存', recentSearches: '最近搜尋', savedSearches: '已儲存', sourcesCount: '{count} 個來源', recentSearchEmpty: '成功搜尋後會出現在這裡', saveCurrentSearch: '儲存目前搜尋', saveSearchPrompt: '為目前搜尋命名',
    addSource: '新增搜尋來源', editSource: '編輯 {name}', deleteSource: '刪除 {name}', deleteSourceConfirm: '刪除搜尋來源「{name}」？', editSearchSource: '編輯搜尋來源', addSearchSource: '新增搜尋來源', customSourceSubtitle: '連接公開 HTTPS JSON API；設定僅儲存在本機。', basicInformation: '基本資訊', displayName: '顯示名稱', tier: '分類', popularityMetric: '熱度指標', requestUrlTemplate: '請求 URL 範本', resultMapping: '結果定位', itemsPath: '結果陣列路徑', itemNamePath: '項目名稱路徑', itemUrlPath: '項目連結路徑', scorePath: '熱度數值路徑', optionalMapping: '選填對應', descriptionPath: '概述路徑', languagePath: '語言路徑', updatedAtPath: '更新時間路徑', topicsPath: '主題陣列路徑', connectionSuccess: '連接成功，對應到 {count} 筆範例結果', connectionFailed: '連線測試失敗', testing: '正在測試…', testConnection: '測試連線', saveSource: '儲存來源',
    sourceWebsite: '{name}，在新分頁開啟官方網站', opensNewTab: '（在新分頁開啟）', queryTooShort: '請輸入至少 2 個字元。', sourceRequired: '請至少選擇一個索引來源。', browserOffline: '瀏覽器目前離線。既有結果仍可檢視，請恢復網路後重試。', allSourcesFailed: '所有已選社群均搜尋失敗。請檢查網路、權杖或稍後重試。', searchFailed: '搜尋失敗，請稍後重試。', cannotReadSources: '無法讀取索引來源。', skipToMain: '跳至主要內容', copyFailed: '複製失敗，請手動複製。', pageDescription: 'OpenRank Radar：跨開源社群搜尋、排序並匯出開源線索研究清單。', redditOAuthStatus: 'Reddit OAuth：{status}', redditAuthToken: '已設定存取權杖', redditAuthCredentials: '已設定用戶端憑證', redditAuthunconfigured: '未設定',
  },
  en: {
    localeName: 'English', changeLanguage: 'Change language', brandHome: 'OpenRank Radar home', tagline: 'Cross-community open-source discovery',
    sourceSelection: 'Search source selection', targetIndex: 'Target index', selectedCount: '{selected}/{total} selected', sourceFilter: 'Filter sources', sourceFilterAria: 'Filter search sources', selectAll: 'Select all', selectVisible: 'Select visible', clear: 'Clear', sourceSelectionStatus: '{selected} of {total} search sources selected', loadingSources: 'Loading communities…', noMatchingSources: 'No matching search sources', sourceSearch: 'Use {name} as a search source',
    searchHeading: 'Find open-source work worth tracking', searchDescription: 'Search code hosts, AI open source, and developer communities together. Stars, Likes, Upvotes, Points, and Votes remain native popularity metrics and are ranked by value.', offline: 'The browser is offline. Existing results remain available; retry after reconnecting.', searchKeyword: 'Search keywords', searchPlaceholder: 'For example: vector database, agent, OCR', minimumQuery: 'Enter at least 2 characters', advanced: 'Advanced settings', stop: 'Stop', search: 'Search', resultLimit: 'Results per community', resultCount: '{count} results', optionalMemoryToken: 'Optional; stored only in this page session',
    searchIncomplete: 'This search was not completed', retry: 'Retry', results: 'Search results', noResults: 'No matching results returned this search', noResultsForQuery: 'No results for “{query}” in the selected communities. Try another keyword or source.', initialTitle: 'Multiple open-source communities indexed', initialDescription: 'Covers leading code hosts, key AI model communities, and developer communities. Results keep each source’s native popularity metric and are ranked in descending order for quick research lists.', copyMarkdown: 'Copy Markdown', copied: 'Copied', exportMarkdown: 'Export .md', exportCsv: 'Export CSV', exportJson: 'Export JSON', copiedAnnouncement: 'Markdown copied',
    searchStatus: 'Community search status', waiting: '{name} is waiting', searching: 'Searching {name}', completed: '{name} completed with {count} results', failed: '{name} failed{detail}', errorDetail: ': {error}', sourceInfo: '{name}: {description}', listSeparator: '; ', rateLimitReset: 'Rate limit resets: {date}. Add a token and retry.', failedCommunities: '{count} community searches failed', loadingSearch: 'Searching', sourceAccessDenied: 'Request denied. Check the token or retry later', sourceRateLimited: 'Rate limit reached', sourceRequestFailed: 'Request failed', sourceTimedOut: 'Response timed out', sourceStopped: 'Search stopped', sourceUnavailable: 'Temporarily unavailable', customSourceFailed: 'Custom source request failed',
    filters: 'Result filters', visibleSummary: 'Showing {visible} / {total} returned this search{active}', activeFilters: ' · {count} filters', sort: 'Sort: {value}', popularityDescending: 'Popularity: high to low', recentlyUpdated: 'Recently updated', ranking: 'Ranking: {value}', rawPopularity: 'Raw popularity', sourceRelative: 'Within-source rank', source: 'Source: {value}', language: 'Language: {value}', all: 'All', minimumPopularity: 'Minimum popularity', includeArchived: 'Include archived', clearFilters: 'Clear filters',
    rank: 'Rank {rank}, popularity {score} {metric}', archived: 'Archived', copyResultLink: 'Copy result link', copyResultLinkAria: 'Copy link for {name}', noDescription: 'No description available', popularity: 'Popularity {score} {metric}', updatedAt: 'Updated {date}', topics: 'Topics',
    historySaved: 'History & saved', recentSearches: 'Recent searches', savedSearches: 'Saved searches', sourcesCount: '{count} sources', recentSearchEmpty: 'Successful searches appear here', saveCurrentSearch: 'Save current search', saveSearchPrompt: 'Name this search',
    addSource: 'Add search source', editSource: 'Edit {name}', deleteSource: 'Delete {name}', deleteSourceConfirm: 'Delete search source “{name}”?', editSearchSource: 'Edit search source', addSearchSource: 'Add search source', customSourceSubtitle: 'Connect a public HTTPS JSON API; configuration stays on this device.', basicInformation: 'Basic information', displayName: 'Display name', tier: 'Category', popularityMetric: 'Popularity metric', requestUrlTemplate: 'Request URL template', resultMapping: 'Result mapping', itemsPath: 'Results array path', itemNamePath: 'Item name path', itemUrlPath: 'Item URL path', scorePath: 'Popularity value path', optionalMapping: 'Optional mapping', descriptionPath: 'Description path', languagePath: 'Language path', updatedAtPath: 'Updated-at path', topicsPath: 'Topics array path', connectionSuccess: 'Connection succeeded; mapped {count} example results', connectionFailed: 'Connection test failed', testing: 'Testing…', testConnection: 'Test connection', saveSource: 'Save source',
    sourceWebsite: 'Open {name} official website in a new tab', opensNewTab: '(opens in a new tab)', queryTooShort: 'Enter at least 2 characters.', sourceRequired: 'Select at least one search source.', browserOffline: 'The browser is offline. Existing results remain available; retry after reconnecting.', allSourcesFailed: 'Every selected community search failed. Check the network, token, or retry later.', searchFailed: 'Search failed. Please try again later.', cannotReadSources: 'Unable to read search sources.', skipToMain: 'Skip to main content', copyFailed: 'Could not copy. Please copy it manually.', pageDescription: 'OpenRank Radar searches, ranks, and exports open-source leads across communities.', redditOAuthStatus: 'Reddit OAuth: {status}', redditAuthToken: 'access token configured', redditAuthCredentials: 'client credentials configured', redditAuthunconfigured: 'not configured',
  },
} as const

export type MessageKey = keyof typeof dictionaries['zh-CN']

export const credentialCopy: Record<Locale, {remember: string; warning: string; storageUnavailable: string}> = {
  'zh-CN': {
    remember: '在此设备上记住凭证',
    warning: '凭证会使用 Web Crypto 加密后保存在此浏览器；共享设备请保持关闭。',
    storageUnavailable: '无法启用本机凭证存储，当前仍可正常搜索。',
  },
  'zh-TW': {
    remember: '在此裝置上記住憑證',
    warning: '憑證會使用 Web Crypto 加密後儲存在此瀏覽器；共用裝置請保持關閉。',
    storageUnavailable: '無法啟用本機憑證儲存，目前仍可正常搜尋。',
  },
  en: {
    remember: 'Remember credentials on this device',
    warning: 'Credentials are encrypted with Web Crypto in this browser; keep this off on shared devices.',
    storageUnavailable: 'Local credential storage is unavailable; search still works for this session.',
  },
}

export const historyCopy: Record<Locale, {
  history: string
  browsingHistory: string
  browsingEmpty: string
}> = {
  'zh-CN': {
    history: '搜索与浏览记录',
    browsingHistory: '最近浏览',
    browsingEmpty: '打开搜索结果后会出现在这里',
  },
  'zh-TW': {
    history: '搜尋與瀏覽記錄',
    browsingHistory: '最近瀏覽',
    browsingEmpty: '開啟搜尋結果後會顯示在這裡',
  },
  en: {
    history: 'Search & browsing history',
    browsingHistory: 'Recently viewed',
    browsingEmpty: 'Opened search results appear here',
  },
}

export const agentReachCopy: Record<Locale, {
  title: string
  description: string
  installed: string
  notInstalled: string
  check: string
  checking: string
  available: (active: number, total: number) => string
  activeBackend: string
  details: string
  installGuide: string
  unavailable: string
  checkedAt: string
  channelStatus: Record<'ok' | 'warn' | 'off' | 'error', string>
}> = {
  'zh-CN': {
    title: 'Agent Reach 渠道体检',
    description: '检测本机 Agent Reach 及其上游渠道；不会自动安装工具或读取浏览器 Cookie。',
    installed: '已安装',
    notInstalled: '服务端尚未安装 Agent Reach',
    check: '检测渠道',
    checking: '正在检测…',
    available: (active, total) => `${active}/${total} 个渠道可用`,
    activeBackend: '当前后端',
    details: '查看渠道详情',
    installGuide: '查看官方安装指南',
    unavailable: '暂时无法读取 Agent Reach 状态',
    checkedAt: '检查时间',
    channelStatus: {ok: '可用', warn: '需配置或验证', off: '未就绪', error: '检测失败'},
  },
  'zh-TW': {
    title: 'Agent Reach 渠道體檢',
    description: '檢測本機 Agent Reach 及其上游渠道；不會自動安裝工具或讀取瀏覽器 Cookie。',
    installed: '已安裝',
    notInstalled: '伺服器尚未安裝 Agent Reach',
    check: '檢測渠道',
    checking: '正在檢測…',
    available: (active, total) => `${active}/${total} 個渠道可用`,
    activeBackend: '目前後端',
    details: '查看渠道詳情',
    installGuide: '查看官方安裝指南',
    unavailable: '暫時無法讀取 Agent Reach 狀態',
    checkedAt: '檢查時間',
    channelStatus: {ok: '可用', warn: '需設定或驗證', off: '未就緒', error: '檢測失敗'},
  },
  en: {
    title: 'Agent Reach channel health',
    description: 'Check the local Agent Reach installation and upstream channels. This never installs tools or reads browser cookies.',
    installed: 'Installed',
    notInstalled: 'Agent Reach is not installed on the server',
    check: 'Check channels',
    checking: 'Checking…',
    available: (active, total) => `${active}/${total} channels available`,
    activeBackend: 'Active backend',
    details: 'View channel details',
    installGuide: 'Open the official install guide',
    unavailable: 'Agent Reach status is temporarily unavailable',
    checkedAt: 'Last checked',
    channelStatus: {ok: 'Available', warn: 'Setup or verification needed', off: 'Not ready', error: 'Check failed'},
  },
}

export const resultFilterCopy: Record<Locale, {
  sortBy: string
  bestMatch: string
  mostPopular: string
  leastPopular: string
  recentlyUpdated: string
  leastRecentlyUpdated: string
  languagesSelected: (count: number) => string
}> = {
  'zh-CN': {
    sortBy: '排序：',
    bestMatch: '最佳匹配（跨源均衡）',
    mostPopular: '热度最高',
    leastPopular: '热度最低',
    recentlyUpdated: '最近更新',
    leastRecentlyUpdated: '最早更新',
    languagesSelected: (count) => `已选 ${count} 种语言`,
  },
  'zh-TW': {
    sortBy: '排序：',
    bestMatch: '最佳符合（跨來源均衡）',
    mostPopular: '熱度最高',
    leastPopular: '熱度最低',
    recentlyUpdated: '最近更新',
    leastRecentlyUpdated: '最早更新',
    languagesSelected: (count) => `已選 ${count} 種語言`,
  },
  en: {
    sortBy: 'Sort by:',
    bestMatch: 'Best match (source-balanced)',
    mostPopular: 'Most popular',
    leastPopular: 'Least popular',
    recentlyUpdated: 'Recently updated',
    leastRecentlyUpdated: 'Least recently updated',
    languagesSelected: (count) => `${count} languages selected`,
  },
}

const sourceMetadata: Record<string, Record<Locale, {tier: string; description: string}>> = {
  github: { 'zh-CN': {tier: '代码托管', description: '全球最大的公共代码托管社区，支持按仓库 Star 排序。'}, 'zh-TW': {tier: '程式碼託管', description: '全球最大的公開程式碼託管社群，支援依儲存庫 Star 排序。'}, en: {tier: 'Code hosting', description: 'The largest public code-hosting community, ranked by repository stars.'} },
  gitlab: { 'zh-CN': {tier: '代码托管', description: 'GitLab.com 的公开项目索引，覆盖大量独立团队与自托管生态上游。'}, 'zh-TW': {tier: '程式碼託管', description: 'GitLab.com 的公開專案索引，涵蓋許多獨立團隊與自託管生態上游。'}, en: {tier: 'Code hosting', description: 'Public GitLab.com projects, including independent teams and self-hosted ecosystem upstreams.'} },
  codeberg: { 'zh-CN': {tier: '代码托管', description: '由非营利组织运营、基于 Forgejo 的重要独立开源社区。'}, 'zh-TW': {tier: '程式碼託管', description: '由非營利組織營運、基於 Forgejo 的重要獨立開源社群。'}, en: {tier: 'Code hosting', description: 'An important independent open-source community run by a nonprofit and built on Forgejo.'} },
  gitee: { 'zh-CN': {tier: '代码托管', description: '国内主要代码托管与开源协作社区，补充中文项目与本地生态。'}, 'zh-TW': {tier: '程式碼託管', description: '中國主要的程式碼託管與開源協作社群，補足中文專案與在地生態。'}, en: {tier: 'Code hosting', description: 'A major China-based code-hosting and open-source collaboration community.'} },
  huggingface: { 'zh-CN': {tier: 'AI 开源', description: '模型、数据集与 Spaces 的头部 AI 开源社区，以 Likes 作为热度指标。'}, 'zh-TW': {tier: 'AI 開源', description: '模型、資料集與 Spaces 的領先 AI 開源社群，以 Likes 作為熱度指標。'}, en: {tier: 'AI open source', description: 'A leading AI open-source community for models, datasets, and Spaces, ranked by Likes.'} },
  reddit: { 'zh-CN': {tier: '开发者社区', description: '跨 Subreddit 搜索高赞讨论与项目分享，链接回原始讨论串。'}, 'zh-TW': {tier: '開發者社群', description: '跨 Subreddit 搜尋高讚討論與專案分享，連回原始討論串。'}, en: {tier: 'Developer community', description: 'Search highly upvoted discussions and project shares across subreddits, linking back to the original thread.'} },
  hackernews: { 'zh-CN': {tier: '开发者社区', description: '技术创业与开源项目的重要讨论社区，包含 Show HN 与项目发布。'}, 'zh-TW': {tier: '開發者社群', description: '技術創業與開源專案的重要討論社群，包含 Show HN 與專案發布。'}, en: {tier: 'Developer community', description: 'A key community for technology startups and open-source projects, including Show HN launches.'} },
  stackoverflow: { 'zh-CN': {tier: '开发者社区', description: '按投票数检索高质量开发问答，补充项目使用经验与常见问题。'}, 'zh-TW': {tier: '開發者社群', description: '依投票數檢索高品質開發問答，補足專案使用經驗與常見問題。'}, en: {tier: 'Developer community', description: 'High-quality developer questions and answers ranked by votes, with practical project insight.'} },
  devto: { 'zh-CN': {tier: '开发者社区', description: '按关键词标签检索热门开发文章、讨论和教程。'}, 'zh-TW': {tier: '開發者社群', description: '依關鍵字標籤檢索熱門開發文章、討論與教學。'}, en: {tier: 'Developer community', description: 'Popular development articles, discussions, and tutorials found by keyword and tag.'} },
}

function interpolate(template: string, values: Values) {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? `{${key}}`))
}

export function resolveLocale(saved: string | null | undefined, browserLocale?: string): Locale {
  if (saved === 'zh-CN' || saved === 'zh-TW' || saved === 'en') return saved
  const normalized = browserLocale?.toLowerCase() ?? ''
  if (normalized.startsWith('zh-tw') || normalized.startsWith('zh-hk')) return 'zh-TW'
  if (normalized.startsWith('en')) return 'en'
  return 'zh-CN'
}

function preferredBrowserLocale(): string | undefined {
  if (typeof navigator === 'undefined') return undefined
  return navigator.languages?.[0] ?? navigator.language
}

export function getInitialLocale(): Locale {
  if (typeof window === 'undefined') return 'zh-CN'
  try { return resolveLocale(window.localStorage.getItem(LOCALE_STORAGE_KEY), preferredBrowserLocale()) }
  catch { return resolveLocale(null, preferredBrowserLocale()) }
}

type I18nValue = { locale: Locale; setLocale: (locale: Locale) => void; t: (key: MessageKey, values?: Values) => string }
const defaultLocale = resolveLocale(undefined, preferredBrowserLocale())
const I18nContext = createContext<I18nValue>({
  locale: defaultLocale,
  setLocale: () => undefined,
  t: (key, values = {}) => interpolate(dictionaries[defaultLocale][key], values),
})

export function I18nProvider({children}: {children: ReactNode}) {
  const [locale, setLocale] = useState<Locale>(getInitialLocale)
  useEffect(() => {
    document.documentElement.lang = locale
    const description = document.querySelector('meta[name="description"]')
    description?.setAttribute('content', dictionaries[locale].pageDescription)
    try { window.localStorage.setItem(LOCALE_STORAGE_KEY, locale) } catch { /* storage is optional */ }
  }, [locale])
  const value = useMemo<I18nValue>(() => ({
    locale,
    setLocale,
    t: (key, values = {}) => interpolate(dictionaries[locale][key], values),
  }), [locale])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n() {
  return useContext(I18nContext)
}

export function localizeBuiltInSource(source: Source, locale: Locale): Source {
  const translation = sourceMetadata[source.id]?.[locale]
  return translation ? {...source, ...translation} : source
}

export function localizeKnownError(error: string, t: I18nValue['t']) {
  const known: Record<string, MessageKey> = {
    '请输入至少 2 个字符。': 'queryTooShort',
    '请至少选择一个索引源。': 'sourceRequired',
    '浏览器当前离线。已有结果仍可查看，请恢复网络后重试。': 'browserOffline',
    '所有已选社区均搜索失败。请检查网络、令牌或稍后重试。': 'allSourcesFailed',
    '搜索失败，请稍后重试。': 'searchFailed',
    '无法读取索引源。': 'cannotReadSources',
  }
  return known[error] ? t(known[error]) : error
}

const validationMessages: Record<Locale, Record<string, string>> = {
  'zh-CN': {},
  'zh-TW': {
    '来源 ID 无效': '來源 ID 無效', '请输入显示名称': '請輸入顯示名稱', '请输入热度指标': '請輸入熱度指標', 'URL 模板必须包含 {query}': 'URL 範本必須包含 {query}', '仅允许 HTTPS API': '僅允許 HTTPS API', 'URL 不得包含用户名或密码': 'URL 不得包含使用者名稱或密碼', 'URL 模板格式无效': 'URL 範本格式無效', '来源字段长度超过限制': '來源欄位長度超過限制', '字段路径过长': '欄位路徑過長', '字段路径只支持点号和数组索引': '欄位路徑僅支援點號與陣列索引', '字段路径包含不安全键': '欄位路徑包含不安全鍵',
  },
  en: {
    '来源 ID 无效': 'Source ID is invalid', '请输入显示名称': 'Enter a display name', '请输入热度指标': 'Enter a popularity metric', 'URL 模板必须包含 {query}': 'The URL template must include {query}', '仅允许 HTTPS API': 'Only HTTPS APIs are allowed', 'URL 不得包含用户名或密码': 'The URL must not include a username or password', 'URL 模板格式无效': 'The URL template is invalid', '来源字段长度超过限制': 'A source field exceeds its length limit', '字段路径过长': 'A field path is too long', '字段路径只支持点号和数组索引': 'Field paths support dots and array indexes only', '字段路径包含不安全键': 'The field path contains an unsafe key',
  },
}

export function localizeValidationError(error: string, locale: Locale) {
  return validationMessages[locale][error] ?? error
}
