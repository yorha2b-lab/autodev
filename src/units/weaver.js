const fs = require('fs')
const path = require('path')

const getContext = () => require('../awakening').get()

const fabricate = ({ fileName, targetDir, result }) => {

    const { builder } = getContext()
    const { chassis, loadout, components } = builder

    let dirCreated = false
    if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true })
        dirCreated = true
    }

    fs.writeFileSync(path.join(targetDir, 'index.js'), chassis({ unit: 'weaver', result }))
    fs.writeFileSync(path.join(targetDir, 'resource.js'), loadout({ unit: 'weaver', result }))
    fs.writeFileSync(path.join(targetDir, 'components.js'), components({ unit: 'weaver', result }))

    return { fileName, targetDir, dirCreated }
}

const weave = async ({ input, blocks, protocol, tmpDir }) => {

    const { units, briefings, logistics } = getContext()

    const { raider } = units
    const { weaver } = briefings
    const { cropSlice } = logistics.supporter

    let steps = 0
    const result = []
    const MAX_RETRIES = 2
    const queue = [...blocks]
    const MAX_STEPS = blocks.length * (1 + MAX_RETRIES)

    while (queue.length > 0 && steps < MAX_STEPS) {
        steps++
        const blk = queue.shift()

        const slicePath = blk.slicePath || await cropSlice({ input, tmpDir, yEnd: blk.yEnd, yStart: blk.yStart, blockId: blk.blockId })

        let extracted = null
        try {
            const sub = protocol[blk.kind]
            extracted = await raider.extract({ input: slicePath, ...(sub ? { prompt: weaver[blk.kind], schema: sub } : {}) })
        } catch (err) {
            extracted = null
        }

        if (!extracted && blk.attempts < MAX_RETRIES) {
            queue.push({ ...blk, slicePath, attempts: blk.attempts + 1 })
            continue
        }

        result.push({ ...blk, extracted, fallback: !extracted })
    }

    return result.sort((a, b) => a.order - b.order)
}

const plan = async ({ input, fileName, targetDir, spinner = null }) => {

    const { llm, yorha, dialog, template, briefings, logistics } = getContext()

    const { pod042 } = yorha
    const { weaver } = briefings
    const { replicate, similarity } = llm
    const { toSafeId, designate } = logistics.supporter
    const { pagesDir } = logistics.supporter.getConfig()

    if (spinner) pod042.update(spinner, dialog.pod042.uploadVisualMetadata)

    const manifest = require(`../workshop/${template}/standardParts.json`)
    const protocol = require(`../workshop/${template}/protocols/weaver.json`)
    const rawPlan = await replicate({ filePath: input, schema: protocol.plan, prompt: weaver.plan(manifest) })

    const result = await designate({ fileName, pagesDir, targetDir, similarity, englishTitle: rawPlan?.title?.english?.replace(/\s+/g, '') || '' })

    const usedIds = new Set()
    const blocks = (rawPlan?.blocks || []).map((blk, idx) => {
        let id = toSafeId(blk.blockId, `block${idx + 1}`)
        let suffix = 2
        while (usedIds.has(id)) {
            id = `${toSafeId(blk.blockId, `block${idx + 1}`)}${suffix++}`
        }
        usedIds.add(id)
        return { ...blk, blockId: id, order: idx, attempts: 0 }
    })

    if (blocks.length === 0) {
        throw new Error('Planner returned 0 UI blocks')
    }

    return { ...result, blocks, protocol }
}

module.exports = {
    meta: {
        name: 'weaver',
        inputs: ['image'],
        outputs: ['composite-page', 'artifacts'],
        description: 'decompose and weave complex multi-module non-standard pages via autonomous loop',
        capabilities: ['vision', 'composite-analysis', 'detail-generation', 'multi-module-layout'],
        mission: `
        ## Non-Standard / Composite / Detail Page
            复杂多模块或非标准页面（如主从详情页、多卡片混合页、编辑详情页）。
            满足以下特征：
            - 由多个不同类型区块上下堆叠组成（如基本信息详情区 + 多个子表格 + 附件区 + 提示横幅）
            - 不是单纯的标准列表 CRUD 页，也不只是单个小碎片
        `,
    },
    plan,
    weave,
    fabricate,
    execute: async ({ input }) => {

        const { units, yorha, dialog } = getContext()
        const { pod042 } = yorha
        const { striker } = units

        const startTime = Date.now()
        const check = striker.clearance({ input })
        const spinner = pod042.start(dialog.pod042.visualCaptured(check.fileName))

        if (!check.ok) {
            pod042.warning(spinner, dialog.pod042.intercept(check.fileName))
            return
        }

        const tmpDir = path.join(process.cwd(), 'bunker', '.weaver_tmp', `${Date.now()}`)
        fs.mkdirSync(tmpDir, { recursive: true })

        let state = { fileName: check.fileName, targetDir: check.targetDir, dirCreated: false }

        try {
            const planned = await plan({ input, fileName: check.fileName, targetDir: check.targetDir, spinner })
            state.fileName = planned.fileName
            state.targetDir = planned.targetDir

            const result = await weave({ input, tmpDir, blocks: planned.blocks, protocol: planned.protocol })

            state = fabricate({ fileName: state.fileName, targetDir: state.targetDir, result })

            pod042.success(spinner, dialog.pod042.assemblyComplete(state.fileName, (Date.now() - startTime) / 1000))
            striker.cleanup({ input, ...state })
        } catch (error) {
            striker.cleanup({ input, ...state, error })
            pod042.fail(spinner, dialog.pod042.constructionAborted(error))
        } finally {
            if (fs.existsSync(tmpDir)) {
                fs.rmSync(tmpDir, { recursive: true, force: true })
            }
        }
    },
}