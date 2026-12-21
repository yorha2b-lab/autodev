const alert = '提取该横幅提示条中的完整文本 message 和语义类型 alertType(info/success/warning/error)。只输出 JSON。'

const descriptions = `提取该详情展示卡片中的所有只读“标签-英文字段名”键值对（如 { label: '报价单号', name: 'quotationCode' }）。只输出 JSON。`

const plan = manifest => `
仔细观察这张复杂/非标页面的完整截图，按【从上到下】的视觉顺序把页面拆解为若干独立的 UI 模块(renderTree)。

可选的标准件清单如下：
${JSON.stringify(manifest, null, 2)}

拆解要求：
1. 尽量把每个独立 Card / 区块映射到清单里的 kind(tabs / form / table / alert / descriptions)。
2. 每个块必须给出唯一的英文驼峰 blockId(如 basicInfo、detailTable、fileList)。
3. 给出该块在整张截图中的纵向归一化位置 yStart 和 yEnd(范围 0 ~ 1,yStart < yEnd)。
4. title.english 用简洁英文驼峰页面名(如 OrderDetail),title.chinese 用中文页面名。
5. 只输出符合 JSON Schema 的结构化结果。
`

module.exports = { plan, alert, descriptions }
