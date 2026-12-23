module.exports = ({ template, logistics }) => {

    const fs = require('fs')
    const path = require('path')
    const Handlebars = require('handlebars')

    Handlebars.registerHelper('raw', opt => opt.fn())
    Handlebars.registerHelper('eq', (a, b) => a === b)
    Handlebars.registerHelper('merge', (a, b) => ({ ...b, ...a }))
    Handlebars.registerHelper('stringify', (context, maxLength = 200) => context ? new Handlebars.SafeString(logistics.formatter.contextStringify({ context, maxLength })) : '[]')

    const { hbsDir } = logistics.supporter.getConfig()
    const tplDir = !!hbsDir ? path.join(process.cwd(), hbsDir) : path.join(__dirname, `../workshop/${template}/blueprint`)
    const moldsDir = !!hbsDir ? path.join(process.cwd(), hbsDir, 'molds') : path.join(__dirname, `../workshop/${template}/molds`)

    if (!!hbsDir && !fs.existsSync(moldsDir)) {
        fs.mkdirSync(moldsDir, { recursive: true })
    }

    fs.readdirSync(moldsDir).forEach(file => {
        if (file.endsWith('.hbs')) {
            const name = path.basename(file, '.hbs')
            const content = fs.readFileSync(path.join(moldsDir, file), 'utf-8')
            Handlebars.registerPartial(name, `${content}\n`)
        }
    })

    return {
        panelsTpl: Handlebars.compile(fs.readFileSync(path.join(tplDir, 'panels.hbs'), 'utf-8')),
        chassisTpl: Handlebars.compile(fs.readFileSync(path.join(tplDir, 'chassis.hbs'), 'utf-8')),
        loadoutTpl: Handlebars.compile(fs.readFileSync(path.join(tplDir, 'loadout.hbs'), 'utf-8')),
    }
}