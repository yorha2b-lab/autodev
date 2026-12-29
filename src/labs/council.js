module.exports = async ({ llm, yorha, dialog, logistics }) => {

    const fs = require('fs')
    const path = require('path')

    const { council } = llm
    const { pod153, commander } = yorha
    const { contextStringify } = logistics.formatter
    const { apiDoc, pagesDir } = logistics.supporter.getConfig()
    const { parseApiDoc, getLocalScore, resolveSchema, unwrapWrapper, flattenSchema, unwrapSchemaRef, findMatchedPath, getSemanticKeywords } = logistics.analyzer

    if (!apiDoc) return

    pod153.report(dialog.pod153.autonomousAddressing, 'magenta')

    const enumParamsMap = {}
    const doc = await parseApiDoc({ apiDoc, dialog, pod153 })
    if (!doc) return null
    const { apiData, definitions, refinedApis } = doc

    const soulBox = (apiUrl, method = 'post') => {
        const matchedPath = findMatchedPath(apiData.paths, apiUrl)
        if (!matchedPath) return {}

        const pathObj = apiData.paths?.[matchedPath] || {}
        const methodObj = pathObj[method.toLowerCase()] || pathObj.post || pathObj.put || pathObj.get
        if (!methodObj) return {}

        const reqSchema = methodObj?.requestBody?.content?.['application/json']?.schema || Object.values(methodObj?.requestBody?.content || {})[0]?.schema || methodObj?.parameters?.find(p => p.in === 'body')?.schema

        const reqFlat = {}
        if (reqSchema) {
            flattenSchema(reqSchema, definitions, reqFlat)
        }
        (methodObj?.parameters || []).forEach(p => {
            if (['query', 'formData'].includes(p.in) && p.name && !(p.name in reqFlat)) {
                reqFlat[p.name] = p.description || p.title || p.name
            }
        })

        const resSchema = methodObj?.responses?.['200']?.schema || methodObj?.responses?.['200']?.content?.['application/json']?.schema

        const resFlat = {}
        if (resSchema) {
            const unwrapped = unwrapWrapper(resSchema, definitions)
            if (unwrapped?.schema) {
                flattenSchema(unwrapped.schema, definitions, resFlat, unwrapped.visited, 0)
            }
        }

        const isDetailApi = /detail|info|view|get/i.test(matchedPath) || method.toLowerCase() === 'get'
        return isDetailApi ? { ...reqFlat, ...resFlat } : { ...resFlat, ...reqFlat }
    }

    const falseTruth = (apiUrl, method = 'post') => {
        const matchedPath = findMatchedPath(apiData.paths, apiUrl)
        if (!matchedPath) return null
        const methodObj = apiData.paths?.[matchedPath]?.[method.toLowerCase()]
        const rootSchema = methodObj?.responses?.['200']?.schema || methodObj?.responses?.['200']?.content?.['application/json']?.schema
        if (!rootSchema) return null

        const wrapperDef = resolveSchema(rootSchema, definitions)?.schema
        const rowRef = unwrapSchemaRef(wrapperDef)
        const rowDef = typeof rowRef === 'string' ? definitions[rowRef.split('/').at(-1)] : rowRef
        if (!rowDef?.properties) return null

        return Object.fromEntries(
            Object.entries(rowDef.properties).map(([fieldName, propMeta]) => [
                fieldName,
                propMeta.description || propMeta.title || fieldName
            ])
        )
    }

    const resurrection = async moduleName => {
        try {
            if (!moduleName) return null
            const modulePath = path.join(process.cwd(), pagesDir, moduleName)
            if (!fs.existsSync(modulePath) || !fs.statSync(modulePath).isDirectory()) return null

            const subFiles = fs.readdirSync(modulePath).filter(f => f.endsWith('.js') || f.endsWith('.jsx'))
            if (subFiles.length === 0) return null

            const fileContents = {}
            const allSemantics = []
            const allAnchors = new Set()

            for (const file of subFiles) {
                const filePath = path.join(modulePath, file)
                const code = fs.readFileSync(filePath, 'utf-8')
                fileContents[filePath] = code

                const anchors = code.match(/BUNKER_API_ANCHOR_\w+/g) || []
                anchors.forEach(a => allAnchors.add(a))

                const textMatches = code.match(/(?:['"`]([^'"`\n]{2,})['"`]|>([^<>{}\n]{2,})<)/g) || []
                const uiSemantics = textMatches.map(str => str.replace(/['"`><]/g, '').trim())
                    .filter(text => (
                        text.length >= 2 &&
                        !text.startsWith('/') &&
                        !text.startsWith('http') &&
                        !text.includes('BUNKER_API_ANCHOR') &&
                        !/^[0-9]+$/.test(text)
                    ))
                allSemantics.push(...uiSemantics)
            }

            if (allAnchors.size > 0) {
                const bunkerAnchors = Array.from(allAnchors).join('\n')
                const pageKeywords = getSemanticKeywords(allSemantics)

                const candidates = refinedApis.map(api => ({ ...api, score: getLocalScore(api, pageKeywords, moduleName) }))
                    .filter(item => item.score > 0)
                    .sort((a, b) => b.score - a.score)
                    .slice(0, 50)

                const finalCandidates = candidates.map(item => `${item.method} ${item.path} ${item.desc}`).join('\n')
                const spinner = pod153.start(dialog.pod153.inactiveModule(moduleName), 'yellow')
                const result = await council({ bunkerAnchors, realApis: finalCandidates })

                if (result) {
                    const sniperData = {}

                    for (const [filePath, rawCode] of Object.entries(fileContents)) {
                        let code = rawCode
                        let isModified = false
                        let hasQsImport = code.includes(`import qs from 'qs'`)

                        Object.entries(result).forEach(([anchor, { uri, method }]) => {
                            if (code.includes(anchor)) {
                                isModified = true
                                const cleanPath = uri.startsWith('/') ? uri : `/${uri}`
                                let finalUri = cleanPath.startsWith('/api') ? cleanPath : `/api${cleanPath}`
                                finalUri = finalUri.replace(/\{(\w+)\}/g, (_, key) => '${params.' + key + '}')
                                const quotationMark = finalUri.includes('${params.') ? '`' : "'"

                                let newRequestCode = ''
                                if (method?.toUpperCase() === 'GET') {
                                    newRequestCode = `request(\`${finalUri}?\${qs.stringify(params)}\`)`
                                    if (!hasQsImport) {
                                        code = `import qs from 'qs'\n${code}`
                                        hasQsImport = true
                                    }
                                } else {
                                    newRequestCode = `request(${quotationMark}${finalUri}${quotationMark}, { method: '${method?.toUpperCase()}', body: params })`
                                }

                                const anchorRegex = new RegExp(`request\\(\\s*['"\`][^'"\`]*?${anchor}[^'"\`]*?['"\`][^)]*?\\)|${anchor}`, 'g')
                                code = code.replace(anchorRegex, () => newRequestCode)
                            }
                        })
                        if (isModified) {
                            fs.writeFileSync(filePath, code)
                        }
                    }

                    Object.entries(result).forEach(([anchor, { uri, method }]) => {
                        if (/sniper/i.test(anchor)) {
                            const extracted = soulBox(uri, method)
                            Object.entries(extracted).forEach(([k, v]) => {
                                if (!(k in sniperData)) sniperData[k] = v
                            })
                        }
                    })

                    const pagesConfig = result?.['BUNKER_API_ANCHOR_pages']
                    if (pagesConfig) {
                        const { uri: pagesApi, method: pagesMethod } = pagesConfig
                        const matchedPagesPath = findMatchedPath(apiData.paths, pagesApi)
                        const methodObj = apiData.paths?.[matchedPagesPath]?.[pagesMethod] ?? apiData.paths?.[matchedPagesPath]?.[pagesMethod?.toLowerCase()]
                        let schemaName = methodObj?.parameters?.flatMap(item => Object.values(item.schema ?? {})?.flatMap(def => typeof def === 'string' ? def.split('/')?.at(-1) : []))?.[0]
                        if (!schemaName && methodObj?.requestBody) {
                            const bodySchema = methodObj.requestBody.content?.['application/json']?.schema
                            schemaName = (bodySchema?.$ref || bodySchema?.items?.$ref)?.split('/')?.at(-1)
                        }
                        const parameters = definitions[schemaName]?.properties ?? {}
                        const enumParams = Object.entries(parameters)?.filter(([_, value]) => value.hasOwnProperty('enum')) || []
                        enumParamsMap[moduleName] = contextStringify({
                            maxLength: 100,
                            context: Object.fromEntries(enumParams.map(([key, value]) => [`${key}Options`, value.enum?.map(opt => ({ label: opt, value: opt }))])),
                        })
                    }
                    pod153.success(spinner, dialog.pod153.signalSynchronized(Object.keys(result).length, moduleName))
                    commander.report(dialog.bunker.disclaimer, 'yellow')
                    return { result, sniperData }
                }
            }
            return null
        } catch (e) {
            pod153.report(dialog.pod153.signalLinkFault(e.message), 'red')
            return null
        }
    }

    const core = { soulBox, falseTruth, resurrection }

    return new Proxy(core, {
        get(target, prop) {
            if (prop in target) return target[prop]
            return enumParamsMap[prop]
        }
    })
}