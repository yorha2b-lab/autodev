const fs = require('fs')
const path = require('path')

const getContext = () => require('../awakening').get()

const clearance = ({ input }) => {

    const { logistics } = getContext()
    const { pagesDir } = logistics.supporter.getConfig()

    const fileName = path.basename(input, path.extname(input))
    const targetDir = path.join(process.cwd(), pagesDir, fileName)

    if (fs.existsSync(targetDir)) {
        return { ok: false, fileName, targetDir, reason: 'exists' }
    }

    return { ok: true, fileName, targetDir }
}

const camouflage = async ({ fileName, columns = [], spinner = null }) => {
    if (!columns?.length) {
        return { mockPath: null, mockCreated: false }
    }

    const { llm, yorha, dialog, logistics } = getContext()

    const { nineS } = yorha
    const { simulation } = llm
    const { contextStringify } = logistics.formatter

    if (spinner) nineS.update(spinner, dialog.nineS.dataCamouflage(fileName))
    const mockDir = path.join(process.cwd(), 'mock')
    if (!fs.existsSync(mockDir)) fs.mkdirSync(mockDir, { recursive: true })

    const mockPath = path.join(mockDir, `${fileName}.js`)
    const rawContent = await simulation({ columns, fileName })
    fs.writeFileSync(mockPath, `export default ${contextStringify({ context: rawContent })}`)

    if (spinner) nineS.success(spinner, dialog.nineS.dataCamouflageComplete)
    return { mockPath, mockCreated: true }
}

const assault = async ({ input, fileName, targetDir, spinner = null }) => {

    const { llm, yorha, dialog, builder, template, logistics, briefings } = getContext()

    const { pod042 } = yorha
    const { striker } = briefings
    const { chassis, loadout } = builder
    const { replicate, similarity } = llm
    const { designate } = logistics.supporter
    const { useDemo, pagesDir, needMock } = logistics.supporter.getConfig()

    let finalName = fileName
    let finalDir = targetDir
    let dirCreated = false
    let mockPath = null
    let mockCreated = false

    const state = {
        mockPath,
        dirCreated,
        mockCreated,
        pageConfig: null,
        fileName: finalName,
        targetDir: finalDir,
    }

    try {
        let pageConfig
        if (useDemo) {
            pod042.report(dialog.pod042.simulate)
            pageConfig = require('../../example/example.json')
        } else {
            if (spinner) pod042.update(spinner, dialog.pod042.uploadVisualMetadata)
            pageConfig = await replicate({ prompt: striker, filePath: input, schema: require(`../workshop/${template}/protocols/striker.json`) })
            const result = await designate({ pagesDir, similarity, fileName: finalName, targetDir: finalDir, englishTitle: pageConfig.title?.english?.replace(/\s+/g, '') || '' })
            finalName = result.fileName
            finalDir = result.targetDir?.trim()
            state.fileName = finalName
            state.targetDir = finalDir
        }

        state.pageConfig = pageConfig

        if (!fs.existsSync(finalDir)) {
            fs.mkdirSync(finalDir, { recursive: true })
            state.dirCreated = true
        }

        fs.writeFileSync(path.join(finalDir, 'resource.js'), loadout({ pageConfig }))
        fs.writeFileSync(path.join(finalDir, 'index.js'), chassis({ fileName: finalName, pageConfig }))

        if (needMock) {
            const mockState = await camouflage({ spinner, fileName: finalName, columns: pageConfig.table?.columns })
            state.mockPath = mockState.mockPath
            state.mockCreated = mockState.mockCreated
        }

        return state
    } catch (error) {
        error.strikerState = state
        throw error
    }
}

const cleanup = ({ input, targetDir, error = null, mockPath = null, syncMenus = true, dirCreated = false, mockCreated = false }) => {

    const { logistics } = getContext()
    const { contextStringify } = logistics.formatter
    const { pagesDir, utilsDir } = logistics.supporter.getConfig()

    if (error) {
        if (dirCreated && targetDir && fs.existsSync(targetDir)) {
            fs.rmSync(targetDir, { recursive: true, force: true })
        }
        if (mockCreated && mockPath && fs.existsSync(mockPath)) {
            try { fs.unlinkSync(mockPath) } catch (e) { }
        }
        return { ok: false, rolledBack: true }
    }

    if (syncMenus && (!input || fs.existsSync(input))) {
        const cwdUtilsDir = path.join(process.cwd(), utilsDir)
        if (!fs.existsSync(cwdUtilsDir)) fs.mkdirSync(cwdUtilsDir, { recursive: true })
        fs.writeFileSync(
            path.join(cwdUtilsDir, 'menus.js'),
            `export const menus = ${contextStringify({ context: logistics.supporter.getExistingMenus(pagesDir), maxLength: 50 })}`
        )
    }

    if (input && fs.existsSync(input)) {
        try {
            fs.unlinkSync(input)
        } catch (e) {
            // 忽略文件锁定，静默放行
        }
    }

    return { ok: true, rolledBack: false }
}

module.exports = {
    meta: {
        name: 'striker',
        inputs: ['image'],
        outputs: ['page-config', 'artifacts'],
        description: 'reconstruct full UI from visual input',
        capabilities: ['vision', 'page-analysis', 'page-generation'],
        mission: `
        ## Full CRUD Page
            完整的 CRUD 页面。
            满足以下特征中的大部分：
            - 页面结构完整
            - 包含页面级功能区域
            - 包含查询表单或筛选区域
            - 包含表格主体
            - 包含行操作
            - 包含新增、编辑、删除等功能按钮
            - 可能包含统计区域、导出按钮等页面级功能
        `
    },
    assault,
    cleanup,
    clearance,
    camouflage,
    execute: async ({ input }) => {

        const { yorha, dialog } = getContext()
        const { pod042 } = yorha
        const startTime = Date.now()

        const check = clearance({ input })
        const spinner = pod042.start(dialog.pod042.visualCaptured(check.fileName))

        if (!check.ok) {
            pod042.warning(spinner, dialog.pod042.intercept(check.fileName))
            return
        }

        let state = { fileName: check.fileName, targetDir: check.targetDir, dirCreated: false }
        try {
            state = await assault({ input, fileName: check.fileName, targetDir: check.targetDir, spinner })
            pod042.success(spinner, dialog.pod042.assemblyComplete(state.fileName, (Date.now() - startTime) / 1000))
            cleanup({ input, ...state })
        } catch (error) {
            cleanup({ input, ...(error.strikerState || state), error })
            pod042.fail(spinner, dialog.pod042.constructionAborted(error))
        }
    }
}