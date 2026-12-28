const { Segment, useDefault } = require('segmentit')
const segmentit = useDefault(new Segment())

const dataKeys = ['rows', 'data', 'list', 'items', 'datas', 'result', 'payload', 'results', 'dataList']
const actionWords = ['删除', '作废', '审核', '审批', '导出', '编辑', '修改', '新增', '创建', '查看', '详情', '启用', '禁用', '下载', '驳回']

const unwrapSignal = json => {
    if (!json || typeof json !== 'object') return null
    if (Array.isArray(json)) return json
    for (const key of dataKeys) {
        if (json[key] && Array.isArray(json[key])) return json[key]
    }
    for (const key in json) {
        if (json[key] && typeof json[key] === 'object') {
            const nested = unwrapSignal(json[key])
            if (Array.isArray(nested)) return nested
        }
    }
    return null
}

const getSemanticKeywords = text => {
    const content = Array.isArray(text) ? text.join(' ') : (text || '')
    const result = segmentit.doSegment(content, { simple: true, stripPunctuation: true })
    return Array.from(new Set(result.filter(word => word.length >= 2 && !/^[0-9]+$/.test(word))))
}

const unwrapSchemaRef = schemaObj => {
    if (!schemaObj) return null
    if (schemaObj.type === 'array') {
        return schemaObj.items?.$ref || schemaObj.items
    }
    const props = schemaObj.properties || schemaObj
    for (const key of dataKeys) {
        const target = props[key]
        if (target && (target.type === 'array' || target.items?.$ref)) {
            return target.items?.$ref || null
        }
    }
    return null
}

const hasDeepKey = (obj, depth = 0) => {
    if (!obj || typeof obj !== 'object' || depth > 3) return false
    const targetKeys = ['total', 'records', 'page', 'size', 'count', 'current']
    const currentKeys = Object.keys(obj)
    if (currentKeys.some(rawKey => targetKeys.some(k => rawKey.toLowerCase().includes(k)))) {
        return true
    }
    return currentKeys.some(key => typeof obj[key] === 'object' && !Array.isArray(obj[key]) && hasDeepKey(obj[key], depth + 1))
}

const isQuerySignal = (req, json, coreData) => {
    const pathname = req.url.split('?')[0].toLowerCase()
    const actionKeywords = ['oss', 'add', 'save', 'edit', 'info', 'dict', 'menu', 'auth', 'menus', 'login', 'token', 'delete', 'update', 'remove', 'insert', 'create', 'export', 'upload', 'detail', 'logout', 'options', 'permissions']
    if (actionKeywords.some(key => pathname.split(/[/\-_]/).includes(key))) {
        return false
    }
    const hasListData = Array.isArray(coreData) && coreData.length > 0
    const hasPaginationFingerprint = hasDeepKey(json)
    return hasListData || hasPaginationFingerprint
}

const normalize = str => str.toLowerCase().replace(/[-_]/g, '')

const getLocalScore = (api, pageKeywords, moduleName) => {
    let score = 0
    const path = api.path.toLowerCase()
    const desc = api.desc.toLowerCase()
    const tags = (api.tags || []).join(' ').toLowerCase()
    const mod = normalize(moduleName)

    if (mod && normalize(path).includes(mod)) score += 50
    if (mod && normalize(tags).includes(mod)) score += 50

    pageKeywords.forEach(word => {
        const w = word.toLowerCase()
        const isAction = actionWords.includes(w)
        if (tags.includes(w)) {
            score += 30
        }
        if (desc.includes(w)) {
            score += isAction ? 35 : 10
        }
        if (path.includes(w)) {
            score += 5
        }
    })
    return score
}

module.exports = {
    unwrapSignal,
    isQuerySignal,
    getLocalScore,
    unwrapSchemaRef,
    getSemanticKeywords,
}
