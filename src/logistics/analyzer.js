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

const findMatchedPath = (paths = {}, apiUrl = '') => {
    const cleanUrl = apiUrl.split('?')[0]
    const noApiPrefix = cleanUrl.replace(/^\/api(?=\/)/, '')
    return Object.keys(paths).find(p => (
        p === cleanUrl || p === noApiPrefix || cleanUrl.endsWith(p) || p.endsWith(noApiPrefix)
    ))
}

const parseApiDoc = async ({ apiDoc, dialog, pod153 }) => {
    let apiData = {}
    try {
        const JSON5 = require('json5')
        const apiResponse = await fetch(apiDoc, { signal: AbortSignal.timeout(8000) })
        if (!apiResponse.ok) throw new Error(`HTTP ${apiResponse.status}`)
        apiData = JSON5.parse(await apiResponse.text())
    } catch (err) {
        pod153.report(dialog.pod153.signalLinkFault(err.message), 'red')
        return null
    }

    const definitions = getDefinitions(apiData)
    const validMethods = ['get', 'post', 'put', 'delete', 'patch']
    const refinedApis = Object.entries(apiData.paths || {}).flatMap(([apiUrl, methods]) => (
        Object.entries(methods)
            .filter(([method]) => validMethods.includes(method.toLowerCase()))
            .map(([method, info]) => ({
                path: apiUrl,
                tags: info.tags,
                method: method?.toUpperCase() || '',
                desc: info.summary || info.description || 'N/A',
            }))
    ))
    return { apiData, definitions, refinedApis }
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

const resolveSchema = (schema, definitions = {}, visited = new Set()) => {
    if (!schema) return null
    let cur = schema
    let nextVisited = visited

    if (cur.$ref) {
        const refName = cur.$ref.split('/').at(-1)
        if (visited.has(refName)) return null
        nextVisited = new Set(visited)
        nextVisited.add(refName)
        cur = definitions[refName]
        if (!cur) return null
        if (cur.$ref) return resolveSchema(cur, definitions, nextVisited)
    }

    if (Array.isArray(cur.allOf)) {
        const mergedProps = {}
        let mergedDesc = cur.description || cur.title
        for (const sub of cur.allOf) {
            const { schema: resolved } = resolveSchema(sub, definitions, nextVisited) || {}
            if (resolved?.properties) Object.assign(mergedProps, resolved.properties)
            if (!mergedDesc && (resolved?.description || resolved?.title)) {
                mergedDesc = resolved.description || resolved.title
            }
        }
        return { schema: { ...cur, type: 'object', properties: mergedProps, description: mergedDesc }, visited: nextVisited }
    }

    const variant = cur.oneOf || cur.anyOf
    if (Array.isArray(variant) && variant.length > 0) {
        const picked = variant.find(v => v.type !== 'null') || variant[0]
        return resolveSchema(picked, definitions, nextVisited)
    }

    return { schema: cur, visited: nextVisited }
}

const unwrapWrapper = (schema, definitions = {}, visited = new Set()) => {
    const res = resolveSchema(schema, definitions, visited)
    if (!res?.schema?.properties) return res
    const props = res.schema.properties
    const keys = Object.keys(props)
    const payloadKey = ['data', 'result', 'payload', 'body'].find(k => k in props)
    const wrapperSet = new Set(['code', 'msg', 'message', 'success', 'status', 'timestamp', 'traceId', 'data', 'result', 'payload', 'body'])
    if (payloadKey && keys.length <= 6 && keys.every(k => wrapperSet.has(k) || k.toLowerCase().includes('err'))) {
        return resolveSchema(props[payloadKey], definitions, res.visited)
    }
    return res
}

const getDefinitions = apiData => apiData?.definitions || apiData?.components?.schemas || {}

const flattenSchema = (schema, definitions = {}, flat = {}, visited = new Set(), depth = 0) => {
    if (!schema || depth > 5) return flat
    const resolved = resolveSchema(schema, definitions, visited)
    if (!resolved?.schema) return flat

    const { schema: cur, visited: nextVisited } = resolved
    if (cur.type === 'array' || cur.items) {
        return flattenSchema(cur.items, definitions, flat, nextVisited, depth + 1)
    }

    if (cur.properties) {
        for (const [propKey, propSchema] of Object.entries(cur.properties)) {
            const subResolved = resolveSchema(propSchema, definitions, nextVisited)
            const sub = subResolved?.schema
            const desc = propSchema.description || propSchema.title || sub?.description || sub?.title || propKey

            const isObj = Boolean(sub?.properties || sub?.allOf)
            const isArr = Boolean(sub?.type === 'array' || sub?.items)

            if (isObj) {
                flattenSchema(propSchema, definitions, flat, nextVisited, depth + 1)
            } else if (isArr) {
                if (!(propKey in flat)) flat[propKey] = desc
                flattenSchema(sub.items, definitions, flat, subResolved.visited, depth + 1)
            } else {
                if (!(propKey in flat)) flat[propKey] = desc
            }
        }
    }
    return flat
}

module.exports = {
    parseApiDoc,
    unwrapSignal,
    unwrapWrapper,
    isQuerySignal,
    getLocalScore,
    resolveSchema,
    flattenSchema,
    getDefinitions,
    findMatchedPath,
    unwrapSchemaRef,
    getSemanticKeywords,
}
