const fs = require('fs')
const path = require('path')

let instance = null
let isRebooting = false

const init = async ({ template }, dialog, version, locale) => {
    const recruiter = require('../headquarters/recruiter')
    const logistics = recruiter(path.join(__dirname, '../logistics'))
    const constitution = recruiter(path.join(__dirname, '../constitution'))
    const headquarters = recruiter(path.join(__dirname, '../headquarters'))

    const yorha = logistics.presenter.yorha()

    const builderPath = path.join(__dirname, `../workshop/${template}/builder`)
    const hasBuilder = Boolean(template?.trim()) && (
        fs.existsSync(`${builderPath}.js`) ||
        fs.existsSync(path.join(builderPath, 'index.js'))
    )
    if (!hasBuilder) {
        yorha.commander.report(dialog.bunker.frameworkNotSupported(template), 'red')
        return
    }

    const accessPoint = {
        yorha,
        dialog,
        template,
        logistics,
        headquarters,
        constitution,
        machinist: recruiter(builderPath),
        units: recruiter(path.join(__dirname, '../units')),
        briefings: recruiter(path.join(__dirname, `../workshop/${template}/briefings`)),
    }

    if (version) {
        await logistics.presenter.bootSequence(version, locale)
        yorha.operator6O.report(dialog.operator6O.call2B)
    }

    const llm = require('../gateway')(accessPoint)
    const builder = require(builderPath)(accessPoint)
    const labs = require('../labs')({ llm, ...accessPoint })

    instance = { llm, labs, builder, ...accessPoint }
    return instance
}

module.exports = {
    init,

    get: () => new Proxy({}, {
        get(target, prop) {
            if (!instance) {
                throw new Error('Bunker is not initialized yet.')
            }
            return instance[prop]
        }
    }),

    reboot: async () => {
        if (!instance || isRebooting) return instance
        isRebooting = true

        const prev = instance
        const { template, dialog, yorha } = prev
        const configPath = path.join(process.cwd(), 'bunker', 'config.js')

        try {
            if (fs.existsSync(configPath)) {
                const resolved = require.resolve(configPath)
                delete require.cache[resolved]
                require(configPath)
            }

            await prev.labs?.tower?.destroy?.()
            return await init({ template }, dialog)
        } catch (err) {
            instance = prev
            yorha.commander.report(`Config reboot failed: ${err.message}`, 'red')
            return prev
        } finally {
            isRebooting = false
        }
    }
}