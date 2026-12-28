const fs = require('fs')
const chalk = require('chalk')

const getContext = () => require('../awakening').get()

const extract = async ({ input, prompt = null, schema = null }) => {

    const { llm, builder, logistics, briefings } = getContext()
    const { replicate } = llm

    if (schema) {
        return await replicate({ filePath: input, prompt, schema })
    }

    const { forge } = builder
    const { raider } = briefings
    const { cleanCode, contextStringify } = logistics.formatter

    const pageConfig = await replicate({ prompt: raider, filePath: input })

    let { tabs = [] } = pageConfig || {}
    let { formItems = [], processedColumns = [] } = forge({ pageConfig: pageConfig || {} })

    tabs = tabs
        .filter(tab => tab?.key !== undefined && tab?.key !== null && String(tab.key).trim() !== '')
        .map(tab => {
            const rawKey = String(tab.key).trim()
            const compName = /^[a-zA-Z]/.test(rawKey) ? `${rawKey.charAt(0).toUpperCase()}${rawKey.slice(1)}` : `Tab${rawKey}`
            return { ...tab, children: `<${compName}/>` }
        })
    processedColumns = processedColumns.map(col => {
        const nextCol = { ...col }
        delete nextCol.type
        return nextCol
    })

    const optionDict = pageConfig?.optionDict ?? {}
    const result = Object.fromEntries(Object.entries({ tabs, formItems, processedColumns }).filter(([, value]) => value?.length > 0))
    const mainConfigStr = Object.keys(result).length > 0 ? cleanCode(contextStringify({ context: result })) : ''

    let optionsCodeStr = ''
    Object.keys(optionDict).forEach(key => {
        const optionsArray = optionDict[key] ?? []
        const arrayItemsStr = optionsArray.map(opt => {
            const valStr = (typeof opt.value === 'number' || typeof opt.value === 'boolean') ? opt.value : JSON.stringify(opt.value)
            return `    { label: ${JSON.stringify(opt.label)}, value: ${valStr} }`
        }).join(',\n')
        optionsCodeStr += `\nexport const ${key} = [\n${arrayItemsStr}\n]\n`
    })

    return {
        tabs,
        formItems,
        optionDict,
        pageConfig,
        mainConfigStr,
        optionsCodeStr,
        processedColumns,
        finalResult: `${mainConfigStr}\n${optionsCodeStr}`,
    }
}

module.exports = {
    meta: {
        name: 'raider',
        inputs: ['image'],
        outputs: ['component-config'],
        description: 'extract reusable UI component from visual input',
        capabilities: ['vision', 'component-analysis', 'component-generation'],
        mission: `
        ## Partial CRUD Page
            局部 CRUD 页面或 UI 碎片。
            例如：
            - 仅包含表格
            - 仅包含表单
            - 仅包含筛选区域
            - 仅包含某个 CRUD 功能区域
            - 页面结构明显不完整
        `
    },
    extract,
    execute: async ({ input }) => {
        const { yorha, dialog } = getContext()
        const { pod042 } = yorha
        const startTime = Date.now()
        const spinner = pod042.start(dialog.pod042.visualPartCaptured)

        try {
            pod042.update(spinner, dialog.pod042.extractingUiMetadata)
            const { finalResult } = await extract({ input })
            const endTime = Date.now()

            spinner.stop()
            console.log(chalk.magenta(`\n┌────────────────── [ YoRHa Construction Output ] ─────────────────┐`))
            console.log(chalk.magenta(`│ Source: ${input}`))
            console.log(chalk.magenta(`│ Protocol: Partial UI Fragment | Status: SUCCESS`))
            console.log(chalk.magenta(`├──────────────────────────────────────────────────────────────────┘`))
            console.log(chalk.white(finalResult))
            pod042.success(spinner, dialog.pod042.partialConstruction((endTime - startTime) / 1000))
            pod042.success(spinner, dialog.pod042.partialRecommendation)

            try {
                if (fs.existsSync(input)) fs.unlinkSync(input)
            } catch (e) { }
        } catch (error) {
            pod042.fail(spinner, dialog.pod042.partialConstructionAborted(error))
        }
    }
}