module.exports = ({ panelsTpl, responseSuccess, contextStringify }) => {

    const toCompName = id => (id ? `${id.charAt(0).toUpperCase()}${id.slice(1)}` : 'Block')
    const escapeQuote = str => String(str || '').replace(/'/g, "\\'")

    const KIND_SPEC = {
        alert: {},
        form: { suffix: 'Items', maxLength: 120, getData: ext => ext.formItems },
        table: { suffix: 'Columns', maxLength: 160, getData: ext => ext.processedColumns },
        descriptions: { suffix: 'Descriptions', maxLength: 100, getData: ext => ext.fields },
        tabs: { suffix: 'Tabs', maxLength: 80, getData: ext => (ext.tabs || []).map(({ children, ...tab }) => tab) },
    }

    const parseResult = (result = []) => {
        const optionMap = new Map()
        const loadoutBlocks = []
        const resourceExports = []
        const componentBlocks = []
        const componentExports = []

        for (const blk of result) {
            const spec = KIND_SPEC[blk.kind]
            if (!spec) continue

            if (blk.extracted?.optionDict) {
                Object.entries(blk.extracted.optionDict).forEach(([k, arr]) => {
                    if (!optionMap.has(k)) optionMap.set(k, arr)
                })
            }

            const compName = toCompName(blk.blockId)

            if (blk.fallback) {
                if (!spec.suffix) continue
                const varName = `${blk.blockId}Fallback`
                resourceExports.push(varName)
                loadoutBlocks.push({ blockId: blk.blockId, title: blk.title, varName, fallback: true })
                componentExports.push(compName)
                componentBlocks.push({ compName, kind: blk.kind, title: escapeQuote(blk.title), fallback: true })
                continue
            }

            let varName = ''
            if (spec.suffix) {
                varName = `${blk.blockId}${spec.suffix}`
                resourceExports.push(varName)
                loadoutBlocks.push({
                    varName,
                    title: blk.title,
                    blockId: blk.blockId,
                    maxLength: spec.maxLength,
                    data: spec.getData(blk.extracted) ?? [],
                })
            }

            componentExports.push(compName)
            componentBlocks.push({
                varName,
                compName,
                kind: blk.kind,
                fallback: false,
                blockId: blk.blockId,
                title: escapeQuote(blk.title),
                message: escapeQuote(blk.extracted?.message),
                alertType: blk.extracted?.alertType || 'info',
            })
        }

        const dictBlocks = Array.from(optionMap.entries()).map(([name, data]) => ({ name, data: data ?? [] })).sort((a, b) => a.name.length - b.name.length)

        return { dictBlocks, loadoutBlocks, resourceExports, componentBlocks, componentExports }
    }

    const buildLoadout = ({ result }) => {
        const { dictBlocks, loadoutBlocks } = parseResult(result)
        const dictLines = dictBlocks.map(d => `export const ${d.name} = ${contextStringify({ context: d.data, maxLength: 50 })}\n`)
        const blockLines = loadoutBlocks.map(blk => (
            blk.fallback
                ? `// TODO: 模块 ${blk.blockId} (${blk.title}) 提取未命中，请手动补全\nexport const ${blk.varName} = []\n`
                : `export const ${blk.varName} = ${contextStringify({ context: blk.data, maxLength: blk.maxLength })}\n`
        ))
        return [...dictLines, ...blockLines].join('\n')
    }

    const buildComponents = ({ result }) => {
        const { componentBlocks, resourceExports } = parseResult(result)
        return {
            resourceExports,
            bodyCode: panelsTpl({ componentBlocks }),
        }
    }

    const buildChassis = ({ result, pageStruct }) => {
        const { componentExports } = parseResult(result)
        return {
            componentExports,
            viewData: {
                responseSuccess,
                componentExports,
                pageStruct: pageStruct || ['weaverBlock'],
            },
        }
    }

    return { buildLoadout, buildComponents, buildChassis }
}