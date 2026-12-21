module.exports = ({ contextStringify }) => {

    const KIND_SPEC = {
        form: {
            maxLength: 120,
            suffix: 'Items',
            mold: 'formCard',
            getData: ext => ext.formItems,
            onParsed: (ctx, blk) => {
                const formVar = `${blk.blockId}Form`
                ctx.formBlocks.push({ formVar })
                return { formVar }
            },
        },
        tabs: {
            maxLength: 80,
            suffix: 'Tabs',
            mold: 'tabsBlock',
            getData: ext => (ext.tabs || []).map(({ children, ...tab }) => tab),
            onParsed: (ctx, blk, varName) => {
                ctx.hasTabs = true
                ctx.tabsVarName = varName
            },
        },
        alert: {
            mold: 'alertBlock',
            toTplBlock: blk => ({
                title: blk.title,
                mold: 'alertBlock',
                blockId: blk.blockId,
                alertType: blk.extracted?.alertType || 'info',
                message: String(blk.extracted?.message || '').replace(/'/g, "\\'"),
            }),
        },
        table: {
            maxLength: 160,
            suffix: 'Columns',
            mold: 'tableCard',
            getData: ext => ext.processedColumns,
        },
        descriptions: {
            maxLength: 100,
            mold: 'descCard',
            suffix: 'Descriptions',
            getData: ext => ext.fields,
            onParsed: ctx => { ctx.hasDescriptions = true },
        },
    }

    const parseResult = (result = []) => {
        const ctx = {
            tplBlocks: [],
            hasTabs: false,
            formBlocks: [],
            tabsVarName: '',
            loadoutBlocks: [],
            resourceExports: [],
            optionMap: new Map(),
            hasDescriptions: false,
        }

        for (const blk of result) {
            const spec = KIND_SPEC[blk.kind]
            if (!spec) continue

            if (blk.fallback) {
                if (!spec.suffix) continue
                const varName = `${blk.blockId}Fallback`
                ctx.resourceExports.push(varName)
                ctx.loadoutBlocks.push({ blockId: blk.blockId, title: blk.title, varName, fallback: true })
                const extra = spec.onParsed?.(ctx, blk, varName) || {}
                ctx.tplBlocks.push({ mold: spec.mold, blockId: blk.blockId, title: blk.title, varName, ...extra })
                continue
            }

            if (blk.extracted?.optionDict) {
                Object.entries(blk.extracted.optionDict).forEach(([k, arr]) => {
                    if (!ctx.optionMap.has(k)) ctx.optionMap.set(k, arr)
                })
            }

            if (spec.toTplBlock) {
                ctx.tplBlocks.push(spec.toTplBlock(blk))
                continue
            }

            const varName = `${blk.blockId}${spec.suffix}`
            ctx.resourceExports.push(varName)
            ctx.loadoutBlocks.push({
                varName,
                title: blk.title,
                blockId: blk.blockId,
                maxLength: spec.maxLength,
                data: spec.getData(blk.extracted) ?? [],
            })
            const extra = spec.onParsed?.(ctx, blk, varName) || {}
            ctx.tplBlocks.push({ mold: spec.mold, blockId: blk.blockId, title: blk.title, varName, ...extra })
        }

        const dictBlocks = Array.from(ctx.optionMap.entries()).map(([name, data]) => ({ name, data: data ?? [] })).sort((a, b) => a.name.length - b.name.length)

        return { ...ctx, dictBlocks }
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

    const buildChassis = ({ result }) => {
        const { tplBlocks, formBlocks, hasTabs, tabsVarName, hasDescriptions, resourceExports } = parseResult(result)
        return {
            resourceExports,
            viewData: {
                hasTabs,
                formBlocks,
                tabsVarName,
                isWeaver: true,
                hasDescriptions,
                blocks: tplBlocks,
                renderTree: tplBlocks,
                pageStruct: ['renderBlock'],
            },
        }
    }

    return { buildLoadout, buildChassis }
}