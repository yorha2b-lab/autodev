module.exports = ({ template, logistics }) => {

    const fs = require('fs')
    const path = require('path')
    const Handlebars = require('handlebars')

    const hbs = Handlebars.create()

    hbs.registerHelper('raw', opt => opt.fn())
    hbs.registerHelper('eq', (a, b) => a === b)
    hbs.registerHelper('merge', (a, b) => ({ ...b, ...a }))
    hbs.registerHelper('stringify', (context, maxLength) => {
        const limit = typeof maxLength === 'number' ? maxLength : 200
        return context != null ? new hbs.SafeString(logistics.formatter.contextStringify({ context, maxLength: limit })) : '[]'
    })

    const { hbsDir } = logistics.supporter.getConfig()
    const defaultTplDir = path.join(__dirname, `../workshop/${template}/blueprint`)
    const defaultMoldsDir = path.join(__dirname, `../workshop/${template}/molds`)

    const customTplDir = hbsDir ? path.join(process.cwd(), hbsDir) : null
    const customMoldsDir = hbsDir ? path.join(process.cwd(), hbsDir, 'molds') : null

    const registerMolds = dir => {
        if (!dir || !fs.existsSync(dir)) return
        fs.readdirSync(dir, { withFileTypes: true }).forEach(entry => {
            if (entry.isFile() && !entry.name.startsWith('.') && entry.name.endsWith('.hbs')) {
                const name = path.basename(entry.name, '.hbs')
                const content = fs.readFileSync(path.join(dir, entry.name), 'utf-8')
                hbs.registerPartial(name, `${content}\n`)
            }
        })
    }

    registerMolds(defaultMoldsDir)
    registerMolds(customMoldsDir)

    const compileTpl = fileName => {
        const customPath = customTplDir && path.join(customTplDir, fileName)
        const targetPath = (customPath && fs.existsSync(customPath)) ? customPath : path.join(defaultTplDir, fileName)
        return hbs.compile(fs.readFileSync(targetPath, 'utf-8'))
    }

    return {
        panelsTpl: compileTpl('panels.hbs'),
        chassisTpl: compileTpl('chassis.hbs'),
        loadoutTpl: compileTpl('loadout.hbs'),
    }
}